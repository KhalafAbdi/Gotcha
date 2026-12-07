import { useEffect, useRef, useState } from "react";
import { avatarCounts, avatarRandom, lookFromName, randomLook, type AvatarPart, type Look } from "../../shared/avatar.ts";
import { playerColors } from "../../shared/protocol.ts";
import { AvatarArt, avatarNames } from "./AvatarArt";
import { GameIcon } from "./GameIcon";
import { lastLook, saveLook } from "../room";

type Tab = "color" | AvatarPart;
const tabs: { id: Tab; label: string }[] = [
  { id: "color", label: "Colour" },
  { id: "shape", label: "Shape" },
  { id: "eyes", label: "Eyes" },
  { id: "mouth", label: "Mouth" },
  { id: "top", label: "Top" },
  { id: "extra", label: "Extra" },
];

const dice = "M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zM8.5 8.5h.01M15.5 15.5h.01M15.5 8.5h.01M8.5 15.5h.01M12 12h.01";

/** Your avatar while you type your name: made from the name until you roll or change it, then yours, and remembered. */
export function useLook(name: string) {
  const [own, setOwn] = useState<Look | null>(lastLook);
  const change = (look: Look) => {
    setOwn(look);
    saveLook(look);
  };
  return { look: own ?? lookFromName(name), fromName: own === null, change };
}

/** A fresh random creature, avoiding colours other players have. */
export function rollLook(taken: string[] = []): Look {
  const rand = avatarRandom(Math.floor(Math.random() * 2 ** 32));
  const look = randomLook(rand);
  const free = playerColors.filter((c) => !taken.includes(c));
  return free.includes(look.color) || !free.length ? look : { ...look, color: free[Math.floor(rand() * free.length)] };
}

interface MakerProps {
  look: Look;
  /** Still made from the name: says so under it. */
  fromName: boolean;
  /** Colours other players in the room have. */
  taken?: string[];
  size?: number;
  onChange: (look: Look) => void;
}

/** Your avatar, big, with a dice to roll a new one and a way into the editor. */
export function AvatarMaker({ look, fromName, taken = [], size = 132, onChange }: MakerProps) {
  const [editing, setEditing] = useState(false);
  const [spin, setSpin] = useState(0);
  return (
    <div className="maker">
      <div className="maker-face" style={{ width: size, height: size }}>
        <button type="button" className="maker-art" aria-label="Change avatar" onClick={() => setEditing(true)}>
          <AvatarArt key={spin} avatar={look.avatar} color={look.color} className="maker-svg" />
        </button>
        <button
          type="button"
          className="maker-dice"
          aria-label="Shuffle avatar"
          title="Shuffle"
          onClick={() => {
            onChange(rollLook(taken));
            setSpin((n) => n + 1);
          }}
        >
          <GameIcon path={dice} size={24} />
        </button>
      </div>
      <button type="button" className="maker-link" onClick={() => setEditing(true)}>
        {fromName ? "Made from your name · change" : "Change avatar"}
      </button>
      {editing ? <AvatarEditor look={look} taken={taken} onChange={onChange} onClose={() => setEditing(false)} /> : null}
    </div>
  );
}

/** Change one part at a time; each option shows your whole avatar with it. */
export function AvatarEditor({ look, taken, onChange, onClose }: { look: Look; taken: string[]; onChange: (look: Look) => void; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("color");
  const sheet = useRef<HTMLDivElement>(null);

  useEffect(() => {
    sheet.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const options =
    tab === "color"
      ? playerColors.map((color, i) => ({ key: color, look: { ...look, color }, name: avatarNames.color[i], on: look.color === color, off: taken.includes(color) && look.color !== color }))
      : Array.from({ length: avatarCounts[tab] }, (_, i) => ({
          key: String(i),
          look: { ...look, avatar: { ...look.avatar, [tab]: i } },
          name: avatarNames[tab][i],
          on: look.avatar[tab] === i,
          off: false,
        }));

  return (
    <div className="scrim editor-scrim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={sheet} className="sheet editor" role="dialog" aria-modal="true" aria-labelledby="editor-title" tabIndex={-1}>
        <header className="sheet-head">
          <div className="sheet-titles">
            <h2 id="editor-title">Your avatar</h2>
          </div>
          <button type="button" className="icon-btn" aria-label="Close Your avatar" onClick={onClose}>
            <GameIcon path="M6 6l12 12M18 6L6 18" size={22} />
          </button>
        </header>
        <div className="editor-me">
          <AvatarArt avatar={look.avatar} color={look.color} className="editor-svg" label="Your avatar" />
        </div>
        <div className="editor-tabs" role="tablist" aria-label="Parts">
          {tabs.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? "editor-tab editor-tab-on" : "editor-tab"} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="editor-opts" role="tabpanel" aria-label={tabs.find((t) => t.id === tab)?.label}>
          {options.map((o) => (
            <button
              key={o.key}
              type="button"
              className={o.on ? "editor-opt editor-opt-on" : "editor-opt"}
              aria-pressed={o.on}
              aria-label={o.off ? `${o.name}, someone has it` : o.name}
              title={o.off ? `${o.name}: someone has it` : o.name}
              disabled={o.off}
              onClick={() => onChange(o.look)}
            >
              <AvatarArt avatar={o.look.avatar} color={o.look.color} className="editor-opt-svg" />
            </button>
          ))}
        </div>
        <div className="editor-foot">
          <button type="button" className="btn btn-quiet editor-dice" aria-label="Shuffle avatar" title="Shuffle" onClick={() => onChange(rollLook(taken))}>
            <GameIcon path={dice} size={24} />
          </button>
          <button type="button" className="btn btn-lime editor-done" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
