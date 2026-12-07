import { describe, expect, it } from "vitest";
import {
  answerOf,
  clashBlock,
  clashColors,
  clashFreezeMs,
  clashRoundMs,
  clashRuleMs,
  clashRules,
  clashShowMs,
  cleanClashSettings,
  defaultClashSettings,
  ruleFor,
  type ClashColor,
  type ClashSettings,
  type ClashState,
} from "./clash.ts";
import { raceWindowMs, seeded } from "./race.ts";

const seats = ["a", "b", "c"].map((id) => ({ id, name: id.toUpperCase() }));
const ids = seats.map((s) => s.id);

function begin(settings: Partial<ClashSettings> = {}) {
  const rand = seeded(7);
  const state = clashRules.start({ ...defaultClashSettings, ...settings }, seats, { now: 0, present: ids, rand });
  clashRules.tick(state, { now: clashRuleMs, present: ids, rand });
  return state;
}

const answer = (state: ClashState) => answerOf(ruleFor(state.settings, state.index), state.prompt);
const wrong = (state: ClashState) => clashColors.find((c) => c !== answer(state)) as ClashColor;

const tap = (state: ClashState, by: string | null, c: unknown, now: number, ms: number | null = 500, round = String(state.index)) =>
  clashRules.move(state, by, { t: "tap", round, c, ms }, { now, present: ids, rand: Math.random, byHost: false });

const tick = (state: ClashState, now: number, present = ids) => clashRules.tick(state, { now, present, rand: seeded(3) });

/** Plays every round out with nobody tapping; returns the time it ends at. */
function runOut(state: ClashState, now: number, onRound?: (s: ClashState) => void): number {
  while (state.phase !== "over") {
    if (state.phase === "live") {
      onRound?.(state);
      now += clashRoundMs;
    } else now += state.phase === "rule" ? clashRuleMs : clashShowMs;
    tick(state, now);
  }
  return now;
}

