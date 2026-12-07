import { describe, expect, it } from "vitest";
import { ballparkQuestions } from "./ballpark-questions.ts";
import {
  ballparkBetMs,
  ballparkPoints,
  ballparkRevealMs,
  ballparkRules,
  cleanBallparkSettings,
  cleanGuess,
  defaultBallparkSettings,
  isBonus,
  rank,
  type BallparkSettings,
  type BallparkState,
} from "./ballpark.ts";
import { formatNumber } from "./ballpark-settings.ts";
import { seeded } from "./race.ts";

const seats = ["a", "b", "c", "d"].map((id) => ({ id, name: id.toUpperCase() }));
const ids = seats.map((s) => s.id);
const secret = { id: "t", text: "How many test beans?", answer: 987_654_321 };

function begin(settings: Partial<BallparkSettings> = {}) {
  const state = ballparkRules.start({ ...defaultBallparkSettings, ...settings }, seats, { now: 0, present: ids, rand: seeded(5) });
  state.questions[0] = secret;
  return state;
}

const move = (state: BallparkState, by: string | null, m: unknown, now = 1000, byHost = false) =>
  ballparkRules.move(state, by, m, { now, present: ids, rand: seeded(9), byHost });
const tick = (state: BallparkState, now: number, present = ids) => ballparkRules.tick(state, { now, present, rand: seeded(3) });
const score = (state: BallparkState, id: string) => state.players.find((p) => p.id === id)!.score;

