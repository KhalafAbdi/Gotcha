/** Ballpark settings, apart from the rules so the setup sheet can load them without the questions. */
export type BallparkBets = "late" | "all" | "off";

export interface BallparkSettings {
  questions: number;
  /** Seconds to guess each question. */
  guessTime: number;
  /** When players bet on whose guess is closest: the last few questions, every one, or never. */
  bets: BallparkBets;
}

export const ballparkChoices = { questions: [8, 10, 15], guessTime: [20, 30, 45] };
export const ballparkBetChoices: BallparkBets[] = ["late", "all", "off"];
export const defaultBallparkSettings: BallparkSettings = { questions: 10, guessTime: 30, bets: "late" };
/** How many questions at the end are bonus rounds when bets are “late”. */
export const ballparkLateBets = 3;
/** The biggest guess: twelve digits. */
export const ballparkMaxGuess = 999_999_999_999;
export const ballparkPoints = { places: [3, 2, 1], exact: 2, bet: 2 };

function pickFrom<T>(list: readonly T[], value: unknown, fallback: T): T {
  return list.includes(value as T) ? (value as T) : fallback;
}

export function cleanBallparkSettings(raw: unknown): BallparkSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = defaultBallparkSettings;
  return {
    questions: pickFrom(ballparkChoices.questions, r.questions, d.questions),
    guessTime: pickFrom(ballparkChoices.guessTime, r.guessTime, d.guessTime),
    bets: pickFrom(ballparkBetChoices, r.bets, d.bets),
  };
}

/** A whole number with thousands separators, or a year as it is. */
export function formatNumber(n: number, year = false): string {
  if (year) return String(n);
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
