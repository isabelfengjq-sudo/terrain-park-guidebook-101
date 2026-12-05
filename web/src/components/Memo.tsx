import { useEffect, useState } from "react";
import type { Gear } from "../types";

const key = (trick: string, gear: Gear) => `tp101.memo.${trick}.${gear}`;

/** The rider's own notes for this trick and gear, kept in this browser only. */
export function Memo({ trick, gear, example }: { trick: string; gear: Gear; example?: string }) {
  const [text, setText] = useState("");
  useEffect(() => setText(localStorage.getItem(key(trick, gear)) ?? ""), [trick, gear]);

  return (
    <section className="memo" aria-label="My memo">
      <div className="memo-head">
        <h2>My memo</h2>
        <span className="muted">Saved on this device</span>
      </div>
      <textarea
        value={text}
        placeholder={example ? `e.g. ${example}` : "Your own reminders for this trick"}
        rows={3}
        onChange={(e) => {
          setText(e.target.value);
          localStorage.setItem(key(trick, gear), e.target.value);
        }}
      />
    </section>
  );
}
