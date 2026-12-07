import { describe, expect, it } from "vitest";
import { seeded } from "./race.ts";
import { cleanAnswer, cleanWhoSettings, defaultWhoSettings, orderReveals, whoAnswerMsEach, whoPoints, whoQuickMs, whoRevealMs, whoRules, type WhoSettings, type WhoState } from "./who.ts";
import { whoQuestions } from "./who-questions.ts";

const seats = ["a", "b", "c", "d"].map((id) => ({ id, name: id.toUpperCase() }));
const ids = seats.map((s) => s.id);

function begin(settings: Partial<WhoSettings> = {}) {
  return whoRules.start({ ...defaultWhoSettings, ...settings }, seats, { now: 0, present: ids, rand: seeded(5) });
}

const move = (state: WhoState, by: string | null, m: unknown, now = 1000, byHost = false) =>
  whoRules.move(state, by, m, { now, present: ids, rand: seeded(9), byHost });
const tick = (state: WhoState, now: number, present = ids) => whoRules.tick(state, { now, present, rand: seeded(3) });

/** Everyone answers every question, which starts the guessing. */
function answerAll(state: WhoState, now = 1000) {
  for (const id of ids) {
    state.slots[id].forEach((s, slot) => move(state, id, { t: "answer", slot, text: s.q.number ? "3" : `${id} answer ${slot}` }, now));
  }
  tick(state, now);
}

