import { afterEach, describe, expect, it, vi } from "vitest";
import { randomCode } from "../shared/code.ts";
import type { ServerMessage } from "../shared/protocol.ts";
import { createRooms } from "./rooms.ts";

function socket() {
  const got: ServerMessage[] = [];
  const ws = { open: true, send: (text: string) => got.push(JSON.parse(text)), close() {} };
  return { ws, got, last: () => got.at(-1) };
}

afterEach(() => vi.useRealTimers());

describe("rooms", () => {
  it("frees the seat of someone long gone, so a full room takes a new player", () => {
    vi.useFakeTimers();
    const rooms = createRooms();
    const code = randomCode();
    const host = socket();
    rooms.connect(host.ws).message(JSON.stringify({ t: "hello", code, role: "screen", hostKey: "host-key-123", player: null }));

    const players = Array.from({ length: 10 }, (_, i) => {
      const s = socket();
      const c = rooms.connect(s.ws);
      c.message(JSON.stringify({ t: "hello", code, role: "player", playerId: null, name: `P${i}` }));
      return { s, c };
    });
    const newcomer = () => {
      const s = socket();
      rooms.connect(s.ws).message(JSON.stringify({ t: "hello", code, role: "player", playerId: null, name: "Late" }));
      return s;
    };

    expect(newcomer().got.some((m) => m.t === "error")).toBe(true);

    players[0].c.close();
    expect(newcomer().got.some((m) => m.t === "error")).toBe(true);

    vi.advanceTimersByTime(11_000);
    const late = newcomer();
    expect(late.got.some((m) => m.t === "error")).toBe(false);
    expect(late.got.some((m) => m.t === "joined")).toBe(true);
  });
});
