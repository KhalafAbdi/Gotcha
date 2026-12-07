import { playerColors } from "./protocol.ts";

/** A player’s creature: one number per part. The colour is the player’s colour, which the room keeps one-per-player. */
export interface AvatarParts {
  shape: number;
  eyes: number;
  mouth: number;
  top: number;
  extra: number;
}

export type AvatarPart = keyof AvatarParts;

/** How many of each part there are. */
export const avatarCounts: Record<AvatarPart, number> = { shape: 6, eyes: 8, mouth: 8, top: 8, extra: 6 };
export const avatarParts = Object.keys(avatarCounts) as AvatarPart[];

/** Glasses over shades look like a mistake. */
const glasses = 3;
const shades = 7;

/** An avatar from a browser: never trust it. Null when it isn’t one. */
export function cleanAvatar(raw: unknown): AvatarParts | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const out = {} as AvatarParts;
  for (const part of avatarParts) {
    const n = r[part];
    if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n >= avatarCounts[part]) return null;
    out[part] = n;
  }
  return out;
}

/** A player colour from a browser, or null. */
export function cleanColor(raw: unknown): string | null {
  return typeof raw === "string" && playerColors.includes(raw) ? raw : null;
}

function hash(text: string): number {
  let h = 2166136261;
  for (const ch of text.trim().toLowerCase()) {
    h ^= ch.codePointAt(0) ?? 0;
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A small seeded random source. */
export function avatarRandom(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Look {
  avatar: AvatarParts;
  color: string;
}

/** A whole creature, colour included, from a random source. Tops and extras are left off now and then. */
export function randomLook(rand: () => number): Look {
  const color = playerColors[Math.floor(rand() * playerColors.length)] ?? playerColors[0];
  const avatar = {} as AvatarParts;
  for (const part of avatarParts) avatar[part] = Math.floor(rand() * avatarCounts[part]);
  if (rand() < 0.33) avatar.extra = 0;
  if (rand() < 0.25) avatar.top = 0;
  if (avatar.eyes === shades && avatar.extra === glasses) avatar.extra = 0;
  return { avatar, color };
}

/** The creature a name starts as: the same name always makes the same one. */
export function lookFromName(name: string): Look {
  return randomLook(avatarRandom(hash(name)));
}

export function sameAvatar(a: AvatarParts | null | undefined, b: AvatarParts | null | undefined): boolean {
  return !!a && !!b && avatarParts.every((p) => a[p] === b[p]);
}
