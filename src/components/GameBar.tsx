import type { Game } from "../games";
import { GameIcon } from "./GameIcon";

interface Props {
  game: Game;
  title: string;
  /** One short line under the title: what to do now. */
  line?: string;
  /** The host gets a back button that ends the game. */
  onEnd?: () => void;
}

/** The bar at the top of every game: back (host only), the game’s tile, what’s happening. */
export function GameBar({ game, title, line, onEnd }: Props) {
  return (
    <header className="game-bar">
      {onEnd ? (
        <button type="button" className="icon-btn" aria-label="End game and go back to all games" onClick={onEnd}>
          <GameIcon path="M15 6l-6 6 6 6" size={22} />
        </button>
      ) : null}
      <span className="tile-icon stage-icon" style={{ background: game.color }}>
        <GameIcon path={game.icon} size={24} />
      </span>
      <div className="stage-titles">
        <h1>{title}</h1>
        {line ? <span>{line}</span> : null}
      </div>
    </header>
  );
}

/** Asks before ending a game that’s still going. */
export function confirmEnd(gameName: string, over: boolean): boolean {
  return over || window.confirm(`End this game of ${gameName}? The scores go.`);
}
