import { useEffect, useRef, useState } from "react";
import type { Gear } from "../types";

const key = (trick: string, gear: Gear) => `tp101.memo.${trick}.${gear}`;

/**
 * The rider's own reminders for this trick and gear, kept in this browser
 * only. Each line is printed on its own strip of label tape; tap the tape to
 * edit it.
 */
export function Memo({ trick, gear, example }: { trick: string; gear: Gear; example?: string }) {
  const [text, setText] = useState("");
  const [editing, setEditing] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setText(localStorage.getItem(key(trick, gear)) ?? "");
    setEditing(false);
  }, [trick, gear]);

  useEffect(() => {
    if (!editing || !box.current) return;
    const el = box.current;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [editing]);

  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const save = (value: string) => {
    setText(value);
    localStorage.setItem(key(trick, gear), value);
  };

  return (
    <section className="memo" aria-label="My memo">
      <div className="memo-head">
        <h2>My memo</h2>
        <span>Saved on this device</span>
      </div>
      {editing ? (
        <textarea
          ref={box}
          value={text}
          rows={Math.max(2, lines.length + 1)}
          placeholder={example ? `One reminder per line, like: ${example}` : "One reminder per line"}
          onChange={(e) => save(e.target.value)}
          onBlur={() => setEditing(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setEditing(false);
          }}
        />
      ) : (
        <button type="button" className="memo-tapes" onClick={() => setEditing(true)} aria-label="Edit my memo">
          {lines.length > 0 ? (
            lines.map((l, i) => (
              <span key={i} className={`memo-tape ${i % 2 ? "black" : ""}`}>
                {l}
              </span>
            ))
          ) : (
            <span className="memo-tape empty">+ Add a reminder</span>
          )}
          {lines.length === 0 && example && <span className="memo-example">Like: {example}</span>}
        </button>
      )}
    </section>
  );
}
