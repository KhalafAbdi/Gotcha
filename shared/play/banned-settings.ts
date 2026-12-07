/** Banned settings, apart from the rules so the setup sheet doesn’t load the cards. */
export interface BannedSettings {
  /** Seconds a turn lasts. */
  turnTime: number;
  /** How many times each player talks (the bigger team sets the count, so both teams get the same turns). */
  rounds: number;
  /** Skips a talker has each turn; 0 is no limit. */
  skips: number;
}

export const bannedChoices = { turnTime: [45, 60, 90], rounds: [1, 2, 3], skips: [1, 2, 3, 0] };
export const defaultBannedSettings: BannedSettings = { turnTime: 60, rounds: 1, skips: 2 };

function pickFrom(list: number[], value: unknown, fallback: number): number {
  return typeof value === "number" && list.includes(value) ? value : fallback;
}

export function cleanBannedSettings(raw: unknown): BannedSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = defaultBannedSettings;
  return {
    turnTime: pickFrom(bannedChoices.turnTime, r.turnTime, d.turnTime),
    rounds: pickFrom(bannedChoices.rounds, r.rounds, d.rounds),
    skips: pickFrom(bannedChoices.skips, r.skips, d.skips),
  };
}
