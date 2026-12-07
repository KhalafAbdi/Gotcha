import { cleanAvatar, cleanColor, type AvatarParts, type Look } from "../shared/avatar.ts";
import { randomCode } from "../shared/code.ts";

export { cleanCode, codeLength, isRoomCode } from "../shared/code.ts";

export const newRoomCode = () => randomCode();

export function roomUrl(code: string): string {
  return `${window.location.origin}/room/${code}`;
}

// Per tab, so one browser can be the big screen in one tab and a player in another.
const hostKey = (code: string) => `gotcha-host-${code}`;
const playerKey = (code: string) => `gotcha-player-${code}`;
const nameKey = "gotcha-name";

export function markHost(code: string): void {
  sessionStorage.setItem(hostKey(code), randomCode(16));
}

export function hostKeyFor(code: string): string | null {
  return sessionStorage.getItem(hostKey(code));
}

export interface Identity {
  playerId: string | null;
  name: string;
  /** How they asked to look when they joined. */
  avatar?: AvatarParts;
  color?: string;
}

export function savedIdentity(code: string): Identity | null {
  try {
    const raw = sessionStorage.getItem(playerKey(code));
    return raw ? (JSON.parse(raw) as Identity) : null;
  } catch {
    return null;
  }
}

export function saveIdentity(code: string, identity: Identity): void {
  sessionStorage.setItem(playerKey(code), JSON.stringify(identity));
  localStorage.setItem(nameKey, identity.name);
}

export function forgetIdentity(code: string): void {
  sessionStorage.removeItem(playerKey(code));
}

export function lastName(): string {
  return localStorage.getItem(nameKey) ?? "";
}

const lookKey = "gotcha-look";

/** The avatar you made last time, or null when yours still follows your name. */
export function lastLook(): Look | null {
  try {
    const raw = JSON.parse(localStorage.getItem(lookKey) ?? "null") as { avatar?: unknown; color?: unknown } | null;
    const avatar = cleanAvatar(raw?.avatar);
    const color = cleanColor(raw?.color);
    return avatar && color ? { avatar, color } : null;
  } catch {
    return null;
  }
}

export function saveLook(look: Look | null): void {
  try {
    if (look) localStorage.setItem(lookKey, JSON.stringify(look));
    else localStorage.removeItem(lookKey);
  } catch {
    // Private mode: it just won’t be remembered.
  }
}
