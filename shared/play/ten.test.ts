import { describe, expect, it } from "vitest";
import { seeded } from "./race.ts";
import {
  cleanTenSettings,
  defaultTenSettings,
  planTwists,
  realMs,
  stopTime,
  tenOverMs,
  tenReadyMs,
  tenResultMs,
  tenRules,
  tenSlackMs,
  tenTwists,
  type TenSettings,
  type TenState,
} from "./ten.ts";

const seats = ["a", "b", "c"].map((id) => ({ id, name: id.toUpperCase() }));
const ids = seats.map((s) => s.id);

function begin(settings: Partial<TenSettings> = {}) {
  return tenRules.start({ ...defaultTenSettings, ...settings }, seats, { now: 0, present: ids, rand: seeded(5) });
}
const tick = (state: TenState, now: number, present = ids) => tenRules.tick(state, { now, present, rand: seeded(11) });
const stop = (state: TenState, by: string | null, now: number, ms: unknown) =>
  tenRules.move(state, by, { t: "stop", round: String(state.round), ms }, { now, present: ids, rand: Math.random, byHost: false });

/** Starts the clock; returns the server time it started. */
function toRun(state: TenState): number {
  tick(state, state.phaseEndsAt);
  expect(state.phase).toBe("run");
  return state.startedAt;
}

