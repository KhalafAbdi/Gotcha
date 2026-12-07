/** Faker settings and limits, apart from the rules so the setup sheet and screens load without the word list. */
export interface FakerSettings {
  rounds: number;
  /** Lines each player draws a round: once or twice round the table. */
  perPlayer: number;
  /** Seconds for one line. */
  lineTime: number;
}

export const fakerChoices = {
  rounds: [1, 2, 3, 4, 5, 6, 8, 10],
  perPlayer: [1, 2],
  lineTime: [10, 15, 20, 30],
};

export const defaultFakerSettings: FakerSettings = { rounds: 3, perPlayer: 2, lineTime: 20 };

/** Points are whole numbers on a 0–1000 grid, x then y. */
export const fakerGrid = 1000;
/** Numbers in one line (two a point): plenty for one long careful line, small enough to send to everyone. */
export const fakerMaxLine = 1000;
/** Numbers in one ink move. */
export const fakerMaxChunk = 200;
export const fakerMaxGuess = 40;

/** Seconds to read your card, to vote, for the caught faker to guess, before the next round starts by itself. */
export const fakerTimes = { look: 8, vote: 60, guess: 30, result: 45 };

/** The faker scores when they get away or name the word; when they’re caught, everyone else does, and more for voting them. */
export const fakerPoints = { escape: 3, guess: 3, caught: 1, rightVote: 1 };

function pickFrom<T>(list: readonly T[], value: unknown, fallback: T): T {
  return list.includes(value as T) ? (value as T) : fallback;
}

export function cleanFakerSettings(raw: unknown): FakerSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = defaultFakerSettings;
  return {
    rounds: pickFrom(fakerChoices.rounds, r.rounds, d.rounds),
    perPlayer: pickFrom(fakerChoices.perPlayer, r.perPlayer, d.perPlayer),
    lineTime: pickFrom(fakerChoices.lineTime, r.lineTime, d.lineTime),
  };
}
