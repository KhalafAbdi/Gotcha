import { describe, expect, it } from "vitest";
import { cleanJoltSettings, defaultJoltSettings, joltCountdownMs, joltNowMs, joltResultMs, joltRules, type JoltSettings, type JoltState } from "./jolt.ts";
import { seeded } from "./race.ts";

const seats = ["a", "b", "c"].map((id) => ({ id, name: id.toUpperCase() }));
const ids = seats.map((s) => s.id);

function begin(settings: Partial<JoltSettings> = {}) {
  const state = joltRules.start({ ...defaultJoltSettings, ...settings }, seats, { now: 0, present: ids, rand: seeded(5) });
  joltRules.tick(state, { now: joltCountdownMs, present: ids, rand: seeded(5) });
  return state;
}

const tick = (state: JoltState, now: number, present = ids) => joltRules.tick(state, { now, present, rand: seeded(11) });
const tap = (state: JoltState, by: string, now: number, ms: number | null) =>
  joltRules.move(state, by, { t: "tap", round: String(state.round), ms }, { now, present: ids, rand: Math.random, byHost: false });

/** Ticks every 250 ms until “Now”. */
function toNow(state: JoltState): number {
  let now = state.cueAt - 2000;
  while (state.phase === "wait") tick(state, (now += 250));
  return now;
}

describe("jolt", () => {
  it("cleans settings from a browser", () => {
    expect(cleanJoltSettings({ rounds: 3, fakes: 1 })).toEqual(defaultJoltSettings);
    expect(cleanJoltSettings({ rounds: 10, fakes: false })).toEqual({ rounds: 10, fakes: false });
  });

  it("waits 2–6 s, then shows Now, and keeps the moment off the views", () => {
    const state = begin();
    expect(state.phase).toBe("wait");
    expect(state.cueAt - joltCountdownMs).toBeGreaterThanOrEqual(2000);
    expect(state.cueAt - joltCountdownMs).toBeLessThan(6000);
    expect(JSON.stringify(joltRules.view(state, "a", { now: 0 }))).not.toContain(String(state.cueAt));
    toNow(state);
    expect(state.phase).toBe("now");
  });

  it("ranks by each phone’s own time and scores by place", () => {
    const state = begin();
    const now = toNow(state);
    tap(state, "a", now + 400, 320);
    tap(state, "b", now + 450, 240);
    expect(state.phase).toBe("now");
    tap(state, "c", now + 500, 280);
    tick(state, now + 500);
    expect(state.phase).toBe("result");
    expect(state.times.map((t) => [t.id, t.points])).toEqual([["b", 5], ["c", 3], ["a", 2]]);
    expect(state.players.find((p) => p.id === "b")?.best).toBe(240);
  });

  it("puts out a tap on Wait, or one the phone made before it showed Now", () => {
    const state = begin();
    expect(tap(state, "a", joltCountdownMs + 100, 300)).toBe(true);
    const now = toNow(state);
    expect(tap(state, "b", now + 50, null)).toBe(true);
    expect(state.early).toEqual(["a", "b"]);
    expect(tap(state, "a", now + 300, 250)).toBe(false);
    tap(state, "c", now + 300, 250);
    tick(state, now + 300);
    expect(state.times.map((t) => [t.id, t.points, t.early])).toEqual([["c", 5, false], ["a", 0, true], ["b", 0, true]]);
  });

  it("closes Now after two seconds for slow tappers", () => {
    const state = begin();
    const now = toNow(state);
    tap(state, "a", now + 300, 280);
    tick(state, now + joltNowMs - 250);
    expect(state.phase).toBe("now");
    tick(state, state.phaseEndsAt);
    expect(state.phase).toBe("result");
    expect(state.times.filter((t) => t.points > 0).map((t) => t.id)).toEqual(["a"]);
  });

  it("flashes fakes from the second round when fakes are on, and never with them off", () => {
    let fakes = 0;
    for (const on of [true, false]) {
      const state = begin({ fakes: on, rounds: 10 });
      for (let r = 0; r < 10; r++) {
        let now = state.cueAt - 7000;
        while (state.phase === "wait") {
          tick(state, (now += 250));
          if (joltRules.view(state, "a", { now }).fake) {
            expect(on).toBe(true);
            expect(r).toBeGreaterThan(0);
            fakes++;
          }
        }
        tick(state, state.phaseEndsAt);
        tick(state, state.phaseEndsAt);
      }
      expect(state.phase).toBe("over");
    }
    expect(fakes).toBeGreaterThan(0);
  });

  it("ends after the last round", () => {
    const state = begin({ rounds: 5 });
    for (let r = 0; r < 5; r++) {
      const now = toNow(state);
      tick(state, now + joltNowMs);
      tick(state, now + joltNowMs + joltResultMs);
    }
    expect(state.phase).toBe("over");
  });
});
