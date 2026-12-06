import { useEffect, useRef, useState, type FormEvent } from "react";
import { maxNameLength, type PlayerInfo } from "../../shared/protocol.ts";
import { GameIcon } from "../components/GameIcon";

interface Props {
  current: string;
  /** Everyone else in the room, to catch a name that’s taken before sending it. */
  others: PlayerInfo[];
  onSave: (name: string) => void;
  onClose: () => void;
}

/** Change the name you already have in this room. */
export function RenameDialog({ current, others, onSave, onClose }: Props) {
  const [name, setName] = useState(current);
  const [tried, setTried] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const clean = name.trim().replace(/\s+/g, " ");
  const taken = others.find((p) => p.name.toLowerCase() === clean.toLowerCase());
  const problem = !clean ? "Pick a name" : taken ? `Someone here is already called ${taken.name}` : null;
  const changed = clean !== current;

  useEffect(() => {
    input.current?.focus();
    input.current?.select();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (problem || !changed) return;
    onSave(clean);
  }

  return (
    <div className="scrim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="sheet rename-sheet" role="dialog" aria-modal="true" aria-labelledby="rename-title" onSubmit={submit}>
        <header className="sheet-head">
          <div className="sheet-titles">
            <h2 id="rename-title">Your name</h2>
          </div>
          <button type="button" className="icon-btn" aria-label="Close Your name" onClick={onClose}>
            <GameIcon path="M6 6l12 12M18 6L6 18" size={22} />
          </button>
        </header>
        <div className="rename-field">
          <label htmlFor="rename" className="label">
            What should we call you?
          </label>
          <input
            ref={input}
            id="rename"
            className="name-input"
            value={name}
            maxLength={maxNameLength}
            autoComplete="nickname"
            aria-invalid={tried && !!problem}
            aria-describedby={tried && problem ? "rename-error" : undefined}
            onChange={(e) => {
              setName(e.target.value);
              setTried(false);
            }}
          />
          {tried && problem ? (
            <span id="rename-error" className="rename-error">
              {problem}
            </span>
          ) : null}
        </div>
        <button type="submit" className="btn btn-lime" disabled={!changed}>
          Save
        </button>
      </form>
    </div>
  );
}
