import { describe, expect, it } from "vitest";
import { seeded } from "./race.ts";
import {
  cleanOrder,
  cleanRankedSettings,
  defaultRankedSettings,
  judgeOrder,
  rankedPoints,
  rankedRevealMs,
  rankedRules,
  roomOrder,
  sameSpots,
  type RankedSettings,
  type RankedState,
} from "./ranked.ts";
import { rankedTopics } from "./ranked-topics.ts";

const seats = ["a", "b", "c", "d"].map((id) => ({ id, name: id.toUpperCase() }));
const ids = seats.map((s) => s.id);

function begin(settings: Partial<RankedSettings> = {}) {
  return rankedRules.start({ ...defaultRankedSettings, ...settings }, seats, { now: 0, present: ids, rand: seeded(5) });
}

const move = (state: RankedState, by: string | null, m: unknown, now = 1000, byHost = false) =>
  rankedRules.move(state, by, m, { now, present: ids, rand: seeded(9), byHost });
const tick = (state: RankedState, now: number, present = ids) => rankedRules.tick(state, { now, present, rand: seeded(3) });
const judge = (state: RankedState) => state.judges[state.round];
const guessers = (state: RankedState) => ids.filter((id) => id !== judge(state));
const score = (state: RankedState, id: string) => state.players.find((p) => p.id === id)!.score;