describe("ballpark", () => {
  it("cleans settings from a browser", () => {
    expect(cleanBallparkSettings({ questions: 9, guessTime: "x", bets: "nope" })).toEqual(defaultBallparkSettings);
    expect(cleanBallparkSettings({ questions: 15, guessTime: 45, bets: "off" })).toEqual({ questions: 15, guessTime: 45, bets: "off" });
    expect(cleanBallparkSettings(null)).toEqual(defaultBallparkSettings);
  });

  it("has plenty of distinct questions with whole-number answers", () => {
    expect(ballparkQuestions.length).toBeGreaterThanOrEqual(80);
    expect(new Set(ballparkQuestions.map((q) => q.id)).size).toBe(ballparkQuestions.length);
    expect(new Set(ballparkQuestions.map((q) => q.text)).size).toBe(ballparkQuestions.length);
    for (const q of ballparkQuestions) {
      expect(Number.isSafeInteger(q.answer) && q.answer >= 0).toBe(true);
      expect(q.text).not.toMatch(/!|'|"/);
    }
  });

  it("deals the number of questions asked for, none twice", () => {
    const state = ballparkRules.start({ ...defaultBallparkSettings, questions: 15 }, seats, { now: 0, present: ids, rand: seeded(1) });
    expect(state.questions).toHaveLength(15);
    expect(new Set(state.questions.map((q) => q.id)).size).toBe(15);
    expect(state.phase).toBe("guess");
    expect(state.endsAt).toBe(defaultBallparkSettings.guessTime * 1000);
  });

  it("takes whole numbers only, up to twelve digits", () => {
    expect(cleanGuess(27)).toBe(27);
    expect(cleanGuess("1200")).toBe(1200);
    expect(cleanGuess(0)).toBe(0);
    for (const bad of [-1, 2.5, "12a", "", 1e13, Number.NaN, null, {}]) expect(cleanGuess(bad)).toBeNull();
    const state = begin();
    expect(move(state, "a", { t: "guess", n: -4 })).toBe("A whole number, please");
    expect(move(state, "a", { t: "guess", n: 12 })).toBe(true);
    expect(move(state, "a", { t: "guess", n: 13 })).toBe(false);
    expect(state.guesses.a).toBe(12);
  });

  it("ranks by closeness, ties sharing a place, with a bonus for spot on", () => {
    const rows = rank({ a: 100, b: 90, c: 110, d: 150, e: 101 }, 100);
    const by = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect(by.a).toMatchObject({ place: 1, off: 0, points: ballparkPoints.places[0] + ballparkPoints.exact });
    expect(by.e).toMatchObject({ place: 2, points: ballparkPoints.places[1] });
    expect(by.b).toMatchObject({ place: 3, points: ballparkPoints.places[2] });
    expect(by.c).toMatchObject({ place: 3, points: ballparkPoints.places[2] });
    expect(by.d).toMatchObject({ place: 5, points: 0 });
    expect(rows.map((r) => r.id)[0]).toBe("a");
  });

  it("never shows the answer or others’ guesses before the reveal", () => {
    const state = begin();
    move(state, "a", { t: "guess", n: 5 });
    for (const viewer of [...ids, null]) {
      const json = JSON.stringify(ballparkRules.view(state, viewer, { now: 1000 }));
      expect(json).not.toContain(String(secret.answer));
      expect(json).not.toContain(`"answer"`);
    }
    const b = ballparkRules.view(state, "b", { now: 1000 });
    expect(b.guesses).toBeNull();
    expect(b.myGuess).toBeNull();
    expect(b.done).toEqual(["a"]);
    expect(ballparkRules.view(state, "a", { now: 1000 }).myGuess).toBe(5);
    expect(ballparkRules.view(state, null, { now: 1000 }).question?.text).toBe(secret.text);
  });

  it("reveals once everyone has guessed, and scores", () => {
    const state = begin({ bets: "off" });
    move(state, "a", { t: "guess", n: secret.answer });
    move(state, "b", { t: "guess", n: secret.answer + 10 });
    move(state, "c", { t: "guess", n: secret.answer - 10 });
    expect(tick(state, 2000)).toBe(false);
    move(state, "d", { t: "guess", n: 1 });
    expect(tick(state, 2000)).toBe(true);
    expect(state.phase).toBe("reveal");
    expect(score(state, "a")).toBe(5);
    expect(score(state, "b")).toBe(2);
    expect(score(state, "c")).toBe(2);
    expect(score(state, "d")).toBe(0);
    expect(state.players.find((p) => p.id === "a")).toMatchObject({ firsts: 1, exact: 1 });
    const v = ballparkRules.view(state, "d", { now: 2000 });
    expect(v.result?.answer).toBe(secret.answer);
    expect(v.guesses).toHaveLength(4);
  });

  it("reveals when time is up, with only the guesses made", () => {
    const state = begin({ bets: "off" });
    move(state, "a", { t: "guess", n: 3 });
    expect(tick(state, state.endsAt - 1)).toBe(false);
    expect(tick(state, state.endsAt)).toBe(true);
    expect(state.phase).toBe("reveal");
    expect(state.result?.rows.map((r) => r.id)).toEqual(["a"]);
    expect(move(state, "b", { t: "guess", n: 3 })).toBe("Guessing is over");
  });

  it("moves on when the host says, or by itself, then ends", () => {
    const state = begin({ questions: 8, bets: "off" });
    expect(move(state, "a", { t: "next" }, 1000)).toBe("Only the host moves on");
    expect(move(state, null, { t: "next" }, 1000, true)).toBe(true);
    expect(state.phase).toBe("reveal");
    expect(move(state, null, { t: "next" }, 2000, true)).toBe(true);
    expect(state.phase).toBe("guess");
    expect(state.index).toBe(1);
    let now = 2000;
    for (let i = 1; i < 8; i++) {
      now = state.endsAt;
      tick(state, now);
      expect(state.phase).toBe("reveal");
      expect(tick(state, now + ballparkRevealMs - 1)).toBe(false);
      tick(state, now + ballparkRevealMs);
    }
    expect(state.phase).toBe("over");
    expect(ballparkRules.view(state, "a", { now }).question).toBeNull();
  });

  it("makes the last questions bonus rounds", () => {
    const late = cleanBallparkSettings({ questions: 10, bets: "late" });
    expect([6, 7, 8, 9].map((i) => isBonus(late, i, 10))).toEqual([false, true, true, true]);
    expect(isBonus({ ...late, bets: "all" }, 0, 10)).toBe(true);
    expect(isBonus({ ...late, bets: "off" }, 9, 10)).toBe(false);
  });

  it("lets players bet on whose guess is closest, shown guesses but no answer", () => {
    const state = begin({ bets: "all" });
    const n = secret.answer;
    move(state, "a", { t: "guess", n: n + 1 });
    move(state, "b", { t: "guess", n: n + 50 });
    move(state, "c", { t: "guess", n: n - 100 });
    move(state, "d", { t: "guess", n: 2 });
    tick(state, 2000);
    expect(state.phase).toBe("bet");
    expect(state.endsAt).toBe(2000 + ballparkBetMs);
    const v = ballparkRules.view(state, "b", { now: 2000 });
    expect(v.guesses).toHaveLength(4);
    expect(v.canBet).toBe(true);
    expect(v.result).toBeNull();
    expect(JSON.stringify(v)).not.toContain(`"answer"`);
    expect(ballparkRules.view(state, null, { now: 2000 }).canBet).toBe(false);

    expect(move(state, "a", { t: "bet", on: "a" })).toBe("Bet on someone else");
    expect(move(state, "a", { t: "bet", on: "zz" })).toBe("Pick someone who guessed");
    expect(move(state, "a", { t: "bet", on: "b" })).toBe(true);
    expect(move(state, "a", { t: "bet", on: "c" })).toBe(false);
    move(state, "b", { t: "bet", on: "a" });
    move(state, "c", { t: "bet", on: "a" });
    expect(tick(state, 3000)).toBe(false);
    move(state, "d", { t: "bet", on: "c" });
    expect(tick(state, 3000)).toBe(true);
    expect(state.phase).toBe("reveal");
    expect(score(state, "a")).toBe(3);
    expect(score(state, "b")).toBe(2 + ballparkPoints.bet);
    expect(score(state, "c")).toBe(1 + ballparkPoints.bet);
    expect(score(state, "d")).toBe(0);
    expect(state.result?.bets.find((b) => b.by === "d")?.points).toBe(0);
  });

  it("ends betting when time is up", () => {
    const state = begin({ bets: "all" });
    for (const [i, id] of ids.entries()) move(state, id, { t: "guess", n: i });
    tick(state, 2000);
    expect(tick(state, 2000 + ballparkBetMs - 1)).toBe(false);
    expect(tick(state, 2000 + ballparkBetMs)).toBe(true);
    expect(state.phase).toBe("reveal");
  });

  it("skips betting with fewer than three guesses", () => {
    const state = begin({ bets: "all" });
    move(state, "a", { t: "guess", n: 1 });
    move(state, "b", { t: "guess", n: 2 });
    tick(state, state.endsAt);
    expect(state.phase).toBe("reveal");
    expect(ballparkRules.view(state, "a", { now: 0 }).question?.bonus).toBe(false);
  });

  it("doesn’t wait for someone who left", () => {
    const state = begin({ bets: "off" });
    for (const id of ["a", "b", "c"]) move(state, id, { t: "guess", n: 1 });
    expect(tick(state, 2000, ["a", "b", "c"])).toBe(true);
    expect(state.phase).toBe("reveal");
    expect(state.players.find((p) => p.id === "d")?.left).toBe(true);
  });

  it("ends when fewer than two are left", () => {
    const state = begin();
    expect(tick(state, 1000, ["a"])).toBe(true);
    expect(state.phase).toBe("over");
  });

  it("formats numbers with separators, but not years", () => {
    expect(formatNumber(1234567)).toBe("1,234,567");
    expect(formatNumber(999)).toBe("999");
    expect(formatNumber(1992, true)).toBe("1992");
  });
});
