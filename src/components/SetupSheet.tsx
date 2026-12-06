import { useEffect, useRef, type ReactNode } from "react";
import type { Game } from "../games";
import { GameIcon } from "./GameIcon";

/** One row of a game’s settings: icon, label (and a hint under it), then its control. */
export function SettingRow({ id, icon, label, hint, children }: { id: string; icon: string; label: string; hint?: string; children: ReactNode }) {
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

/** A select of numbers for a SettingRow. */
export function NumberSelect({ id, value, options, format = String, disabled, onChange }: { id: string; value: number; options: number[]; format?: (n: number) => string; disabled?: boolean; onChange: (n: number) => void }) {
  return (
    <select id={id} className="select" value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))}>
      {options.map((n) => (
        <option key={n} value={n}>
          {format(n)}
        </option>
      ))}
    </select>
  );
}

interface Props {
  game: Game;
  /** One line under the name: how the game goes. */
  blurb: string;
  players: number;
  minPlayers: number;
  maxPlayers: number;
  /** Why these settings can’t start, or null. */
  problem: string | null;
  onReset: () => void;
  onStart: () => void;
  onClose: () => void;
  children: ReactNode;
}

/** The sheet a game’s settings open in from the hub, as Sketch’s: rows, then Reset and Start. */
export function SetupSheet({ game, blurb, players, minPlayers, maxPlayers, problem, onReset, onStart, onClose, children }: Props) {
  const dialog = useRef<HTMLDivElement>(null);
  const short = Math.max(0, minPlayers - players);
  const over = Math.max(0, players - maxPlayers);

  useEffect(() => {
    dialog.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const note =
    problem ??
    (short
      ? `Needs ${short} more ${short === 1 ? "player" : "players"}: join on a phone or computer, or play from this screen`
      : over
        ? `Takes ${maxPlayers} players at most`
        : `${players} players ready`);

  return (
    <div className="scrim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={dialog} className="sheet" role="dialog" aria-modal="true" aria-labelledby="setup-title" tabIndex={-1}>
        <header className="sheet-head">
          <span className="tile-icon" style={{ background: game.color, transform: `rotate(${game.tilt}deg)`, width: 48, height: 48 }}>
            <GameIcon path={game.icon} size={26} />
          </span>
          <div className="sheet-titles">
            <h2 id="setup-title">{game.name}</h2>
            <span>{blurb}</span>
          </div>
          <button type="button" className="icon-btn" aria-label={`Close ${game.name} settings`} onClick={onClose}>
            <GameIcon path="M6 6l12 12M18 6L6 18" size={22} />
          </button>
        </header>

        <div className="settings">{children}</div>

        <footer className="sheet-foot">
          <span className={problem || over ? "sheet-note sheet-note-bad" : "sheet-note"}>{note}</span>
          <button type="button" className="btn btn-quiet btn-sm" onClick={onReset}>
            Reset
          </button>
          <button type="button" className="btn btn-lime" disabled={!!problem || short > 0 || over > 0} onClick={onStart}>
            Start {game.name}
          </button>
        </footer>
      </div>
    </div>
  );
}
