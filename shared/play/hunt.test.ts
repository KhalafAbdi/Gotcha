import { describe, expect, it } from "vitest";
import { cleanHuntSettings, defaultHuntSettings, firstMaths, huntAnswer, huntCallMs, huntChoices, huntCountdownMs, huntFreezeMs, huntRules, huntShowMs, huntOps, pickMaths, type HuntOp, type HuntSettings, type HuntState } from "./hunt.ts";
import { raceWindowMs, seeded } from "./race.ts";

const seats = ["a", "b", "c"].map((id) => ({ id, name: id.toUpperCase() }));
const ids = seats.map((s) => s.id);

function begin(settings: Partial<HuntSettings> = {}) {
  const rand = seeded(7);
  const state = huntRules.start({ ...defaultHuntSettings, ...settings }, seats, { now: 0, present: ids, rand });
  huntRules.tick(state, { now: huntCountdownMs, present: ids, rand });
  return { state, rand };
}

const tap = (state: HuntState, by: string | null, n: number, now: number, ms = 500, call = String(state.index)) =>
  huntRules.move(state, by, { t: "tap", call, n, ms }, { now, present: ids, rand: Math.random, byHost: false });

const tick = (state: HuntState, now: number, present = ids) => huntRules.tick(state, { now, present, rand: seeded(3) });

