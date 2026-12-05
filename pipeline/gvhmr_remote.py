"""Submit a rider clip to the deployed GVHMR job over HTTPS, and save what comes back.

Same result as `modal run pipeline/gvhmr_modal.py`, for machines that can reach Modal's web
endpoints but not its gRPC API. Needs MODAL_TOKEN_SECRET (to sign requests) and the
endpoint's URL, printed by `modal deploy` and by the "GPU job" workflow:

    export TP101_GVHMR_URL=https://<workspace>--tp101-gvhmr-web.modal.run
    python pipeline/gvhmr_remote.py --video ~/clips/clip.mov --clip data/clips/<id>.yaml
"""

from __future__ import annotations

import argparse
import hashlib
import hmac
import os
import sys
import time
from pathlib import Path

import requests
import yaml

KEY_CONTEXT = b"tp101-gvhmr-endpoint"  # same as pipeline/gvhmr_modal.py


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--video", required=True)
    ap.add_argument("--clip", required=True, help="data/clips/<id>.yaml")
    ap.add_argument("--out-dir", default="pipeline/out")
    ap.add_argument("--url", default=os.environ.get("TP101_GVHMR_URL"))
    ap.add_argument("--wait", type=float, default=45 * 60, help="give up after this many seconds")
    a = ap.parse_args()
    if not a.url:
        sys.exit("set TP101_GVHMR_URL or pass --url")
    # Only the as-... value: tolerate a pasted `--profile=...` after it.
    secret = os.environ["MODAL_TOKEN_SECRET"].split()[0]
    key = hmac.new(secret.encode(), KEY_CONTEXT, hashlib.sha256)
    auth = {"Authorization": f"Bearer {key.hexdigest()}"}

    c = yaml.safe_load(Path(a.clip).read_text(encoding="utf-8"))
    video = Path(a.video).expanduser()
    params = {"start": c["segment"]["start"], "end": c["segment"]["end"],
              "static_camera": str(c["camera"] == "static").lower(), "suffix": video.suffix}
    if c.get("crop"):
        params["crop"] = c["crop"]
    r = requests.post(f"{a.url}/submit", params=params, data=video.read_bytes(), headers=auth,
                      timeout=300)
    if r.status_code != 200:
        sys.exit(f"submit failed ({r.status_code}): {r.text}")
    call_id = r.json()["call_id"]
    print(f"submitted {c['id']}: {call_id}", flush=True)

    t0 = time.monotonic()
    while True:
        r = requests.get(f"{a.url}/result/{call_id}", headers=auth, timeout=120)
        if r.status_code == 200:
            break
        if r.status_code != 202:
            sys.exit(f"job failed ({r.status_code}): {r.text}")
        if time.monotonic() - t0 > a.wait:
            sys.exit(f"still running after {a.wait:.0f} s; call id {call_id}")
        time.sleep(15)

    out = Path(a.out_dir) / f"{c['id']}.npz"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(r.content)
    print(f"wrote {out} after {time.monotonic() - t0:.0f} s")
    print(f"next: python -m tp101 recover {out} {a.clip}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
