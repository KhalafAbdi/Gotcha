import { describe, expect, it } from "vitest";
import { dialScales } from "./dial-scales.ts";
import { dialRules as rules, pointsFor, revealSeconds, type DialState } from "./dial.ts";

const seats = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
let seed = 1;
const rand = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const ctx = (present: string[], now = 1000) => ({ now, present, rand });
const mctx = (present: string[], byHost = false, now = 1000) => ({ ...ctx(present, now), byHost });

function teamsGame(n = 4, settings = {}) {
  const players = seats(n);
  const ids = players.map((p) => p.id);
  const s = rules.start(rules.cleanSettings(settings), players, ctx(ids));
  return { s, ids };
}

function begin(n = 4, settings = {}) {
  const g = teamsGame(n, settings);
  expect(rules.move(g.s, null, { t: "go" }, mctx(g.ids, true))).toBe(true);
  return g;
}

const guesser = (s: DialState) => s.teams[s.active].members.find((id) => id !== s.readerId)!;
const caller = (s: DialState) => s.teams[1 - s.active].members[0];

describe("dial", () => {
  it("has enough scales", () => {
    expect(dialScales.length).toBeGreaterThanOrEqual(120);
    expect(new Set(dialScales.map((s) => s.join("|"))).size).toBe(dialScales.length);
  });

  it("scores bands", () => {
    expect(pointsFor(50, 50)).toBe(4);
    expect(pointsFor(52.5, 50)).toBe(4);
    expect(pointsFor(55, 50)).toBe(3);
    expect(pointsFor(60, 50)).toBe(2);
    expect(pointsFor(61, 50)).toBe(0);
  });

  it("cleans settings", () => {
    expect(rules.cleanSettings({ goal: 99, extra: "xx", clueTime: "a" })).toEqual(rules.defaultSettings);
    expect(rules.cleanSettings({ goal: 5, clueTime: 0, dialTime: 90 })).toEqual({ goal: 5, clueTime: 0, dialTime: 90 });
  });

  it("splits into teams the host can change", () => {
    const { s, ids } = teamsGame(5);
    expect(s.phase).toBe("teams");
    expect(s.teams.map((t) => t.members.length).sort()).toEqual([2, 3]);
    const mover = s.teams[0].members[0];
    const someoneElse = s.teams[1].members[0];
    expect(typeof rules.move(s, someoneElse, { t: "swap", id: mover }, mctx(ids))).toBe("string");
    expect(rules.move(s, mover, { t: "swap", id: mover }, mctx(ids))).toBe(true);
    expect(s.teams[1].members).toContain(mover);
    expect(typeof rules.move(s, mover, { t: "go" }, mctx(ids))).toBe("string");
    // Make a team of one: can’t start.
    for (const id of [...s.teams[0].members]) rules.move(s, null, { t: "swap", id }, mctx(ids, true));
    expect(typeof rules.move(s, null, { t: "go" }, mctx(ids, true))).toBe("string");
    expect(rules.move(s, null, { t: "shuffle" }, mctx(ids, true))).toBe(true);
    expect(rules.move(s, null, { t: "go" }, mctx(ids, true))).toBe(true);
    expect(s.phase).toBe("clue");
  });

  it("keeps the target secret until the reveal", () => {
    const { s, ids } = begin(4);
    const reader = s.readerId!;
    expect(rules.view(s, reader, { now: 0 }).target).toBe(s.target);
    for (const id of ids.filter((x) => x !== reader)) expect(rules.view(s, id, { now: 0 }).target).toBeNull();
    expect(rules.view(s, null, { now: 0 }).target).toBeNull();
    expect(rules.view(s, reader, { now: 0 }).rerollsLeft).toBe(2);
  });

  it("plays a whole turn with a call", () => {
    const { s, ids } = begin(4);
    const reader = s.readerId!;
    expect(typeof rules.move(s, guesser(s), { t: "clue", text: "soup" }, mctx(ids))).toBe("string");
    expect(typeof rules.move(s, reader, { t: "clue", text: "   " }, mctx(ids))).toBe("string");
    expect(rules.move(s, reader, { t: "clue", text: "  hot  soup " }, mctx(ids))).toBe(true);
    expect(s.clue).toBe("hot soup");
    expect(s.phase).toBe("dial");
    expect(typeof rules.move(s, reader, { t: "turn", value: 30 }, mctx(ids))).toBe("string");
    expect(typeof rules.move(s, caller(s), { t: "turn", value: 30 }, mctx(ids))).toBe("string");
    expect(typeof rules.move(s, guesser(s), { t: "turn", value: "x" }, mctx(ids))).toBe("string");
    const g = guesser(s);
    s.target = 40;
    expect(rules.move(s, g, { t: "turn", value: 150 }, mctx(ids))).toBe(true);
    expect(s.needle).toBe(100);
    rules.move(s, g, { t: "turn", value: 41 }, mctx(ids));
    expect(s.movedBy).toBe(g);
    expect(rules.move(s, g, { t: "lock" }, mctx(ids))).toBe(true);
    expect(s.phase).toBe("call");
    expect(typeof rules.move(s, g, { t: "call", side: "left" }, mctx(ids))).toBe("string");
    expect(rules.move(s, caller(s), { t: "call", side: "left" }, mctx(ids))).toBe(true);
    expect(s.phase).toBe("reveal");
    expect(s.result!.points).toBe(4);
    expect(s.result!.callRight).toBe(true);
    expect(s.teams[s.active].score).toBe(4);
    expect(s.teams[1 - s.active].score).toBe(1);
    for (const id of ids) expect(rules.view(s, id, { now: 0 }).target).toBe(40);
    expect(s.result!.gained[reader]).toBe(4);
    const active = s.active;
    expect(typeof rules.move(s, reader, { t: "next" }, mctx(ids))).toBe("string");
    expect(rules.move(s, null, { t: "next" }, mctx(ids, true))).toBe(true);
    expect(s.active).toBe(1 - active);
    expect(s.phase).toBe("clue");
  });

  it("gives a team behind on a bullseye another turn", () => {
    const { s, ids } = begin(4);
    s.teams[1 - s.active].score = 6;
    const active = s.active;
    rules.move(s, s.readerId, { t: "clue", text: "x" }, mctx(ids));
    s.target = 70;
    rules.move(s, guesser(s), { t: "turn", value: 70 }, mctx(ids));
    rules.move(s, guesser(s), { t: "lock" }, mctx(ids));
    rules.move(s, caller(s), { t: "call", side: "right" }, mctx(ids));
    expect(s.result!.catchUp).toBe(true);
    expect(s.result!.callRight).toBe(false);
    rules.move(s, null, { t: "next" }, mctx(ids, true));
    expect(s.active).toBe(active);
  });

  it("ends at the goal", () => {
    const { s, ids } = begin(4, { goal: 5 });
    s.teams[s.active].score = 3;
    rules.move(s, s.readerId, { t: "clue", text: "x" }, mctx(ids));
    s.target = 20;
    rules.move(s, guesser(s), { t: "turn", value: 24 }, mctx(ids));
    rules.move(s, guesser(s), { t: "lock" }, mctx(ids));
    rules.move(s, caller(s), { t: "call", side: "left" }, mctx(ids));
    expect(s.teams[s.active].score).toBe(6);
    expect(rules.tick(s, ctx(ids, 1000 + revealSeconds * 1000))).toBe(true);
    expect(s.phase).toBe("over");
  });

  it("plays as one team with 2 or 3", () => {
    const players = seats(3);
    const ids = players.map((p) => p.id);
    const s = rules.start(rules.defaultSettings, players, ctx(ids));
    expect(s.solo).toBe(true);
    expect(s.phase).toBe("clue");
    rules.move(s, s.readerId, { t: "clue", text: "x" }, mctx(ids));
    s.target = 10;
    rules.move(s, guesser(s), { t: "turn", value: 50 }, mctx(ids));
    rules.move(s, guesser(s), { t: "lock" }, mctx(ids));
    expect(s.phase).toBe("reveal");
    expect(s.result).toMatchObject({ points: 0, callRight: null, catchUp: false });
    const first = s.readerId;
    rules.move(s, null, { t: "next" }, mctx(ids, true));
    expect(s.readerId).not.toBe(first);
  });

  it("runs out the clue timer and passes the turn", () => {
    const { s, ids } = begin(4, { clueTime: 30 });
    const active = s.active;
    expect(rules.tick(s, ctx(ids, 1000 + 29_000))).toBe(false);
    expect(rules.tick(s, ctx(ids, 1000 + 30_000))).toBe(true);
    expect(s.active).toBe(1 - active);
    expect(s.notice).toMatch(/ran out of time/);
  });

  it("locks the dial when its time is up", () => {
    const { s, ids } = begin(4, { dialTime: 60 });
    rules.move(s, s.readerId, { t: "clue", text: "x" }, mctx(ids, false, 2000));
    expect(rules.tick(s, ctx(ids, 2000 + 60_000))).toBe(true);
    expect(s.phase).toBe("call");
    expect(s.lockedBy).toBeNull();
  });

  it("handles people leaving", () => {
    const { s, ids } = begin(4, { clueTime: 0 });
    const reader = s.readerId!;
    const active = s.active;
    // Reader leaves while thinking: their team’s other player can’t play alone, so the other team goes.
    expect(rules.tick(s, ctx(ids.filter((x) => x !== reader)))).toBe(true);
    expect(s.active).toBe(1 - active);
    expect(s.notice).toMatch(/left/);
    // Everyone on the calling side leaves: the call is skipped.
    const present = ids.filter((x) => x !== reader);
    rules.move(s, s.readerId, { t: "clue", text: "x" }, mctx(present));
    rules.move(s, guesser(s), { t: "lock" }, mctx(present));
    expect(s.phase).toBe("call");
    const callers = s.teams[1 - s.active].members;
    expect(rules.tick(s, ctx(present.filter((x) => !callers.includes(x))))).toBe(true);
    expect(s.phase).toBe("reveal");
    // Nobody left who can play: the game ends.
    rules.move(s, null, { t: "next" }, mctx([], true));
    expect(s.phase).toBe("over");
  });

  it("locks when every guesser leaves", () => {
    const { s, ids } = begin(4);
    rules.move(s, s.readerId, { t: "clue", text: "x" }, mctx(ids));
    const g = guesser(s);
    expect(rules.tick(s, ctx(ids.filter((x) => x !== g)))).toBe(true);
    expect(s.phase).toBe("call");
  });

  it("rejects junk", () => {
    const { s, ids } = begin(4);
    expect(typeof rules.move(s, "p0", null, mctx(ids))).toBe("string");
    expect(typeof rules.move(s, "p0", { t: "nope" }, mctx(ids))).toBe("string");
    expect(typeof rules.move(s, "p0", { t: "call", side: "left" }, mctx(ids))).toBe("string");
    rules.move(s, s.readerId, { t: "reroll" }, mctx(ids));
    rules.move(s, s.readerId, { t: "reroll" }, mctx(ids));
    expect(typeof rules.move(s, s.readerId, { t: "reroll" }, mctx(ids))).toBe("string");
  });
});
