/** Ranked settings, apart from the rules so the setup sheet can load them alone. */
export interface RankedSettings {
  /** Times round the table: everyone judges this many times. */
  laps: number;
  /** Seconds to put the five in order. */
  rankTime: number;
}

export const rankedChoices = { laps: [1, 2], rankTime: [30, 45, 60, 90] };
export const defaultRankedSettings: RankedSettings = { laps: 1, rankTime: 45 };

function pickFrom<T>(list: readonly T[], value: unknown, fallback: T): T {
  return list.includes(value as T) ? (value as T) : fallback;
}

export function cleanRankedSettings(raw: unknown): RankedSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = defaultRankedSettings;
  return {
    laps: pickFrom(rankedChoices.laps, r.laps, d.laps),
    rankTime: pickFrom(rankedChoices.rankTime, r.rankTime, d.rankTime),
  };
}
