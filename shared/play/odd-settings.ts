/** Odd one settings and points, apart from the rules so the setup sheet can load them alone. */
export type OddPack = "everyday" | "work";

export interface OddSettings {
  rounds: number;
  /** Seconds to answer. */
  answerTime: number;
  /** Seconds to talk it over before the vote. */
  discussTime: number;
  /** “work” leaves out age, family and home questions. */
  pack: OddPack;
}

export const oddChoices = { rounds: [5, 8, 10], answerTime: [30, 45, 60], discussTime: [60, 90, 120] };
export const defaultOddSettings: OddSettings = { rounds: 5, answerTime: 45, discussTime: 90, pack: "everyday" };
export const oddMaxAnswer = 40;
/** Caught: everyone who voted for the odd one scores this. Not caught: the odd one scores `escape`. */
export const oddPoints = { spot: 2, escape: 3 };
/** Time to vote, after the talk. */
export const oddVoteMs = 30_000;
/** A reveal moves on by itself after this, if the host doesn’t. */
export const oddRevealMs = 45_000;

function pickFrom<T>(list: readonly T[], value: unknown, fallback: T): T {
  return list.includes(value as T) ? (value as T) : fallback;
}

export function cleanOddSettings(raw: unknown): OddSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = defaultOddSettings;
  return {
    rounds: pickFrom(oddChoices.rounds, r.rounds, d.rounds),
    answerTime: pickFrom(oddChoices.answerTime, r.answerTime, d.answerTime),
    discussTime: pickFrom(oddChoices.discussTime, r.discussTime, d.discussTime),
    pack: pickFrom<OddPack>(["everyday", "work"], r.pack, d.pack),
  };
}
