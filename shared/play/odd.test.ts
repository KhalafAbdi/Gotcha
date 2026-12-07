import { describe, expect, it } from "vitest";
import { cleanOddAnswer, cleanOddSettings, defaultOddSettings, oddRules, settleVotes, type OddSettings, type OddState } from "./odd.ts";
import { oddPairs } from "./odd-questions.ts";
import { oddPoints, oddRevealMs, oddVoteMs } from "./odd-settings.ts";
import { seeded } from "./race.ts";

const seats = ["a", "b", "c", "d", "e"].map((id) => ({ id, name: id.toUpperCase() }));
const ids = seats.map((s) => s.id);

function begin(settings: Partial<OddSettings> = {}, seed = 5) {
  return oddRules.start({ ...defaultOddSettings, ...settings }, seats, { now: 0, present: ids, rand: seeded(seed) });
}

const move = (state: OddState, by: string | null, m: unknown, now = 1000, byHost = false, present = ids) =>
  oddRules.move(state, by, m, { now, present, rand: seeded(9), byHost });
const tick = (state: OddState, now: number, present = ids) => oddRules.tick(state, { now, present, rand: seeded(3) });
const view = (state: OddState, id: string | null) => oddRules.view(state, id, { now: 0 });

function answerAll(state: OddState, now = 1000) {
  for (const id of ids) move(state, id, { t: "answer", text: state.current!.main.number ? "7" : `${id} says hi` }, now);
  tick(state, now);
}

function toVote(state: OddState, now = 1000) {
  answerAll(state, now);
  expect(move(state, null, { t: "next" }, now, true)).toBe(true);
  expect(state.phase).toBe("vote");
}

