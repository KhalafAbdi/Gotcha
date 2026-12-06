import { useEffect, useRef } from "react";
import type { PlayerInfo } from "../../shared/protocol.ts";
import { Avatar } from "../components/bits";
import { GameIcon } from "../components/GameIcon";
import type { Game } from "../games";

interface Props {
  game: Game;
  /** Players here who picked this game, you included. */
  pickers: PlayerInfo[];
  me: string | null;
  picked: boolean;
  onPick: (picked: boolean) => void;
  onClose: () => void;
}

function names(list: string[]): string {
  return list.length <= 1 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

/** A player’s Read more: how the game plays, and Pick this. Only the host starts games. */
export function GameInfo({ game, pickers, me, picked, onPick, onClose }: Props) {
  const dialog = useRef<HTMLDivElement>(null);
  const others = pickers.filter((p) => p.id !== me);

  useEffect(() => {
    dialog.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="scrim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={dialog} className="sheet info-sheet" role="dialog" aria-modal="true" aria-labelledby="info-title" tabIndex={-1}>
        <header className="sheet-head">
          <span className="tile-icon" style={{ background: game.color, transform: `rotate(${game.tilt}deg)`, width: 48, height: 48 }}>
            <GameIcon path={game.icon} size={26} />
          </span>
          <div className="sheet-titles">
            <h2 id="info-title">{game.name}</h2>
            <span>
              {game.mode} · {game.players} players
            </span>
          </div>
          <button type="button" className="icon-btn" aria-label={`Close ${game.name}`} onClick={onClose}>
            <GameIcon path="M6 6l12 12M18 6L6 18" size={22} />
          </button>
        </header>

        <ol className="info-steps">
          {game.about.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>

        <footer className="info-foot">
          {others.length ? (
            <span className="info-pickers">
              <span className="info-avatars">
                {others.map((p) => (
                  <Avatar key={p.id} player={p} size={28} />
                ))}
              </span>
              {names(others.map((p) => p.name))} {others.length === 1 ? "wants" : "want"} to play this
            </span>
          ) : null}
          {me ? (
            <button type="button" className={picked ? "btn btn-quiet" : "btn btn-lime"} onClick={() => onPick(!picked)}>
              {picked ? "Unpick" : "I want to play this"}
            </button>
          ) : null}
          <span className="info-note">The host picks what we play and starts it</span>
        </footer>
      </div>
    </div>
  );
}