describe("clash", () => {
  it("cleans settings from a browser", () => {
    expect(cleanClashSettings({ rounds: 99, flips: "yes" })).toEqual(defaultClashSettings);
    expect(cleanClashSettings(null)).toEqual(defaultClashSettings);
    expect(cleanClashSettings({ rounds: 30, flips: false })).toEqual({ rounds: 30, flips: false });
  });

  it("shows the rule with a countdown, then a word in another colour", () => {
    const rand = seeded(1);
    const state = clashRules.start(defaultClashSettings, seats, { now: 0, present: ids, rand });
    expect(state.phase).toBe("rule");
    const v = clashRules.view(state, "a", { now: 0 });
    expect(v).toMatchObject({ phase: "rule", rule: "ink", flipped: false, prompt: null, phaseEndsAt: clashRuleMs });
    expect(tick(state, clashRuleMs - 1)).toBe(false);
    expect(tick(state, clashRuleMs)).toBe(true);
    expect(state.phase).toBe("live");
    expect(state.prompt.word).not.toBe(state.prompt.ink);
    expect(state.prompt.shape).toBeNull();
  });

  it("never asks for the same answer twice in a row, and never writes a word in its own colour", () => {
    const state = begin({ rounds: 30 });
    let last: ClashColor | null = null;
    runOut(state, clashRuleMs, (s) => {
      expect(s.prompt.word).not.toBe(s.prompt.ink);
      if (s.index % clashBlock !== 0) expect(answer(s)).not.toBe(last);
      last = answer(s);
    });
  });

  it("gives the point to the fastest phone time, not the first to arrive", () => {
    const state = begin();
    const t = clashRuleMs;
    expect(tap(state, "a", answer(state), t + 900, 800)).toBe(true);
    expect(tap(state, "b", answer(state), t + 1000, 620)).toBe(true);
    expect(tick(state, t + 900 + raceWindowMs - 1)).toBe(false);
    expect(tick(state, t + 900 + raceWindowMs)).toBe(true);
    expect(state.phase).toBe("shown");
    expect(state.result).toMatchObject({ by: "b", ms: 620, answer: answer(state) });
    expect(state.players.find((p) => p.id === "b")).toMatchObject({ score: 1, best: 620 });
    expect(state.players.find((p) => p.id === "a")?.score).toBe(0);
  });

  it("never takes a time faster than 100 ms or longer than the server waited", () => {
    const state = begin();
    const t = clashRuleMs;
    tap(state, "a", answer(state), t + 300, 5);
    tap(state, "b", answer(state), t + 400, 99999);
    tap(state, "c", answer(state), t + 450, null);
    expect(state.race.claims.map((c) => c.ms)).toEqual([100, 400, 450]);
  });

  it("locks a wrong tap for a second", () => {
    const state = begin();
    const t = clashRuleMs;
    expect(tap(state, "a", wrong(state), t + 100)).toBe(true);
    expect(clashRules.view(state, "a", { now: t }).frozenUntil).toBe(t + 100 + clashFreezeMs);
    expect(tap(state, "a", answer(state), t + 100 + clashFreezeMs - 1)).toBe(false);
    expect(tap(state, "a", answer(state), t + 100 + clashFreezeMs)).toBe(true);
  });

  it("ignores stale rounds, the host’s screen, strangers, second taps and taps between rounds", () => {
    const state = begin();
    const t = clashRuleMs;
    expect(tap(state, "a", answer(state), t + 100, 500, "9")).toBe(false);
    expect(tap(state, null, answer(state), t + 100)).toBe(false);
    expect(tap(state, "zed", answer(state), t + 100)).toBe(false);
    expect(tap(state, "a", "red", t + 100)).toBe("That move isn’t right");
    expect(tap(state, "a", answer(state), t + 100)).toBe(true);
    expect(tap(state, "a", answer(state), t + 150)).toBe(false);
    tick(state, t + 100 + raceWindowMs);
    expect(state.phase).toBe("shown");
    expect(tap(state, "b", answer(state), t + 500)).toBe(false);
  });

  it("moves on with no point when nobody gets it", () => {
    const state = begin();
    tick(state, clashRuleMs + clashRoundMs);
    expect(state.phase).toBe("shown");
    expect(state.result).toMatchObject({ by: null, ms: null });
    tick(state, clashRuleMs + clashRoundMs + clashShowMs);
    expect(state.phase).toBe("live");
    expect(state.index).toBe(1);
    expect(state.players.every((p) => p.score === 0)).toBe(true);
  });

  it("flips the rule every five rounds, announcing each new rule", () => {
    const s: ClashSettings = { rounds: 20, flips: true };
    expect([0, 4, 5, 9, 10, 14, 15, 19].map((i) => ruleFor(s, i))).toEqual(["ink", "ink", "word", "word", "shape", "shape", "ink", "ink"]);
    expect(ruleFor({ rounds: 20, flips: false }, 12)).toBe("ink");

    const state = begin(s);
    const seen: string[] = [];
    let now = clashRuleMs;
    let announced = 0;
    while (state.phase !== "over") {
      if (state.phase === "rule") {
        announced++;
        const v = clashRules.view(state, "a", { now });
        expect(v).toMatchObject({ flipped: true, prompt: null, rule: ruleFor(s, state.index) });
        now += clashRuleMs;
      } else if (state.phase === "live") {
        const rule = ruleFor(s, state.index);
        seen.push(rule);
        expect(state.prompt.shape === null).toBe(rule !== "shape");
        // A right tap under this round’s rule scores.
        const right = answer(state);
        expect(right).toBe(rule === "word" ? state.prompt.word : state.prompt.ink);
        tap(state, "a", right, now + 50);
        now += raceWindowMs + 50;
      } else now += clashShowMs;
      tick(state, now);
    }
    expect(announced).toBe(3);
    expect(seen).toHaveLength(20);
    expect(state.players.find((p) => p.id === "a")?.score).toBe(20);
  });

  it("scores the word, not the ink, in a word round", () => {
    const state = begin({ rounds: 15, flips: true });
    let now = clashRuleMs;
    while (ruleFor(state.settings, state.index) !== "word" || state.phase !== "live") {
      now += 100;
      if (state.phase === "live") now += clashRoundMs;
      else now += Math.max(clashRuleMs, clashShowMs);
      tick(state, now);
    }
    expect(tap(state, "a", state.prompt.ink, now)).toBe(true);
    expect(state.frozen.a).toBe(now + clashFreezeMs);
    expect(tap(state, "b", state.prompt.word, now)).toBe(true);
    expect(state.race.claims.map((c) => c.id)).toEqual(["b"]);
  });

  it("ends after the last round, without flips the rule never changes", () => {
    const state = begin({ rounds: 15, flips: false });
    let rules = 0;
    let now = clashRuleMs;
    while (state.phase !== "over") {
      if (state.phase === "rule") rules++;
      now += state.phase === "live" ? clashRoundMs : clashShowMs;
      tick(state, now);
    }
    expect(rules).toBe(0);
    expect(state.index).toBe(15);
    expect(clashRules.view(state, "a", { now }).round).toBe(15);
  });

  it("keeps the answer and others’ taps off the views", () => {
    const state = begin();
    tap(state, "b", answer(state), clashRuleMs + 200);
    const mine = clashRules.view(state, "a", { now: 0 });
    const json = JSON.stringify(mine);
    expect(json).not.toContain("claims");
    expect(json).not.toContain("answer");
    expect(mine.claimed).toBe(false);
    expect(mine.result).toBeNull();
    expect(clashRules.view(state, "b", { now: 0 }).claimed).toBe(true);
    const screen = clashRules.view(state, null, { now: 0 });
    expect(screen).toMatchObject({ seated: false, claimed: false, frozenUntil: 0 });
    // Before the round starts, nothing about the prompt goes out.
    const fresh = clashRules.start(defaultClashSettings, seats, { now: 0, present: ids, rand: seeded(2) });
    expect(clashRules.view(fresh, "a", { now: 0 }).prompt).toBeNull();
  });

  it("marks leavers, and ends when fewer than two are left", () => {
    const state = begin();
    expect(tick(state, clashRuleMs + 10, ["a", "b"])).toBe(true);
    expect(state.players.find((p) => p.id === "c")?.left).toBe(true);
    expect(state.phase).toBe("live");
    tick(state, clashRuleMs + 20, ["a"]);
    expect(state.phase).toBe("over");
    expect(tick(state, clashRuleMs + 30, ["a"])).toBe(false);
  });
});