describe("odd", () => {
  it("has plenty of pairs, each with two different questions", () => {
    expect(oddPairs.length).toBeGreaterThanOrEqual(60);
    for (const p of oddPairs) expect(p.a).not.toBe(p.b);
    expect(new Set(oddPairs.flatMap((p) => [p.a, p.b])).size).toBe(oddPairs.length * 2);
  });

  it("cleans settings from a browser", () => {
    expect(cleanOddSettings({ rounds: 7, answerTime: "x", discussTime: 5, pack: "nope" })).toEqual(defaultOddSettings);
    expect(cleanOddSettings({ rounds: 10, answerTime: 60, discussTime: 120, pack: "work" })).toEqual({ rounds: 10, answerTime: 60, discussTime: 120, pack: "work" });
    expect(cleanOddSettings(null)).toEqual(defaultOddSettings);
  });

  it("leaves personal pairs out of the work pack", () => {
    const state = begin({ pack: "work" });
    expect(state.deck.every((p) => !p.personal)).toBe(true);
    expect(oddPairs.some((p) => p.personal)).toBe(true);
  });

  it("only takes whole numbers for number questions", () => {
    expect(cleanOddAnswer("  about   eight ", false)).toBe("about eight");
    expect(cleanOddAnswer("", false)).toEqual({ problem: "Type an answer" });
    expect(cleanOddAnswer("8.5", true)).toEqual({ problem: "A whole number, please" });
    expect(cleanOddAnswer("8", true)).toBe("8");
  });

  it("gives the odd one the cousin question and tells nobody", () => {
    const state = begin();
    const r = state.current!;
    expect([...r.ids].sort()).toEqual(ids);
    expect(r.main.text).not.toBe(r.cousin.text);
    for (const id of ids) {
      const v = view(state, id);
      expect(v.mine?.text).toBe(id === r.odd ? r.cousin.text : r.main.text);
      const json = JSON.stringify(v);
      expect(json).not.toContain(`"odd"`);
      if (id !== r.odd) expect(json).not.toContain(r.cousin.text);
      expect(v.question).toBeNull();
      expect(v.result).toBeNull();
    }
    // The big screen sees neither question while people answer.
    const screen = JSON.stringify(view(state, null));
    expect(screen).not.toContain(r.cousin.text);
    expect(screen).not.toContain(r.main.text);
  });

  it("never shows the cousin question or the odd one before the reveal", () => {
    const state = begin();
    const r = state.current!;
    answerAll(state);
    expect(state.phase).toBe("discuss");
    for (const phase of ["discuss", "vote"]) {
      expect(state.phase).toBe(phase);
      for (const id of [...ids, null]) {
        const json = JSON.stringify(view(state, id));
        expect(json).not.toContain(r.cousin.text);
        expect(json).not.toContain(`"odd"`);
        expect(view(state, id).question?.text).toBe(r.main.text);
        expect(view(state, id).answers).toHaveLength(5);
      }
      move(state, null, { t: "next" }, 2000, true);
    }
    expect(state.phase).toBe("reveal");
    const v = view(state, "a");
    expect(v.result?.odd).toBe(r.odd);
    expect(v.result?.cousin).toBe(r.cousin.text);
  });

  it("checks answers against the question the player got", () => {
    const state = begin();
    const r = state.current!;
    const text = r.main.number ? "12" : "Paris";
    expect(move(state, "a", { t: "answer", text })).toBe(true);
    expect(move(state, "a", { t: "answer", text: "13" })).toBe(true);
    expect(r.answers.a).toBe("13");
    if (r.main.number) expect(move(state, "b", { t: "answer", text: "lots" })).toBe("A whole number, please");
    expect(move(state, "zz", { t: "answer", text })).toBe(false);
    expect(move(state, "a", { t: "vote", pick: "b" })).toBe("Voting isn’t open");
  });

  it("moves from answers to the talk when everyone has answered or time is up", () => {
    const state = begin({ answerTime: 30 });
    move(state, "a", { t: "answer", text: "5" });
    expect(tick(state, 29_999)).toBe(false);
    expect(tick(state, 30_000)).toBe(true);
    expect(state.phase).toBe("discuss");
    expect(view(state, "b").answers?.find((x) => x.id === "b")?.answer).toBeNull();
    expect(tick(state, 30_000 + 90_000)).toBe(true);
    expect(state.phase).toBe("vote");
    expect(state.endsAt).toBe(120_000 + oddVoteMs);
  });

  it("takes one vote each, never for yourself", () => {
    const state = begin();
    toVote(state);
    expect(move(state, "a", { t: "vote", pick: "a" })).toBe("Pick someone else");
    expect(move(state, "a", { t: "vote", pick: "zz" })).toBe("Pick someone else");
    expect(move(state, "a", { t: "vote", pick: "b" })).toBe(true);
    expect(move(state, "a", { t: "vote", pick: "c" })).toBe(false);
    expect(view(state, "a").myVote).toBe("b");
    expect(view(state, "c").myVote).toBeNull();
    expect(view(state, "c").voted).toBe(1);
    expect(JSON.stringify(view(state, "c"))).not.toContain(`"pick"`);
  });

  it("scores the voters when the odd one is caught", () => {
    expect(settleVotes("a", ids, { b: "a", c: "a", d: "e", e: "a", a: "b" })).toEqual({
      caught: true,
      points: { a: 0, b: oddPoints.spot, c: oddPoints.spot, d: 0, e: oddPoints.spot },
    });
  });

  it("scores the odd one when they get away, ties included", () => {
    expect(settleVotes("a", ids, { b: "a", c: "a", d: "e", e: "d", a: "e" })).toEqual({ caught: false, points: { a: oddPoints.escape, b: 0, c: 0, d: 0, e: 0 } });
    expect(settleVotes("a", ids, {}).caught).toBe(false);
  });

  it("reveals when all have voted, then plays the next round", () => {
    const state = begin({ rounds: 5 });
    toVote(state);
    const odd = state.current!.odd;
    for (const id of ids) move(state, id, { t: "vote", pick: id === odd ? ids.find((x) => x !== odd)! : odd }, 2000);
    expect(tick(state, 2000)).toBe(true);
    expect(state.phase).toBe("reveal");
    const p = (id: string) => state.players.find((x) => x.id === id)!;
    expect(p(odd).score).toBe(0);
    for (const id of ids.filter((x) => x !== odd)) expect(p(id).score).toBe(oddPoints.spot);
    expect(tick(state, 2000 + oddRevealMs)).toBe(true);
    expect(state.phase).toBe("answer");
    expect(state.round).toBe(2);
    expect(state.current!.odd).not.toBe(odd);
  });

  it("moves on when the host says, and ends after the last round", () => {
    const state = begin({ rounds: 5 });
    expect(move(state, "a", { t: "next" })).toBe("Only the host moves on");
    for (let round = 1; round <= 5; round++) {
      expect(state.round).toBe(round);
      for (let step = 0; step < 4; step++) expect(move(state, null, { t: "next" }, 1000, true)).toBe(true);
    }
    expect(state.phase).toBe("over");
    expect(move(state, null, { t: "next" }, 1000, true)).toBe(false);
    expect(tick(state, 99_999_999)).toBe(false);
  });

  it("uses a new pair each round", () => {
    const state = begin({ rounds: 10 });
    const seen = new Set<string>();
    while (state.phase !== "over") {
      if (state.phase === "answer") seen.add(state.current!.main.text);
      move(state, null, { t: "next" }, 1000, true);
    }
    expect(seen.size).toBe(10);
  });

  it("doesn’t wait for someone who left, and leaves them out of the next round", () => {
    const state = begin();
    const present = ids.filter((id) => id !== "e");
    for (const id of present) move(state, id, { t: "answer", text: "3" }, 1000, false, present);
    expect(tick(state, 1000, present)).toBe(true);
    expect(state.phase).toBe("discuss");
    expect(state.players.find((p) => p.id === "e")!.left).toBe(true);
    move(state, null, { t: "next" }, 1000, true, present);
    expect(view(state, null).voters).toBe(4);
    for (const id of present) move(state, id, { t: "vote", pick: id === "a" ? "b" : "a" }, 2000, false, present);
    expect(tick(state, 2000, present)).toBe(true);
    expect(state.phase).toBe("reveal");
    move(state, null, { t: "next" }, 3000, true, present);
    expect(state.current!.ids).not.toContain("e");
  });

  it("ends when fewer than three are left", () => {
    const state = begin();
    tick(state, 1000, ["a", "b", "c"]);
    expect(state.phase).toBe("answer");
    expect(tick(state, 1000, ["a", "b"])).toBe(true);
    expect(state.phase).toBe("over");
  });
});
