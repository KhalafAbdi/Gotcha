import { describe, expect, it } from "vitest";
import { punchlinePrompts, punchlineFillers } from "./punchline-prompts.ts";
import {
  defaultPunchlineSettings,
  parseCustomPrompts,
  punchlineRules as rules,
  ringPairs,
  type PunchlineSettings,
  type PunchlineState,
} from "./punchline.ts";

const seats = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
const ids = (n: number) => seats(n).map((s) => s.id);
let seed = 1;
const rand = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const ctx = (present: string[], now = 0) => ({ now, present, rand, byHost: false });
const host = (present: string[], now = 0) => ({ now, present, rand, byHost: true });

function game(n: number, settings: Partial<PunchlineSettings> = {}): PunchlineState {
  return rules.start({ ...defaultPunchlineSettings, ...settings }, seats(n), ctx(ids(n)));
}

function answerAll(s: PunchlineState, present: string[], skip: string[] = []) {
  for (const id of present) {
    if (skip.includes(id)) continue;
    for (const p of rules.view(s, id, { now: 0 }).myPrompts) rules.move(s, id, { type: "answer", key: p.key, text: `${id} on ${p.key}` }, ctx(present));
  }
}

function voteAll(s: PunchlineState, present: string[], pick = 0) {
  for (const id of present) {
    const m = rules.view(s, id, { now: 0 }).matchup;
    if (s.phase !== "vote" || !m?.canVote) continue;
    const key = m.answers.find((a) => a.key === pick && !a.mine) ? pick : m.answers.find((a) => !a.mine)!.key;
    rules.move(s, id, { type: "vote", key }, ctx(present));
  }
}

describe("punchline content", () => {
  it("has enough prompts and fillers", () => {
    expect(new Set(punchlinePrompts).size).toBeGreaterThanOrEqual(150);
    expect(punchlinePrompts.length).toBe(new Set(punchlinePrompts).size);
    expect(punchlineFillers.length).toBeGreaterThan(5);
  });

  it("reads custom prompts one per line", () => {
    expect(parseCustomPrompts("A bad name for Dan’s plant\n\n  a bad name for dan’s plant \nWhy the fridge hums, honestly")).toEqual(["A bad name for Dan’s plant", "Why the fridge hums, honestly"]);
  });
});

describe("punchline pairing", () => {
  for (let n = 3; n <= 10; n++) {
    it(`gives everyone two prompts with two different partners at ${n}`, () => {
      const s = game(n);
      expect(s.matchups).toHaveLength(n);
      for (const id of ids(n)) {
        const mine = s.matchups.filter((m) => m.authors.includes(id));
        expect(mine).toHaveLength(2);
        const partners = mine.map((m) => m.authors.find((a) => a !== id));
        expect(new Set(partners).size).toBe(2);
      }
      for (const m of s.matchups) expect(new Set(m.authors).size).toBe(2);
      expect(new Set(s.matchups.map((m) => m.prompt)).size).toBe(n);
    });
  }

  it("rings pairs", () => {
    expect(ringPairs(["a", "b", "c"])).toEqual([["a", "b"], ["b", "c"], ["c", "a"]]);
  });
});