describe("ranked", () => {
  it("cleans settings from a browser", () => {
    expect(cleanRankedSettings({ laps: 3, rankTime: "x" })).toEqual(defaultRankedSettings);
    expect(cleanRankedSettings({ laps: 2, rankTime: 90 })).toEqual({ laps: 2, rankTime: 90 });
    expect(cleanRankedSettings(null)).toEqual(defaultRankedSettings);
  });

  it("has plenty of topics, each with five different things", () => {
    expect(rankedTopics.length).toBeGreaterThanOrEqual(70);
    for (const t of rankedTopics) {
      expect(t.items).toHaveLength(5);
      expect(new Set(t.items).size).toBe(5);
    }
    expect(new Set(rankedTopics.map((t) => t.title)).size).toBe(rankedTopics.length);
  });

  it("lets everyone judge, once or twice round the table", () => {
    const once = judgeOrder(ids, 1, seeded(1));
    expect([...once].sort()).toEqual(ids);
    const twice = judgeOrder(ids, 2, seeded(1));
    expect(twice).toEqual([...once, ...once]);
    const state = begin({ laps: 2 });
    expect(state.judges).toHaveLength(8);
    expect(state.phase).toBe("rank");
    expect(state.round).toBe(0);
    expect(state.endsAt).toBe(defaultRankedSettings.rankTime * 1000);
    expect(state.topic?.items).toHaveLength(5);
  });

  it("only takes all five, each once", () => {
    expect(cleanOrder([0, 1, 2, 3, 4])).toEqual([0, 1, 2, 3, 4]);
    expect(cleanOrder([0, 1, 2, 3])).toBeNull();
    expect(cleanOrder([0, 1, 2, 3, 3])).toBeNull();
    expect(cleanOrder([0, 1, 2, 3, 5])).toBeNull();
    expect(cleanOrder([0, 1, 2, 3, 1.5])).toBeNull();
    expect(cleanOrder("01234")).toBeNull();
    const state = begin();
    expect(move(state, "a", { t: "rank", order: [0, 0, 1, 2, 3], lock: true })).toBe("Put all five in order");
    expect(move(state, null, { t: "rank", order: [0, 1, 2, 3, 4], lock: true })).toBe(false);
    expect(move(state, "zz", { t: "rank", order: [0, 1, 2, 3, 4], lock: true })).toBe(false);
  });

  it("never shows the judge’s order before the reveal", () => {
    const state = begin();
    const j = judge(state);
    const [g1] = guessers(state);
    expect(move(state, j, { t: "rank", order: [4, 3, 2, 1, 0], lock: true })).toBe(true);
    expect(move(state, g1, { t: "rank", order: [0, 1, 2, 3, 4], lock: false })).toBe(true);
    const secret = JSON.stringify([4, 3, 2, 1, 0]);
    for (const viewer of [...guessers(state), null]) {
      const v = rankedRules.view(state, viewer, { now: 1000 });
      expect(JSON.stringify(v)).not.toContain(secret);
      expect(v.result).toBeNull();
    }
    const mine = rankedRules.view(state, g1, { now: 1000 });
    expect(mine.mine).toEqual([0, 1, 2, 3, 4]);
    expect(mine.role).toBe("guess");
    expect(mine.myLocked).toBe(false);
    const theirs = rankedRules.view(state, j, { now: 1000 });
    expect(theirs.mine).toEqual([4, 3, 2, 1, 0]);
    expect(theirs.role).toBe("judge");
    expect(theirs.locked).toBe(1);
    expect(rankedRules.view(state, null, { now: 1000 }).role).toBe("watch");
  });

  it("reveals when everyone has locked in, and scores the spots", () => {
    const state = begin();
    const j = judge(state);
    const [g1, g2, g3] = guessers(state);
    move(state, j, { t: "rank", order: [0, 1, 2, 3, 4], lock: true });
    move(state, g1, { t: "rank", order: [0, 1, 2, 3, 4], lock: true });
    move(state, g2, { t: "rank", order: [0, 1, 2, 4, 3], lock: true });
    expect(tick(state, 2000)).toBe(false);
    move(state, g3, { t: "rank", order: [4, 3, 2, 1, 0], lock: true });
    expect(tick(state, 2000)).toBe(true);
    expect(state.phase).toBe("reveal");
    expect(score(state, g1)).toBe(5 + rankedPoints.allFive);
    expect(score(state, g2)).toBe(3);
    expect(score(state, g3)).toBe(1);
    expect(score(state, j)).toBe(2 * rankedPoints.judgeEach);
    const v = rankedRules.view(state, g3, { now: 2000 });
    expect(v.result?.order).toEqual([0, 1, 2, 3, 4]);
    expect(v.result?.hits).toEqual([2, 2, 3, 1, 1]);
    expect(v.result?.room).toEqual(roomOrder([[0, 1, 2, 3, 4], [0, 1, 2, 4, 3], [4, 3, 2, 1, 0]], [0, 1, 2, 3, 4]));
    expect(v.mine).toBeNull();
  });

  it("can change and unlock before the end", () => {
    const state = begin();
    const [g1] = guessers(state);
    move(state, g1, { t: "rank", order: [0, 1, 2, 3, 4], lock: true });
    expect(state.orders[g1].locked).toBe(true);
    move(state, g1, { t: "rank", order: [1, 0, 2, 3, 4], lock: false });
    expect(state.orders[g1]).toEqual({ order: [1, 0, 2, 3, 4], locked: false });
  });

  it("counts what was put in order when the time runs out", () => {
    const state = begin({ rankTime: 30 });
    const j = judge(state);
    const [g1, g2] = guessers(state);
    move(state, j, { t: "rank", order: [0, 1, 2, 3, 4], lock: false });
    move(state, g1, { t: "rank", order: [0, 1, 2, 3, 4], lock: false });
    expect(tick(state, 29_999)).toBe(false);
    expect(tick(state, 30_000)).toBe(true);
    expect(state.phase).toBe("reveal");
    expect(score(state, g1)).toBe(7);
    expect(score(state, g2)).toBe(0);
    expect(state.result?.guesses.map((g) => g.by)).toEqual([g1]);
  });

  it("scores nobody if the judge put nothing in order", () => {
    const state = begin();
    const [g1] = guessers(state);
    move(state, g1, { t: "rank", order: [0, 1, 2, 3, 4], lock: true });
    tick(state, defaultRankedSettings.rankTime * 1000);
    expect(state.result?.void).toBe(true);
    expect(state.players.every((p) => p.score === 0)).toBe(true);
  });

  it("moves on when the host says, or by itself, and ends after the last judge", () => {
    const state = begin();
    expect(move(state, "a", { t: "next" }, 1000)).toBe("Only the host moves on");
    expect(move(state, "a", { t: "next" }, 1000, true)).toBe(true);
    expect(state.phase).toBe("reveal");
    expect(move(state, "a", { t: "rank", order: [0, 1, 2, 3, 4], lock: true })).toBe("Ranking is over");
    expect(tick(state, 1000 + rankedRevealMs)).toBe(true);
    expect(state.phase).toBe("rank");
    expect(state.round).toBe(1);
    const topics = new Set([state.topic!.title]);
    for (let r = 1; r < ids.length; r++) {
      move(state, null, { t: "next" }, 2000, true);
      move(state, null, { t: "next" }, 2000, true);
      if (state.topic) topics.add(state.topic.title);
    }
    expect(state.phase).toBe("over");
    expect(topics.size).toBe(3);
    expect(rankedRules.view(state, "a", { now: 0 }).topic).toBeNull();
  });

  it("skips a judge who left, and doesn’t wait for a guesser who left", () => {
    const state = begin();
    const j = judge(state);
    const rest = guessers(state);
    for (const id of [j, ...rest.slice(0, 2)]) move(state, id, { t: "rank", order: [0, 1, 2, 3, 4], lock: true });
    expect(tick(state, 2000, ids.filter((id) => id !== rest[2]))).toBe(true);
    expect(state.phase).toBe("reveal");
    expect(state.players.find((p) => p.id === rest[2])!.left).toBe(true);

    const next = begin();
    const gone = judge(next);
    expect(tick(next, 2000, ids.filter((id) => id !== gone))).toBe(true);
    expect(next.phase).toBe("rank");
    expect(next.round).toBe(0);
    expect(judge(next)).not.toBe(gone);
    expect(next.judges).toHaveLength(3);
    const view = rankedRules.view(next, judge(next), { now: 2000 });
    expect([view.round, view.rounds]).toEqual([1, 3]);
  });

  it("leaves judges who have gone out of the round count", () => {
    const state = begin();
    const later = state.judges[2];
    tick(state, 1000, ids.filter((id) => id !== later));
    expect(rankedRules.view(state, judge(state), { now: 1000 }).rounds).toBe(3);
  });

  it("ends when fewer than three are left", () => {
    const state = begin();
    expect(tick(state, 1000, ["a", "b"])).toBe(true);
    expect(state.phase).toBe("over");
  });

  it("counts spots and the room’s order", () => {
    expect(sameSpots([0, 1, 2, 3, 4], [0, 2, 1, 3, 4])).toBe(3);
    expect(roomOrder([[1, 0, 2, 3, 4], [1, 2, 0, 3, 4]], [0, 1, 2, 3, 4])).toEqual([1, 0, 2, 3, 4]);
    expect(roomOrder([], [3, 1, 2, 0, 4])).toEqual([3, 1, 2, 0, 4]);
  });
});
