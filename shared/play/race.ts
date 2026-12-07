/**
 * Races for the reaction games (Hunt, Jolt, Pair). Each phone times its own tap from the moment it showed the
 * prompt, so a phone nearer the router has no edge: the server only collects those times and picks the fastest.
 */

/** After the first good tap arrives, how long the server waits for faster ones still on their way. */
export const raceWindowMs = 300;
/** Faster than this is a guess, not a reaction. */
export const minReactionMs = 100;

export interface Claim {
  id: string;
  ms: number;
  /** Arrival order, for ties. */
  order: number;
}

export interface Race {
  openedAt: number;
  /** Server time the first claim arrived, or null. */
  firstAt: number | null;
  claims: Claim[];
}

export function openRace(now: number): Race {
  return { openedAt: now, firstAt: null, claims: [] };
}

/**
 * A phone’s own time, cleaned: at least 100 ms, and never more than the server has been waiting (the phone saw the
 * prompt after the server sent it, so an honest time can’t be longer).
 */
export function claimTime(race: Race, raw: unknown, now: number): number {
  const waited = Math.max(minReactionMs, now - race.openedAt);
  const ms = typeof raw === "number" && Number.isFinite(raw) ? raw : waited;
  return Math.round(Math.min(waited, Math.max(minReactionMs, ms)));
}

/** True when this is the player’s first claim. */
export function addClaim(race: Race, id: string, raw: unknown, now: number): boolean {
  if (race.claims.some((c) => c.id === id)) return false;
  race.claims.push({ id, ms: claimTime(race, raw, now), order: race.claims.length });
  race.firstAt ??= now;
  return true;
}

export function hasClaimed(race: Race, id: string): boolean {
  return race.claims.some((c) => c.id === id);
}

/** The window after the first claim has closed. */
export function raceSettled(race: Race, now: number): boolean {
  return race.firstAt !== null && now >= race.firstAt + raceWindowMs;
}

/** Fastest first; a tie goes to whoever arrived first. */
export function rankClaims(race: Race): Claim[] {
  return [...race.claims].sort((a, b) => a.ms - b.ms || a.order - b.order);
}

export function shuffled<T>(list: readonly T[], rand: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function oneOf<T>(list: readonly T[], value: unknown, fallback: T): T {
  return list.includes(value as T) ? (value as T) : fallback;
}

/** A small seeded random source for tests. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}
