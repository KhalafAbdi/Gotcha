/** Who’s who settings, apart from the rules so the setup sheet can load them alone. */
export type WhoPack = "everyday" | "work";

export interface WhoSettings {
  perPlayer: number;
  /** Seconds to guess each answer. */
  guessTime: number;
  /** “work” leaves out family, age and home questions. */
  pack: WhoPack;
  /** The host’s own questions, dealt first. */
  custom: string[];
}

export const whoChoices = { perPlayer: [2, 3, 4], guessTime: [15, 20, 30] };
export const defaultWhoSettings: WhoSettings = { perPlayer: 3, guessTime: 20, pack: "everyday", custom: [] };
export const whoMaxAnswer = 60;
export const whoMaxCustom = 30;
export const whoMaxQuestion = 100;

function pickFrom<T>(list: readonly T[], value: unknown, fallback: T): T {
  return list.includes(value as T) ? (value as T) : fallback;
}

/** One question per line: trimmed, deduplicated, kept short. */
export function cleanCustom(raw: unknown): string[] {
  const lines = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split("\n") : [];
  const out: string[] = [];
  for (const line of lines) {
    if (typeof line !== "string") continue;
    const text = line.normalize("NFC").replace(/\s+/g, " ").trim().slice(0, whoMaxQuestion);
    if (text && !out.some((x) => x.toLowerCase() === text.toLowerCase())) out.push(text);
    if (out.length >= whoMaxCustom) break;
  }
  return out;
}

export function cleanWhoSettings(raw: unknown): WhoSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = defaultWhoSettings;
  return {
    perPlayer: pickFrom(whoChoices.perPlayer, r.perPlayer, d.perPlayer),
    guessTime: pickFrom(whoChoices.guessTime, r.guessTime, d.guessTime),
    pack: pickFrom<WhoPack>(["everyday", "work"], r.pack, d.pack),
    custom: cleanCustom(r.custom),
  };
}
