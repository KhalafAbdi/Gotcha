import type { PlayerInfo } from "../../shared/protocol.ts";
import { Avatar, place } from "./bits";

type Ranked = PlayerInfo & { score: number };

interface Props {
  ranked: Ranked[];
  me: string | null;
  /** One line over the winner, e.g. “Game over · the last word was book”. */
  kicker: string;
  host: boolean;
  onBack: () => void;
  onAgain: () => void;
}

function names(list: string[]): string {
  return list.length <= 1 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

/** The end of a game: the top three on a podium, everyone else under it. */
export function GameOver({ ranked, me, kicker, host, onBack, onAgain }: Props) {
  const placeOf = (p: Ranked) => ranked.findIndex((r) => r.score === p.score) + 1;
  const winners = ranked.filter((p) => placeOf(p) === 1);
  const title =
    winners.length === 0
      ? "Game over"
      : winners.length === 1
        ? winners[0].id === me
          ? "You win"
          : `${winners[0].name} wins`
        : `${names(winners.map((w) => (w.id === me ? "You" : w.name)))} tie`;
  const top = ranked.slice(0, 3);
  // Second on the left, first in the middle, third on the right.
  const stage = top.length === 3 ? [top[1], top[0], top[2]] : top.length === 2 ? [top[1], top[0]] : top;
  const rest = ranked.slice(3);

  return (
    <div className="over" role="dialog" aria-modal="true" aria-labelledby="over-title">
      <div className="over-inner">
        <span className="over-kicker">{kicker}</span>
        <h1 id="over-title" className="over-title">
          {title}
        </h1>

        <ol className="pod" aria-label="Top three">
          {stage.map((p) => {
            const at = placeOf(p);
            return (
              <li key={p.id} className={`pod-spot pod-${Math.min(at, 3)}${p.id === me ? " pod-you" : ""}`}>
                <Avatar player={p} size={at === 1 ? 76 : 60} />
                <span className="pod-name">{p.id === me ? "You" : p.name}</span>
                <span className="pod-score">{p.score}</span>
                <span className="pod-block">
                  <span className="pod-place">{place(at)}</span>
                </span>
              </li>
            );
          })}
        </ol>

        {rest.length > 0 ? (
          <ol className="over-rest" aria-label="Everyone else">
            {rest.map((p, i) => (
              <li key={p.id} className={`over-row${p.id === me ? " over-you" : ""}`} style={{ animationDelay: `${0.9 + i * 0.05}s` }}>
                <span className="over-place">{place(placeOf(p))}</span>
                <Avatar player={p} size={32} />
                <span className="over-name">{p.id === me ? `${p.name} (you)` : p.name}</span>
                <span className="over-score">{p.score}</span>
              </li>
            ))}
          </ol>
        ) : null}

        {host ? (
          <div className="over-actions">
            <button type="button" className="btn btn-quiet" onClick={onBack}>
              Back to games
            </button>
            <button type="button" className="btn btn-lime" onClick={onAgain}>
              Play again
            </button>
          </div>
        ) : (
          <span className="over-wait">The host picks what’s next</span>
        )}
      </div>
    </div>
  );
}