describe("hunt", () => {
  it("cleans settings from a browser", () => {
    expect(cleanHuntSettings({ calls: 99, sums: "yes" })).toEqual(defaultHuntSettings);
    expect(cleanHuntSettings(null)).toEqual(defaultHuntSettings);
    expect(cleanHuntSettings({ size: 64, calls: 20, add: false, sub: "no", mul: true, div: true })).toEqual({ size: 64, calls: 20, add: false, sub: defaultHuntSettings.sub, mul: true, div: true });
    expect(cleanHuntSettings({ size: 99 }).size).toBe(defaultHuntSettings.size);
  });

  it("reads settings saved with the old sums switch", () => {
    expect(cleanHuntSettings({ calls: 20, sums: true })).toEqual({ size: 100, calls: 20, add: true, sub: false, mul: false, div: false });
    expect(cleanHuntSettings({ calls: 10, sums: false })).toEqual({ size: 100, calls: 10, add: false, sub: false, mul: false, div: false });
    expect(firstMaths(cleanHuntSettings({ calls: 15, sums: false }))).toBeNull();
  });

  it("offers boards that hold more numbers than the most calls", () => {
    for (const size of huntChoices.size) expect(size).toBeGreaterThan(Math.max(...huntChoices.calls));
  });

  it("deals boards of the chosen size", () => {
    for (const size of huntChoices.size) {
      const { state } = begin({ size });
      for (const id of ids) expect([...state.boards[id]].sort((x, y) => x - y)).toEqual(Array.from({ length: size }, (_, i) => i + 1));
      expect(state.target).toBeLessThanOrEqual(size);
    }
  });

  it("works out every kind of call from its text", () => {
    expect(huntAnswer("42")).toBe(42);
    expect(huntAnswer("7 + 38")).toBe(45);
    expect(huntAnswer("50 − 8")).toBe(42);
    expect(huntAnswer("6 × 7")).toBe(42);
    expect(huntAnswer("84 ÷ 2")).toBe(42);
  });

  const symbols: Record<HuntOp, string> = { add: "+", sub: "−", mul: "×", div: "÷" };
  for (const op of huntOps) {
    it(`makes ${op} calls whose answers are whole, on the board and still there`, () => {
      const rand = seeded(11);
      for (const size of huntChoices.size) {
        const s = { ...cleanHuntSettings({ size }), add: false, sub: false, mul: false, div: false, [op]: true };
        const all = Array.from({ length: size }, (_, i) => i + 1);
        for (let k = 0; k < 400; k++) {
          const left = all.filter(() => rand() < 0.6);
          const call = pickMaths(s, left, rand);
          if (!call) continue;
          const m = /^(\d+) (.) (\d+)$/.exec(call.text);
          expect(m, call.text).not.toBeNull();
          const [a, sym, b] = [Number(m![1]), m![2], Number(m![3])];
          expect(sym).toBe(symbols[op]);
          for (const x of [a, b]) {
            expect(x).toBeGreaterThanOrEqual(1);
            expect(x).toBeLessThanOrEqual(size);
          }
          if (op === "mul") expect(Math.max(a, b)).toBeLessThanOrEqual(10);
          if (op === "div") {
            expect(b).toBeLessThanOrEqual(10);
            expect(a % b).toBe(0);
          }
          expect(huntAnswer(call.text)).toBe(call.target);
          expect(left).toContain(call.target);
        }
      }
    });
  }

  it("gives a plain number when no kind of maths can make one from what is left", () => {
    const s = { ...defaultHuntSettings, add: false, sub: false, mul: true, div: false };
    expect(pickMaths(s, [1, 7, 97], seeded(1))).toBeNull();
  });

  it("counts down, then calls a number and gives everyone their own shuffled board", () => {
    const { state } = begin();
    expect(state.phase).toBe("live");
    expect(state.text).toBe(String(state.target));
    for (const id of ids) expect([...state.boards[id]].sort((x, y) => x - y)).toEqual(Array.from({ length: 100 }, (_, i) => i + 1));
    expect(state.boards.a).not.toEqual(state.boards.b);
  });

  it("gives the point to the fastest phone time, not the first to arrive", () => {
    const { state } = begin();
    const t = huntCountdownMs;
    expect(tap(state, "a", state.target, t + 900, 800)).toBe(true);
    expect(tap(state, "b", state.target, t + 1000, 620)).toBe(true);
    expect(tick(state, t + 900 + raceWindowMs - 1)).toBe(false);
    expect(tick(state, t + 900 + raceWindowMs)).toBe(true);
    expect(state.phase).toBe("found");
    expect(state.result).toMatchObject({ by: "b", ms: 620 });
    expect(state.players.find((p) => p.id === "b")?.score).toBe(1);
  });

  it("never takes a time faster than 100 ms or longer than the server waited", () => {
    const { state } = begin();
    const t = huntCountdownMs;
    tap(state, "a", state.target, t + 300, 5);
    tap(state, "b", state.target, t + 400, 99999);
    expect(state.race.claims.map((c) => c.ms)).toEqual([100, 400]);
  });

  it("freezes a wrong tap for a second", () => {
    const { state } = begin();
    const t = huntCountdownMs;
    const wrong = state.target === 1 ? 2 : 1;
    expect(tap(state, "a", wrong, t + 100)).toBe(true);
    expect(tap(state, "a", state.target, t + 100 + huntFreezeMs - 1)).toBe(false);
    expect(tap(state, "a", state.target, t + 100 + huntFreezeMs)).toBe(true);
  });

  it("ignores stale calls, the host’s screen and second taps", () => {
    const { state } = begin();
    const t = huntCountdownMs;
    expect(tap(state, "a", state.target, t + 100, 500, "9")).toBe(false);
    expect(tap(state, null, state.target, t + 100)).toBe(false);
    expect(tap(state, "a", state.target, t + 100)).toBe(true);
    expect(tap(state, "a", state.target, t + 150)).toBe(false);
  });

  it("removes found numbers from every board and moves on", () => {
    const { state } = begin();
    const t = huntCountdownMs;
    const n = state.target;
    tap(state, "c", n, t + 500);
    tick(state, t + 500 + raceWindowMs);
    expect(huntRules.view(state, "a", { now: 0 }).board).toContain(n);
    tick(state, t + 500 + raceWindowMs + huntShowMs);
    expect(state.phase).toBe("live");
    expect(state.index).toBe(1);
    expect(huntRules.view(state, "a", { now: 0 }).board).not.toContain(n);
    expect(state.target).not.toBe(n);
  });

  it("moves on with no point when nobody finds it", () => {
    const { state } = begin();
    tick(state, huntCountdownMs + huntCallMs);
    expect(state.result).toMatchObject({ by: null });
    expect(state.players.every((p) => p.score === 0)).toBe(true);
  });

  it("makes the last third of the calls maths, and ends after the last call", () => {
    const { state } = begin({ calls: 15 });
    expect(firstMaths(state.settings)).toBe(10);
    let now = huntCountdownMs;
    for (let i = 0; i < 15; i++) {
      if (i >= 10) expect(state.text).toMatch(/^\d+ [+−] \d+$/);
      else expect(state.text).toBe(String(state.target));
      expect(huntAnswer(state.text)).toBe(state.target);
      now += huntCallMs;
      tick(state, now);
      now += huntShowMs;
      tick(state, now);
    }
    expect(state.phase).toBe("over");
  });

  it("never calls a number that has gone, even with all four kinds on a small board", () => {
    const { state } = begin({ size: 36, calls: 20, add: true, sub: true, mul: true, div: true });
    let now = huntCountdownMs;
    const seen: number[] = [];
    for (let i = 0; i < 20; i++) {
      expect(seen).not.toContain(state.target);
      expect(huntAnswer(state.text)).toBe(state.target);
      expect(huntRules.view(state, "a", { now: 0 }).board).toContain(state.target);
      seen.push(state.target);
      now += huntCallMs;
      tick(state, now);
      now += huntShowMs;
      tick(state, now);
    }
    expect(state.phase).toBe("over");
  });

  it("keeps the answer and other boards off the views", () => {
    const { state } = begin();
    const view = huntRules.view(state, "a", { now: 0 });
    expect(view.board).toEqual(state.boards.a);
    expect(JSON.stringify(huntRules.view(state, null, { now: 0 }))).not.toContain("boards");
    expect(huntRules.view(state, null, { now: 0 }).board).toBeNull();
  });

  it("ends when fewer than two are left", () => {
    const { state } = begin();
    tick(state, huntCountdownMs + 10, ["a"]);
    expect(state.phase).toBe("over");
  });
});