describe("ten", () => {
  it("cleans settings from a browser", () => {
    expect(cleanTenSettings({ rounds: 3, hideMs: 4000 })).toEqual(defaultTenSettings);
    expect(cleanTenSettings(null)).toEqual(defaultTenSettings);
    expect(cleanTenSettings({ rounds: 10, hideMs: 5000 })).toEqual({ rounds: 10, hideMs: 5000 });
    expect(tenRules.settingsProblem(defaultTenSettings, 2)).toBeNull();
  });

  it("starts and ends on a plain ten, with twists in between that stay dark long enough", () => {
    for (const rounds of [5, 8, 10]) {
      for (const hideMs of [2000, 3000, 5000]) {
        const plan = planTwists({ rounds, hideMs }, seeded(rounds * hideMs));
        expect(plan).toHaveLength(rounds);
        expect(plan[0]).toBe("ten");
        expect(plan[rounds - 1]).toBe("ten");
        for (const k of plan) expect(realMs(tenTwists[k])).toBeGreaterThanOrEqual(hideMs + 2000);
        for (let i = 1; i < plan.length; i++) expect(plan[i]).not.toBe(plan[i - 1]);
      }
    }
    expect(new Set(planTwists({ rounds: 10, hideMs: 2000 }, seeded(3))).size).toBe(9);
  });

  it("shows the target first, then runs the clock until the target plus three seconds", () => {
    const state = begin();
    expect(state.phase).toBe("ready");
    tick(state, tenReadyMs - 250);
    expect(state.phase).toBe("ready");
    const at = toRun(state);
    expect(at).toBe(tenReadyMs);
    expect(state.phaseEndsAt).toBe(at + 10000 + tenOverMs);
    tick(state, state.phaseEndsAt - 250);
    expect(state.phase).toBe("run");
    tick(state, state.phaseEndsAt);
    expect(state.phase).toBe("result");
    expect(state.results.every((r) => r.clock === null && r.points === 0)).toBe(true);
  });

  it("keeps a phone’s time within what the server waited", () => {
    expect(stopTime(1000, 9000, 11000)).toBe(9000);
    expect(stopTime(1000, 12000, 11000)).toBe(10000);
    expect(stopTime(1000, 2000, 11000)).toBe(10000 - tenSlackMs);
    expect(stopTime(1000, "x", 11000)).toBe(10000);
    expect(stopTime(1000, Number.NaN, 11000)).toBe(10000);
  });

  it("ranks by distance from the target, scores 5, 3, 2 and 1, and gives a bonus for spot on", () => {
    const state = begin();
    const at = toRun(state);
    expect(stop(state, "a", at + 11000, 10950)).toBe(true);
    expect(stop(state, "b", at + 10100, 10040)).toBe(true);
    expect(stop(state, "a", at + 11500, 10000)).toBe(false);
    expect(state.phase).toBe("run");
    stop(state, "c", at + 9000, 8800);
    tick(state, at + 11500);
    expect(state.phase).toBe("result");
    expect(state.results.map((r) => [r.id, r.clock, r.off, r.points, r.spotOn])).toEqual([
      ["b", 10040, 40, 5 + 2, true],
      ["a", 10950, 950, 3, false],
      ["c", 8800, -1200, 2, false],
    ]);
    expect(state.players.find((p) => p.id === "b")).toMatchObject({ score: 7, spotOn: 1, best: { off: 40, round: 1, target: 10000 } });
  });

  it("puts under before over on a tie, and shares a place for the same time", () => {
    const four = [...seats, { id: "d", name: "D" }];
    const all = four.map((s) => s.id);
    const state = tenRules.start(defaultTenSettings, four, { now: 0, present: all, rand: seeded(5) });
    tenRules.tick(state, { now: state.phaseEndsAt, present: all, rand: seeded(1) });
    const at = state.startedAt;
    const move = (by: string, ms: number) => tenRules.move(state, by, { t: "stop", round: "0", ms }, { now: at + ms + 40, present: all, rand: Math.random, byHost: false });
    move("a", 10500);
    move("b", 9500);
    move("c", 10500);
    move("d", 10800);
    tenRules.tick(state, { now: at + 11000, present: all, rand: seeded(1) });
    expect(state.results.map((r) => [r.id, r.place, r.points])).toEqual([
      ["b", 1, 5],
      ["a", 2, 3],
      ["c", 2, 3],
      ["d", 4, 1],
    ]);
  });

  it("reads a fast clock at its own speed", () => {
    const state = begin();
    state.twists[0] = "fast";
    const at = toRun(state);
    expect(state.phaseEndsAt).toBe(at + realMs(tenTwists.fast) + tenOverMs);
    stop(state, "a", at + 7000, 6700);
    stop(state, "b", at + 7000, 6000);
    stop(state, "c", at + 7000, 7000);
    tick(state, at + 7000);
    expect(state.results.map((r) => [r.id, r.clock])).toEqual([
      ["a", 10050],
      ["c", 10500],
      ["b", 9000],
    ]);
  });

  it("ignores stops outside the clock, for another round, or from the host’s screen", () => {
    const state = begin();
    expect(stop(state, "a", 100, 100)).toBe(false);
    const at = toRun(state);
    expect(stop(state, null, at + 5000, 5000)).toBe(false);
    expect(stop(state, "zz", at + 5000, 5000)).toBe(false);
    expect(tenRules.move(state, "a", { t: "stop", round: "4", ms: 5000 }, { now: at + 5000, present: ids, rand: Math.random, byHost: false })).toBe(false);
    expect(tenRules.move(state, "a", { t: "jump" }, { now: at + 5000, present: ids, rand: Math.random, byHost: false })).toBe("That move isn’t right");
    expect(tenRules.move(state, "a", "stop", { now: at + 5000, present: ids, rand: Math.random, byHost: false })).toBe("That move isn’t right");
    expect(state.stops).toEqual([]);
  });

  it("keeps everyone’s stops off the views until the result", () => {
    const state = begin();
    const at = toRun(state);
    stop(state, "a", at + 9876, 9876);
    const mine = tenRules.view(state, "a", { now: at + 9900 });
    const theirs = tenRules.view(state, "b", { now: at + 9900 });
    const screen = tenRules.view(state, null, { now: at + 9900 });
    expect(mine.stopped).toBe(true);
    expect(theirs.stopped).toBe(false);
    expect(screen.stopped).toBe(false);
    for (const v of [mine, theirs, screen]) {
      expect(v.results).toEqual([]);
      expect(JSON.stringify(v)).not.toContain("9876");
      expect(JSON.stringify(v)).not.toContain("stops");
    }
    stop(state, "b", at + 10000, 10000);
    stop(state, "c", at + 10000, 10000);
    tick(state, at + 10000);
    expect(tenRules.view(state, "b", { now: at + 10000 }).results.map((r) => r.id)).toEqual(["b", "c", "a"]);
  });

  it("doesn’t wait for a player who left, and gives them nothing", () => {
    const state = begin();
    const at = toRun(state);
    stop(state, "a", at + 10000, 10000);
    stop(state, "b", at + 10200, 10200);
    tick(state, at + 10250, ["a", "b"]);
    expect(state.phase).toBe("result");
    expect(state.players.find((p) => p.id === "c")?.left).toBe(true);
    expect(state.results.find((r) => r.id === "c")).toMatchObject({ clock: null, points: 0, place: null });
  });

  it("ends when fewer than two players are left", () => {
    const state = begin();
    toRun(state);
    tick(state, state.startedAt + 1000, ["a"]);
    expect(state.phase).toBe("over");
    expect(tick(state, state.startedAt + 2000, ["a"])).toBe(false);
  });

  it("plays every round and then ends, keeping the closest stop", () => {
    const state = begin({ rounds: 5 });
    for (let r = 0; r < 5; r++) {
      const at = toRun(state);
      const real = realMs(tenTwists[state.twists[r]]);
      stop(state, "a", at + real + 100, real + 100 - r * 10);
      stop(state, "b", at + real + 100, real - 2000);
      stop(state, "c", at + real + 100, real + 1000);
      tick(state, at + real + 100);
      expect(state.phase).toBe("result");
      tick(state, state.phaseEndsAt - 250);
      expect(state.phase).toBe("result");
      tick(state, at + real + 100 + tenResultMs);
    }
    expect(state.phase).toBe("over");
    expect(tenRules.view(state, "a", { now: 0 }).round).toBe(5);
    const a = state.players.find((p) => p.id === "a");
    expect(a?.score).toBeGreaterThanOrEqual(25);
    expect(Math.abs(a?.best?.off ?? 999)).toBeLessThanOrEqual(100);
  });
});
