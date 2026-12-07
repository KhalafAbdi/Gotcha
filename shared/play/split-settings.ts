/** Split settings, apart from the rules so the setup sheet can load them without the statements. */
export type SplitPack = "everyday" | "work";

export interface SplitSettings {
  /** How many statements in a game. */
  rounds: number;
  /** Seconds to vote and guess on each. */
  time: number;
  pack: SplitPack;
  /** The reveal shows who agreed and who didn’t. Off keeps votes anonymous. */
  showVotes: boolean;
}

export const splitChoices = { rounds: [8, 12, 16], time: [20, 30, 45] };
export const defaultSplitSettings: SplitSettings = { rounds: 12, time: 30, pack: "everyday", showVotes: true };

function pickFrom<T>(list: readonly T[], value: unknown, fallback: T): T {
  return list.includes(value as T) ? (value as T) : fallback;
}

export function cleanSplitSettings(raw: unknown): SplitSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = defaultSplitSettings;
  return {
    rounds: pickFrom(splitChoices.rounds, r.rounds, d.rounds),
    time: pickFrom(splitChoices.time, r.time, d.time),
    pack: pickFrom<SplitPack>(["everyday", "work"], r.pack, d.pack),
    showVotes: typeof r.showVotes === "boolean" ? r.showVotes : d.showVotes,
  };
}
