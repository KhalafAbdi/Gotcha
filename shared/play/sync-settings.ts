/** Sync settings, apart from the rules so the setup sheet can load them alone. */
export interface SyncSettings {
  /** Prompts in a game; the last is the bonus round. */
  prompts: number;
  /** Seconds to write an answer. */
  answerTime: number;
}

export const syncChoices = { prompts: [8, 12, 16], answerTime: [15, 20, 30] };
export const defaultSyncSettings: SyncSettings = { prompts: 8, answerTime: 20 };
export const syncMaxAnswer = 30;

function pickFrom<T>(list: readonly T[], value: unknown, fallback: T): T {
  return list.includes(value as T) ? (value as T) : fallback;
}

export function cleanSyncSettings(raw: unknown): SyncSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = defaultSyncSettings;
  return {
    prompts: pickFrom(syncChoices.prompts, r.prompts, d.prompts),
    answerTime: pickFrom(syncChoices.answerTime, r.answerTime, d.answerTime),
  };
}
