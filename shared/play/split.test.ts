import { describe, expect, it } from "vitest";
import { seeded } from "./race.ts";
import { cleanSplitSettings, defaultSplitSettings, dealStatements, splitPoints, splitRevealMs, splitRules, splitScore, type SplitSettings, type SplitState } from "./split.ts";
import { splitEveryday, splitWork } from "./split-statements.ts";

const seats = ["a", "b", "c", "d", "e"].map((id) => ({ id, name: id.toUpperCase() }));
const ids = seats.map((s) => s.id);

function begin(settings: Partial<SplitSettings> = {}) {
  return splitRules.start({ ...defaultSplitSettings, ...settings }, seats, { now: 0, present: ids, rand: seeded(5) });
}

const move = (state: SplitState, by: string | null, m: unknown, now = 1000, byHost = false) =>
  splitRules.move(state, by, m, { now, present: ids, rand: seeded(9), byHost });
const tick = (state: SplitState, now: number, present = ids) => splitRules.tick(state, { now, present, rand: seeded(3) });
const score = (state: SplitState, id: string) => state.players.find((p) => p.id === id)!.score;

describe("split", () => {
  it("cleans settings from a browser", () => {
    expect(cleanSplitSettings({ rounds: 9, time: "x", pack: "nope", showVotes: "yes" })).toEqual(defaultSplitSettings);
    expect(cleanSplitSettings({ rounds: 16, time: 45, pack: "work", showVotes: false })).toEqual({ rounds: 16, time: 45, pack: "work", showVotes: false });
    expect(cleanSplitSettings(null)).toEqual(defaultSplitSettings);
  });

  it("has plenty of statements, all different", () => {
    expect(splitEveryday.length).toBeGreaterThanOrEqual(100);
    expect(splitWork.length).toBeGreaterThanOrEqual(50);
    const all = [...splitEveryday, ...splitWork];
    expect(new Set(all.map((x) => x.toLowerCase())).size).toBe(all.length);
    for (const x of all) expect(x).not.toMatch(/[!'"]/);
  });

  it("deals statements from the chosen pack", () => {
    const work = dealStatements({ ...defaultSplitSettings, pack: "work", rounds: 16 }, seeded(1));
    expect(work).toHaveLength(16);
    for (const x of work) expect(splitWork).toContain(x);
    const state = begin({ rounds: 8 });
    expect(state.statements).toHaveLength(8);
    expect(state.phase).toBe("vote");
    expect(state.size).toBe(5);
    expect(state.endsAt).toBe(30_000);
  });

  it("scores 3 for spot on, 1 for one off, else nothing", () => {
    expect(splitScore(3, 3)).toBe(splitPoints.exact);
    expect(splitScore(2, 3)).toBe(splitPoints.close);
    expect(splitScore(4, 3)).toBe(splitPoints.close);
    expect(splitScore(5, 3)).toBe(0);
  });

  it("checks each lock", () => {
    const state = begin();
    expect(move(state, "a", { t: "lock", agree: "yes", guess: 2 })).toBe("Agree or disagree first");
    expect(move(state, "a", { t: "lock", agree: true, guess: 6 })).toBe("Guess from 0 to 5");
    expect(move(state, "a", { t: "lock", agree: true, guess: 1.5 })).toBe("Guess from 0 to 5");
    expect(move(state, "a", { t: "lock", agree: true, guess: -1 })).toBe("Guess from 0 to 5");
    expect(move(state, null, { t: "lock", agree: true, guess: 2 })).toBe(false);
    expect(move(state, "z", { t: "lock", agree: true, guess: 2 })).toBe(false);
    expect(move(state, "a", { t: "lock", agree: true, guess: 5 })).toBe(true);
    expect(move(state, "a", { t: "lock", agree: false, guess: 0 })).toBe("You’ve locked in");
    expect(move(state, "a", { t: "dance" })).toBe("That move isn’t right");
  });

  it("never shows anyone’s vote before the reveal", () => {
    const state = begin();
    move(state, "a", { t: "lock", agree: true, guess: 4 });
    move(state, "b", { t: "lock", agree: false, guess: 1 });
    for (const viewer of ["c", "b", null]) {
      const v = splitRules.view(state, viewer, { now: 1000 });
      const json = JSON.stringify(v);
      expect(json).not.toContain(`"agree":true`);
      expect(v.result).toBeNull();
      expect(v.players.find((p) => p.id === "a")!.locked).toBe(true);
      expect(v.locked).toBe(2);
    }
    expect(JSON.stringify(splitRules.view(state, "c", { now: 1000 }))).not.toMatch(/agree|guess/);
    expect(JSON.stringify(splitRules.view(state, null, { now: 1000 }))).not.toMatch(/agree|guess/);
    expect(splitRules.view(state, "a", { now: 1000 }).mine).toEqual({ agree: true, guess: 4 });
    expect(splitRules.view(state, "b", { now: 1000 }).mine).toEqual({ agree: false, guess: 1 });
  });

  it("reveals the split once everyone has locked, and scores guesses", () => {
    const state = begin();
    const votes: [string, boolean, number][] = [
      ["a", true, 3],
      ["b", true, 2],
      ["c", true, 5],
      ["d", false, 4],
      ["e", false, 0],
    ];
    for (const [id, agree, guess] of votes.slice(0, 4)) expect(move(state, id, { t: "lock", agree, guess })).toBe(true);
    expect(tick(state, 2000)).toBe(false);
    move(state, "e", { t: "lock", agree: false, guess: 0 });
    expect(tick(state, 2000)).toBe(true);
    expect(state.phase).toBe("reveal");
    expect(state.endsAt).toBe(2000 + splitRevealMs);
    expect(score(state, "a")).toBe(3);
    expect(score(state, "b")).toBe(1);
    expect(score(state, "c")).toBe(0);
    expect(score(state, "d")).toBe(1);
    expect(score(state, "e")).toBe(0);
    expect(state.players.find((p) => p.id === "d")!.alone).toBe(1);
    expect(state.players.find((p) => p.id === "a")!.alone).toBe(0);
    const v = splitRules.view(state, "c", { now: 2000 });
    expect(v.result).toMatchObject({ agree: 3, disagree: 2 });
    expect(v.result!.votes.find((x) => x.id === "d")).toEqual({ id: "d", agree: false, guess: 4, points: 1 });
  });

  it("keeps votes anonymous when the setting is off, but shows you your own", () => {
    const state = begin({ showVotes: false });
    for (const id of ids) move(state, id, { t: "lock", agree: id === "a", guess: 1 });
    tick(state, 2000);
    const v = splitRules.view(state, "b", { now: 2000 });
    expect(v.result).toMatchObject({ agree: 1, disagree: 4 });
    expect(v.result!.votes.find((x) => x.id === "a")).toEqual({ id: "a", guess: 1, points: 3 });
    expect(v.result!.votes.find((x) => x.id === "b")!.agree).toBe(false);
    expect(v.players.every((p) => p.alone === 0)).toBe(true);
    const screen = JSON.stringify(splitRules.view(state, null, { now: 2000 }));
    expect(screen).not.toContain(`"agree":true`);
    expect(screen).not.toContain(`"agree":false`);
  });

  it("reveals when the time is up, scoring only those who locked", () => {
    const state = begin({ time: 20 });
    move(state, "a", { t: "lock", agree: true, guess: 1 });
    expect(tick(state, 19_999)).toBe(false);
    expect(tick(state, 20_000)).toBe(true);
    expect(state.phase).toBe("reveal");
    expect(state.result!.votes).toHaveLength(1);
    expect(score(state, "a")).toBe(3);
  });

  it("moves on when the host says, or by itself, then ends", () => {
    const state = begin({ rounds: 8 });
    expect(move(state, "a", { t: "next" })).toBe("Only the host moves on");
    expect(move(state, null, { t: "next" }, 1000, true)).toBe(true);
    expect(state.phase).toBe("reveal");
    expect(move(state, null, { t: "next" }, 2000, true)).toBe(true);
    expect(state.phase).toBe("vote");
    expect(state.index).toBe(1);
    expect(state.votes).toEqual({});
    tick(state, 2000 + 30_000);
    expect(state.phase).toBe("reveal");
    expect(tick(state, 32_000 + splitRevealMs)).toBe(true);
    expect(state.index).toBe(2);
    for (let i = 2; i < 8; i++) {
      move(state, null, { t: "next" }, 100_000, true);
      move(state, null, { t: "next" }, 100_000, true);
    }
    expect(state.phase).toBe("over");
    expect(move(state, null, { t: "next" }, 100_000, true)).toBe(false);
    expect(splitRules.view(state, "a", { now: 100_000 }).text).toBe("");
  });

  it("doesn’t wait for someone who left, and sizes the next guess to who’s here", () => {
    const state = begin();
    const stay = ids.filter((id) => id !== "e");
    for (const id of stay) move(state, id, { t: "lock", agree: true, guess: 4 });
    expect(tick(state, 2000, stay)).toBe(true);
    expect(state.phase).toBe("reveal");
    expect(state.players.find((p) => p.id === "e")!.left).toBe(true);
    move(state, null, { t: "next" }, 3000, true);
    expect(state.size).toBe(5);
    expect(tick(state, 3000, stay)).toBe(false);
    // The round already started with five; the next one is sized to who’s here.
    move(state, null, { t: "next" }, 4000, true);
    splitRules.move(state, null, { t: "next" }, { now: 5000, present: stay, rand: seeded(1), byHost: true });
    expect(state.size).toBe(4);
    expect(move(state, "a", { t: "lock", agree: true, guess: 5 })).toBe("Guess from 0 to 4");
  });

  it("ends when fewer than four are left", () => {
    const state = begin();
    tick(state, 1000, ["a", "b", "c", "d"]);
    expect(state.phase).toBe("vote");
    expect(tick(state, 1000, ["a", "b", "c"])).toBe(true);
    expect(state.phase).toBe("over");
    expect(tick(state, 2000, ["a", "b", "c"])).toBe(false);
  });
});