describe("who", () => {
  it("cleans settings from a browser", () => {
    expect(cleanWhoSettings({ perPlayer: 9, guessTime: "x", pack: "nope" })).toEqual(defaultWhoSettings);
    expect(cleanWhoSettings({ perPlayer: 2, guessTime: 30, pack: "work", custom: "  Best concert?\nbest  concert?\n\nFirst job?" })).toEqual({
      perPlayer: 2,
      guessTime: 30,
      pack: "work",
      custom: ["Best concert?", "First job?"],
    });
  });

  it("deals everyone their own questions, the host’s first", () => {
    const state = begin({ custom: ["Best concert?"] });
    const all = ids.flatMap((id) => state.slots[id].map((s) => s.q.id));
    expect(all).toHaveLength(ids.length * 3);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toContain("c0");
    expect(state.endsAt).toBe(3 * whoAnswerMsEach);
  });

  it("leaves personal questions out of the work pack", () => {
    const state = begin({ pack: "work", perPlayer: 4 });
    for (const id of ids) for (const s of state.slots[id]) expect(s.q.personal).toBeFalsy();
    expect(whoQuestions.some((q) => q.personal)).toBe(true);
  });

  it("only takes whole numbers for number questions", () => {
    expect(cleanAnswer("  Lagos,   Nigeria ", false)).toBe("Lagos, Nigeria");
    expect(cleanAnswer("", false)).toEqual({ problem: "Type an answer" });
    expect(cleanAnswer("three", true)).toEqual({ problem: "A whole number, please" });
    expect(cleanAnswer("12", true)).toBe("12");
  });

  it("lets each player swap one question", () => {
    const state = begin();
    const before = state.slots.a[0].q.id;
    expect(move(state, "a", { t: "swap", slot: 0 })).toBe(true);
    expect(state.slots.a[0].q.id).not.toBe(before);
    expect(move(state, "a", { t: "swap", slot: 1 })).toBe("You’ve used your swap");
    expect(move(state, "a", { t: "answer", slot: 7, text: "x" })).toBe("That question isn’t yours");
  });

  it("starts guessing when everyone has answered, and never shows who wrote it", () => {
    const state = begin();
    answerAll(state);
    expect(state.phase).toBe("guess");
    expect(state.reveals).toHaveLength(12);
    const author = state.reveals[0].author;
    const other = ids.find((id) => id !== author)!;
    const json = JSON.stringify(whoRules.view(state, other, { now: 1000 }));
    expect(json).not.toContain(`"author"`);
    expect(whoRules.view(state, author, { now: 1000 }).yours).toBe(true);
    expect(whoRules.view(state, other, { now: 1000 }).yours).toBe(false);
    expect(whoRules.view(state, other, { now: 1000 }).mine).toBeNull();
  });

  it("starts guessing when the time is up, with only what was answered", () => {
    const state = begin();
    move(state, "a", { t: "answer", slot: 0, text: state.slots.a[0].q.number ? "4" : "Oslo" });
    expect(tick(state, 3 * whoAnswerMsEach - 1)).toBe(false);
    expect(tick(state, 3 * whoAnswerMsEach)).toBe(true);
    expect(state.phase).toBe("guess");
    expect(state.reveals).toHaveLength(1);
  });

  it("ends at once if nobody answered", () => {
    const state = begin();
    expect(move(state, "a", { t: "next" }, 1000, true)).toBe(true);
    expect(state.phase).toBe("over");
  });

  it("scores right guesses, quick ones and the author for each one fooled", () => {
    const state = begin();
    answerAll(state, 1000);
    const author = state.reveals[0].author;
    const [g1, g2, g3] = ids.filter((id) => id !== author);
    expect(move(state, author, { t: "guess", pick: g1 }, 1500)).toBe("This one’s yours");
    expect(move(state, g1, { t: "guess", pick: g1 }, 1500)).toBe("Pick someone else");
    expect(move(state, g1, { t: "guess", pick: author }, 1000 + whoQuickMs)).toBe(true);
    expect(move(state, g1, { t: "guess", pick: g2 }, 2000)).toBe(false);
    expect(move(state, g2, { t: "guess", pick: author }, 1000 + whoQuickMs + 1)).toBe(true);
    expect(move(state, g3, { t: "guess", pick: g1 }, 8000)).toBe(true);
    expect(tick(state, 8000)).toBe(true);
    expect(state.phase).toBe("reveal");
    const score = (id: string) => state.players.find((p) => p.id === id)!.score;
    expect(score(g1)).toBe(whoPoints.right + whoPoints.quick);
    expect(score(g2)).toBe(whoPoints.right);
    expect(score(g3)).toBe(0);
    expect(score(author)).toBe(whoPoints.fooled);
    expect(whoRules.view(state, g3, { now: 8000 }).result?.author).toBe(author);
  });

  it("moves on when the host says, or by itself", () => {
    const state = begin();
    answerAll(state, 1000);
    expect(tick(state, 1000 + 20_000)).toBe(true);
    expect(state.phase).toBe("reveal");
    expect(move(state, "a", { t: "next" }, 21_000)).toBe("Only the host moves on");
    expect(move(state, "a", { t: "next" }, 21_000, true)).toBe(true);
    expect(state.phase).toBe("guess");
    expect(state.index).toBe(1);
    tick(state, 21_000 + 20_000);
    expect(tick(state, 41_000 + whoRevealMs)).toBe(true);
    expect(state.index).toBe(2);
  });

  it("doesn’t wait for someone who left", () => {
    const state = begin();
    answerAll(state, 1000);
    const author = state.reveals[0].author;
    const rest = ids.filter((id) => id !== author);
    for (const id of rest.slice(0, 2)) move(state, id, { t: "guess", pick: author }, 2000);
    expect(tick(state, 2000, ids.filter((id) => id !== rest[2]))).toBe(true);
    expect(state.phase).toBe("reveal");
  });

  it("ends when fewer than two are left", () => {
    const state = begin();
    expect(tick(state, 1000, ["a"])).toBe(true);
    expect(state.phase).toBe("over");
  });

  it("avoids the same author twice running", () => {
    const list = ["a", "a", "a", "b", "b", "b", "c", "c", "c"].map((author, i) => ({ author, text: `${i}`, number: false, answer: "x" }));
    for (let seed = 1; seed < 30; seed++) {
      const out = orderReveals(list, seeded(seed));
      expect(out).toHaveLength(9);
      for (let i = 1; i < out.length; i++) expect(out[i].author).not.toBe(out[i - 1].author);
    }
  });
});
