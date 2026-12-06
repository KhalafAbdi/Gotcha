// No 0/O, 1/I/L: codes are read out loud across a room.
const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export const codeLength = 4;

export function randomCode(length = codeLength): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

export function cleanCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, codeLength);
}

export function isRoomCode(code: string): boolean {
  return code.length === codeLength && [...code].every((c) => alphabet.includes(c));
}
