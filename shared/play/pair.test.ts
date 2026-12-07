import { describe, expect, it } from "vitest";
import { cleanPairSettings, defaultPairSettings, pairCardSize, pairCountdownMs, pairLockMs, pairRoundMs, pairRules, pairShowMs, type PairSettings, type PairState } from "./pair.ts";
import { raceWindowMs, seeded } from "./race.ts";

const seats = Array.from({ length: 10 }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
const ids = seats.map((s) => s.id);

function begin(settings: Partial<PairSettings> = {}) {
  const state = pairRules.start({ ...defaultPairSettings, ...settings }, seats, { now: 0, present: ids, rand: seeded(9) });
  pairRules.tick(state, { now: pairCountdownMs, present: ids, rand: seeded(9) });
  return state;
}

const tick = (state: PairState, now: number, present = ids) => pairRules.tick(state, { now, present, rand: seeded(now) });
const tap = (state: PairState, by: string, k: number, now: number, ms = 900) =>
  pairRules.move(state, by, { t: "tap", round: String(state.round), k, ms }, { now, present: ids, rand: Math.random, byHost: false });

describe("pair", () => {
  it("cleans settings from a browser", () => {
    expect(cleanPairSettings({ target: 3 })).toEqual(defaultPairSettings);
    expect(cleanPairSettings({ target: 15 })).toEqual({ target: 15 });
  });

  it("deals every player a card that shares exactly one symbol with the middle", () => {
    const state = begin();
    for (let round = 0; round < 20; round++) {
      const middle = new Set(state.middle.map((s) => s.k));
      expect(middle.size).toBe(pairCardSize);
      for (const id of ids) {
        const card = state.cards[id].map((s) => s.k);
        expect(new Set(card).size).toBe(pairCardSize);
        const common = card.filter((k) => middle.has(k));
        expect(common).toEqual([state.shared[id]]);
      }
      tick(state, pairCountdownMs + pairRoundMs * (round + 1));
      tick(state, state.phaseEndsAt);
    }
  });

  it("gives the round to the fastest phone time", () => {
    const state = begin();
    const t = pairCountdownMs;
    tap(state, "p1", state.shared.p1, t + 1500, 1400);
    tap(state, "p2", state.shared.p2, t + 1600, 1200);
    tick(state, t + 1500 + raceWindowMs);
    expect(state.result).toMatchObject({ by: "p2", ms: 1200, k: state.shared.p2 });
    expect(state.players.find((p) => p.id === "p2")?.score).toBe(1);
  });

  it("locks a wrong tap for a second", () => {
    const state = begin();
    const t = pairCountdownMs;
    const wrong = state.cards.p1.find((s) => s.k !== state.shared.p1)!.k;
    expect(tap(state, "p1", wrong, t + 100)).toBe(true);
    expect(tap(state, "p1", state.shared.p1, t + 100 + pairLockMs - 1)).toBe(false);
    expect(tap(state, "p1", state.shared.p1, t + 100 + pairLockMs)).toBe(true);
  });

  it("shows each player only their own card, and their match only after the round", () => {
    const state = begin();
    const view = pairRules.view(state, "p1", { now: 0 });
    expect(view.card).toEqual(state.cards.p1);
    expect(view.myMatch).toBeNull();
    expect(JSON.stringify(view)).not.toContain("shared");
    expect(pairRules.view(state, null, { now: 0 }).card).toBeNull();
    tap(state, "p1", state.shared.p1, pairCountdownMs + 500);
    tick(state, pairCountdownMs + 500 + raceWindowMs);
    expect(pairRules.view(state, "p1", { now: 0 }).myMatch).toBe(state.shared.p1);
  });

  it("deals again with no point when nobody finds it", () => {
    const state = begin();
    tick(state, pairCountdownMs + pairRoundMs);
    expect(state.result).toMatchObject({ by: null });
    tick(state, state.phaseEndsAt);
    expect(state.phase).toBe("live");
    expect(state.round).toBe(1);
  });

  it("ends when someone reaches the target", () => {
    const state = begin({ target: 5 });
    let now = pairCountdownMs;
    for (let i = 0; i < 5; i++) {
      tap(state, "p3", state.shared.p3, now + 200);
      tick(state, (now += 200 + raceWindowMs));
      tick(state, (now += pairShowMs));
    }
    expect(state.phase).toBe("over");
    expect(state.players.find((p) => p.id === "p3")?.score).toBe(5);
  });
});
