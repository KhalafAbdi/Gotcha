import { useCallback, useLayoutEffect, useRef } from "react";
import type { PlayerInfo } from "../../shared/protocol.ts";
import { Avatar, place } from "../components/bits";
import "./race.css";

/**
 * Times a tap from the moment this device showed the prompt: the reaction games send that time, so a slow Wi‑Fi
 * link costs nothing. `key` changes with each prompt, or is null while nothing is showing.
 */
export function useReaction(key: string | null): () => number | null {
  const shown = useRef<{ key: string; at: number } | null>(null);
  useLayoutEffect(() => {
    if (key !== null && shown.current?.key !== key) shown.current = { key, at: performance.now() };
  }, [key]);
  return useCallback(() => (key !== null && shown.current?.key === key ? Math.round(performance.now() - shown.current.at) : null), [key]);
}

export const seconds = (ms: number) => `${(ms / 1000).toFixed(2)} s`;

export interface RaceRow {
  id: string;
  score: number;
  /** A short note under the name, like “best 0.61 s”. */
  note?: string;
  left?: boolean;
  /** Just scored. */
  hot?: boolean;
}

/** The scores beside a reaction game: highest first. */
export function RaceScores({ rows, info, me, label = "Scores" }: { rows: RaceRow[]; info: (id: string) => PlayerInfo; me: string | null; label?: string }) {
  const sorted = [...rows].sort((a, b) => b.score - a.score);
  const placeOf = (r: RaceRow) => sorted.findIndex((x) => x.score === r.score) + 1;
  return (
    <ol className="race-scores" aria-label={label}>
      {sorted.map((r) => {
        const p = info(r.id);
        return (
          <li key={r.id} className={`race-score${r.id === me ? " race-score-you" : ""}${r.hot ? " race-score-hot" : ""}${r.left ? " player-away" : ""}`}>
            <span className="race-place">{place(placeOf(r))}</span>
            <Avatar player={p} size={30} />
            <span className="race-name">
              <strong>{r.id === me ? "You" : p.name}</strong>
              {r.note ? <span>{r.note}</span> : null}
            </span>
            <span className="race-points">{r.score}</span>
          </li>
        );
      })}
    </ol>
  );
}
