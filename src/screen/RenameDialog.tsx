import { useEffect, useRef, useState, type FormEvent } from "react";
import { lookFromName, sameAvatar, type Look } from "../../shared/avatar.ts";
import { maxNameLength, type PlayerInfo } from "../../shared/protocol.ts";
import { AvatarMaker } from "../components/AvatarPicker";
import { GameIcon } from "../components/GameIcon";

interface Props {
  current: PlayerInfo;
  /** Everyone else in the room, to catch a name that’s taken before sending it. */
  others: PlayerInfo[];
  onSave: (name: string, look: Look) => void;
  onClose: () => void;
}

/** Change the name and avatar you already have in this room. */
export function RenameDialog({ current, others, onSave, onClose }: Props) {
  const [name, setName] = useState(current.name);
  const [look, setLook] = useState<Look>({ avatar: current.avatar ?? lookFromName(current.name).avatar, color: current.color });
  const [tried, setTried] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const clean = name.trim().replace(/\s+/g, " ");
  const taken = others.find((p) => p.name.toLowerCase() === clean.toLowerCase());
  const problem = !clean ? "Pick a name" : taken ? `Someone here is already called ${taken.name}` : null;
  const changed = clean !== current.name || look.color !== current.color || !sameAvatar(look.avatar, current.avatar);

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
    onSave(clean, look);
  }

  return (
    <div className="scrim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="sheet rename-sheet" role="dialog" aria-modal="true" aria-labelledby="rename-title" onSubmit={submit}>
        <header className="sheet-head">
          <div className="sheet-titles">
            <h2 id="rename-title">You</h2>
          </div>
          <button type="button" className="icon-btn" aria-label="Close You" onClick={onClose}>
            <GameIcon path="M6 6l12 12M18 6L6 18" size={22} />
          </button>
        </header>
        <AvatarMaker look={look} fromName={false} taken={others.map((p) => p.color)} size={112} onChange={setLook} />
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
