import { useEffect, useRef, useState, type ReactNode } from "react";
import { defaultSketchSettings, minCustomWords, parseCustomWords, settingsProblem, sketchChoices, type SketchSettings } from "../../shared/sketch.ts";
import { GameIcon } from "../components/GameIcon";
import type { Game } from "../games";

interface Props {
  game: Game;
  initial: SketchSettings;
  players: number;
  onClose: () => void;
  onStart: (settings: SketchSettings) => void;
}

const icons = {
  drawTime: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2 2M9 2h6",
  rounds: "M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5",
  mode: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  wordCount: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  hints: "M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z",
};

function Row({ id, icon, label, hint, children }: { id: string; icon: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="setting">
      <span className="setting-icon">
        <GameIcon path={icon} size={20} />
      </span>
      <label htmlFor={id} className="setting-label">
        {label}
        {hint ? <span className="setting-hint">{hint}</span> : null}
      </label>
      {children}
    </div>
  );
}

export function SketchSetup({ game, initial, players, onClose, onStart }: Props) {
  const [s, setS] = useState<SketchSettings>(initial);
  const dialog = useRef<HTMLDivElement>(null);
  const set = <K extends keyof SketchSettings>(key: K, value: SketchSettings[K]) => setS((prev) => ({ ...prev, [key]: value }));
  const custom = parseCustomWords(s.customWords).length;
  const problem = settingsProblem(s);
  const short = Math.max(0, 2 - players);

  useEffect(() => {
    dialog.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const number = (key: "drawTime" | "rounds" | "wordCount" | "hints", options: number[], format = (n: number) => String(n), disabled = false) => (
    <select id={key} className="select" value={s[key]} disabled={disabled} onChange={(e) => set(key, Number(e.target.value))}>
      {options.map((n) => (
        <option key={n} value={n}>
          {format(n)}
        </option>
      ))}
    </select>
  );

  return (
    <div className="scrim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={dialog} className="sheet" role="dialog" aria-modal="true" aria-labelledby="setup-title" tabIndex={-1}>
        <header className="sheet-head">
          <span className="tile-icon" style={{ background: game.color, transform: `rotate(${game.tilt}deg)`, width: 48, height: 48 }}>
            <GameIcon path={game.icon} size={26} />
          </span>
          <div className="sheet-titles">
            <h2 id="setup-title">{game.name}</h2>
            <span>One draws on their phone, everyone shouts. The drawer taps who said it first.</span>
          </div>
          <button type="button" className="icon-btn" aria-label="Close Sketch settings" onClick={onClose}>
            <GameIcon path="M6 6l12 12M18 6L6 18" size={22} />
          </button>
        </header>

        <div className="settings">
          <Row id="drawTime" icon={icons.drawTime} label="Draw time">
            {number("drawTime", sketchChoices.drawTime, (n) => `${n} seconds`)}
          </Row>
          <Row id="rounds" icon={icons.rounds} label="Rounds" hint="Everyone draws once a round">
            {number("rounds", sketchChoices.rounds)}
          </Row>
          <Row id="mode" icon={icons.mode} label="Game mode">
            <select id="mode" className="select" value={s.mode} onChange={(e) => set("mode", e.target.value as SketchSettings["mode"])}>
              <option value="normal">Normal</option>
              <option value="hidden">Hidden: no blanks, no hints</option>
            </select>
          </Row>
          <Row id="wordCount" icon={icons.wordCount} label="Word count" hint="Words the drawer picks from">
            {number("wordCount", sketchChoices.wordCount)}
          </Row>
          <Row id="hints" icon={icons.hints} label="Hints" hint={s.mode === "hidden" ? "None in hidden mode" : "Letters shown as time runs out"}>
            {number("hints", sketchChoices.hints, String, s.mode === "hidden")}
          </Row>
        </div>

        <div className="custom">
          <div className="custom-head">
            <label htmlFor="custom" className="setting-label">
              Custom words
              <span className="setting-hint">{custom ? `${custom} ${custom === 1 ? "word" : "words"}` : "Inside jokes, names, the office"}</span>
            </label>
            <label className="check">
              <input type="checkbox" checked={s.customOnly} onChange={(e) => set("customOnly", e.target.checked)} />
              Use custom words only
            </label>
          </div>
          <textarea
            id="custom"
            className="textarea"
            rows={4}
            value={s.customWords}
            onChange={(e) => set("customWords", e.target.value)}
            placeholder={`e.g. coffee machine, Monday standup, Dan’s plant. At least ${minCustomWords} for custom words only, separated by commas`}
          />
        </div>

        <footer className="sheet-foot">
          <span className={problem ? "sheet-note sheet-note-bad" : "sheet-note"}>
            {problem ?? (short ? `Needs ${short} more ${short === 1 ? "player" : "players"}: join on a phone, or play from this screen` : `${players} players ready`)}
          </span>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => setS(defaultSketchSettings)}>
            Reset
          </button>
          <button type="button" className="btn btn-lime" disabled={!!problem || short > 0} onClick={() => onStart(s)}>
            Start Sketch
          </button>
        </footer>
      </div>
    </div>
  );
}