describe("punchline rules", () => {
  it("cleans settings and checks custom prompts", () => {
    expect(rules.cleanSettings({ rounds: 99, answerTime: "x", lastRound: "final", theme: "dark" })).toEqual({ ...defaultPunchlineSettings, lastRound: "final" });
    expect(rules.settingsProblem({ ...defaultPunchlineSettings, customOnly: true, customPrompts: "One prompt" }, 4)).toMatch(/Add 11 more/);
    const lines = Array.from({ length: 12 }, (_, i) => `Prompt number ${i}`).join("\n");
    expect(rules.settingsProblem({ ...defaultPunchlineSettings, customOnly: true, customPrompts: lines }, 4)).toBeNull();
    const s = game(4, { customOnly: true, customPrompts: lines });
    expect(s.matchups.every((m) => m.prompt.startsWith("Prompt number"))).toBe(true);
  });

  it("keeps the others’ answers secret while writing and authors secret while voting", () => {
    const all = ids(4);
    const s = game(4);
    const v0 = rules.view(s, "p0", { now: 0 });
    expect(v0.myPrompts).toHaveLength(2);
    expect(v0.matchup).toBeNull();
    expect(rules.view(s, null, { now: 0 }).myPrompts).toHaveLength(0);
    answerAll(s, all);
    expect(s.phase).toBe("vote");
    const m = s.matchups[0];
    const voter = all.find((id) => !m.authors.includes(id))!;
    const vv = rules.view(s, voter, { now: 0 }).matchup!;
    expect(vv.canVote).toBe(true);
    expect(vv.answers.every((a) => a.authorId === undefined && a.votes === undefined && !a.mine)).toBe(true);
    const av = rules.view(s, m.authors[0], { now: 0 }).matchup!;
    expect(av.canVote).toBe(false);
    expect(av.answers.filter((a) => a.mine)).toHaveLength(1);
    expect(rules.view(s, null, { now: 0 }).matchup!.answers.every((a) => a.authorId === undefined && !a.mine)).toBe(true);
  });

  it("rejects bad moves", () => {
    const all = ids(4);
    const s = game(4);
    const notMine = s.matchups.findIndex((m) => !m.authors.includes("p0"));
    expect(rules.move(s, "p0", { type: "answer", key: notMine, text: "hi" }, ctx(all))).toBe("That isn’t your prompt");
    const mine = s.matchups.findIndex((m) => m.authors.includes("p0"));
    expect(rules.move(s, "p0", { type: "answer", key: mine, text: "   " }, ctx(all))).toBe("Write something first");
    expect(rules.move(s, "p0", { type: "answer", key: mine, text: "x".repeat(200) }, ctx(all))).toMatch(/under/);
    expect(rules.move(s, "p0", { type: "vote", key: 0 }, ctx(all))).toBe("Voting is closed");
    expect(rules.move(s, "p0", { type: "next" }, ctx(all))).toBe("Only the host moves on");
    expect(rules.move(s, null, { type: "answer", key: mine, text: "hi" }, host(all))).toBe("You’re watching this one");
    expect(rules.move(s, "p0", "nonsense", ctx(all))).toBe("Unknown move");
    answerAll(s, all);
    const m = s.matchups[0];
    expect(rules.move(s, m.authors[0], { type: "vote", key: 0 }, ctx(all))).toBe("You can’t vote on your own answer");
    const voter = all.find((id) => !m.authors.includes(id))!;
    expect(rules.move(s, voter, { type: "vote", key: 5 }, ctx(all))).toBe("Pick an answer");
    expect(rules.move(s, voter, { type: "vote", key: 1 }, ctx(all))).toBe(true);
    expect(rules.move(s, voter, { type: "vote", key: 0 }, ctx(all))).toBe("You’ve voted");
  });

  it("scores by share of votes, with a sweep bonus", () => {
    const all = ids(4);
    const s = game(4);
    answerAll(s, all);
    const m = s.matchups[0];
    const winner = m.order[0];
    voteAll(s, all, 0);
    expect(s.phase).toBe("result");
    expect(m.points[winner]).toBe(1250);
    expect(m.sweep).toBe(winner);
    expect(m.points[m.order[1]]).toBe(0);
    const v = rules.view(s, "p0", { now: 0 }).matchup!;
    expect(v.answers[0]).toMatchObject({ authorId: winner, votes: 2, share: 100, points: 1250, sweep: true });
  });

  it("splits points when the votes split", () => {
    const all = ids(5);
    const s = game(5);
    answerAll(s, all);
    const m = s.matchups[0];
    const voters = all.filter((id) => !m.authors.includes(id));
    rules.move(s, voters[0], { type: "vote", key: 0 }, ctx(all));
    rules.move(s, voters[1], { type: "vote", key: 0 }, ctx(all));
    rules.move(s, voters[2], { type: "vote", key: 1 }, ctx(all));
    expect(m.points[m.order[0]]).toBe(667);
    expect(m.points[m.order[1]]).toBe(333);
    expect(m.sweep).toBeNull();
  });

  it("fills in for someone who didn’t answer, worth nothing", () => {
    const all = ids(4);
    const s = game(4);
    answerAll(s, all, ["p2"]);
    expect(s.phase).toBe("write");
    rules.tick(s, ctx(all, s.endsAt));
    expect(s.phase).toBe("vote");
    const m = s.matchups.find((x) => x.authors.includes("p2"))!;
    expect(m.answers.p2.filler).toBe(true);
    expect(punchlineFillers).toContain(m.answers.p2.text);
    // Everyone votes for the filler: it still gets nothing.
    while (s.phase === "vote" || s.phase === "result") {
      if (s.phase === "result") {
        rules.move(s, null, { type: "next" }, host(all));
        continue;
      }
      const cur = s.matchups[s.current];
      const key = cur.order.indexOf("p2");
      for (const id of all) if (!cur.authors.includes(id)) rules.move(s, id, { type: "vote", key: key >= 0 ? key : 0 }, ctx(all));
    }
    expect(m.points.p2).toBe(0);
  });

  it("plays three rounds, the last worth double, to the end with a tally after each", () => {
    const all = ids(3);
    const s = game(3);
    for (let round = 1; round <= 3; round++) {
      expect(s.round).toBe(round);
      expect(rules.view(s, "p0", { now: 0 }).double).toBe(round === 3);
      answerAll(s, all);
      for (let i = 0; i < 3; i++) {
        voteAll(s, all);
        expect(s.phase).toBe("result");
        rules.tick(s, ctx(all, s.endsAt));
      }
      expect(s.phase).toBe("tally");
      const v = rules.view(s, null, { now: 0 });
      expect(v.players.reduce((a, p) => a + p.roundPoints, 0)).toBe((round === 3 ? 2 : 1) * 3000);
      rules.move(s, null, { type: "next" }, host(all));
    }
    expect(s.phase).toBe("over");
    expect(Object.values(s.scores).reduce((a, b) => a + b, 0)).toBe(12000);
    expect(rules.tick(s, ctx(all, 1e12))).toBe(false);
  });

  it("ends with everyone on one prompt in final mode", () => {
    const all = ids(4);
    const s = game(4, { rounds: 2, lastRound: "final" });
    answerAll(s, all);
    for (let i = 0; i < 4; i++) {
      voteAll(s, all);
      rules.move(s, null, { type: "next" }, host(all));
    }
    rules.move(s, null, { type: "next" }, host(all));
    expect(s.round).toBe(2);
    expect(s.matchups).toHaveLength(1);
    expect(s.matchups[0].authors).toHaveLength(4);
    const v = rules.view(s, "p1", { now: 0 });
    expect(v.final).toBe(true);
    expect(v.myPrompts).toHaveLength(1);
    answerAll(s, all);
    expect(s.phase).toBe("vote");
    const mv = rules.view(s, "p1", { now: 0 }).matchup!;
    expect(mv.canVote).toBe(true);
    expect(mv.answers).toHaveLength(4);
    const own = mv.answers.find((a) => a.mine)!.key;
    expect(rules.move(s, "p1", { type: "vote", key: own }, ctx(all))).toBe("You can’t vote for yourself");
    // Everyone votes for p0, p0 votes for p1.
    for (const id of all) {
      const target = id === "p0" ? "p1" : "p0";
      rules.move(s, id, { type: "vote", key: s.matchups[0].order.indexOf(target) }, ctx(all));
    }
    expect(s.phase).toBe("result");
    expect(s.matchups[0].points.p0).toBe(1500);
    expect(s.matchups[0].points.p1).toBe(500);
    rules.move(s, null, { type: "next" }, host(all));
    expect(s.phase).toBe("tally");
    rules.move(s, null, { type: "next" }, host(all));
    expect(s.phase).toBe("over");
  });

  it("carries on when someone leaves, and ends when too few are left", () => {
    const all = ids(4);
    const s = game(4);
    const here = ["p0", "p1", "p2"];
    answerAll(s, here);
    expect(s.phase).toBe("vote");
    // p3 can’t vote: the voting finishes without them.
    for (let i = 0; i < 4 && s.phase !== "tally"; i++) {
      if (s.phase === "vote") {
        voteAll(s, here);
        rules.tick(s, ctx(here, 2));
      }
      if (s.phase === "result") rules.move(s, null, { type: "next" }, host(here));
    }
    expect(s.phase).toBe("tally");
    rules.move(s, null, { type: "next" }, host(here));
    expect(s.round).toBe(2);
    expect(s.matchups.flatMap((m) => m.authors)).not.toContain("p3");
    rules.tick(s, ctx(["p0", "p1"], 3));
    expect(s.phase).toBe("over");
    void all;
  });
});
