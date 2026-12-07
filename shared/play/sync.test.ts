import { describe, expect, it } from "vitest";
import { seeded } from "./race.ts";
import { syncPrompts } from "./sync-prompts.ts";
import {
  answerForms,
  cleanAnswer,
  cleanSyncSettings,
  defaultSyncSettings,
  foldAnswer,
  groupAnswers,
  scoreRound,
  syncRevealMs,
  syncRules,
  type SyncSettings,
  type SyncState,
} from "./sync.ts";

const seats = ["a", "b", "c", "d", "e"].map((id) => ({ id, name: id.toUpperCase() }));
const ids = seats.map((s) => s.id);

function begin(settings: Partial<SyncSettings> = {}) {
  return syncRules.start({ ...defaultSyncSettings, ...settings }, seats, { now: 0, present: ids, rand: seeded(5) });
}

const move = (state: SyncState, by: string | null, m: unknown, byHost = false, now = 1000) =>
  syncRules.move(state, by, m, { now, present: ids, rand: seeded(9), byHost });
const tick = (state: SyncState, now: number, present = ids) => syncRules.tick(state, { now, present, rand: seeded(3) });
const view = (state: SyncState, who: string | null) => syncRules.view(state, who, { now: 1000 });

function answerAll(state: SyncState, texts: Record<string, string>, now = 1000) {
  for (const [id, text] of Object.entries(texts)) expect(move(state, id, { t: "answer", text })).toBe(true);
  tick(state, now);
}

describe("sync", () => {
  it("cleans settings from a browser", () => {
    expect(cleanSyncSettings({ prompts: 9, answerTime: "x" })).toEqual(defaultSyncSettings);
    expect(cleanSyncSettings(null)).toEqual(defaultSyncSettings);
    expect(cleanSyncSettings({ prompts: 16, answerTime: 30 })).toEqual({ prompts: 16, answerTime: 30 });
  });

  it("has plenty of different prompts", () => {
    expect(syncPrompts.length).toBeGreaterThanOrEqual(80);
    expect(new Set(syncPrompts.map((p) => p.toLowerCase())).size).toBe(syncPrompts.length);
    for (const p of syncPrompts) expect(p).not.toMatch(/['"!]/);
  });

  it("deals different prompts, the last one the bonus", () => {
    const state = begin({ prompts: 12 });
    expect(state.prompts).toHaveLength(12);
    expect(new Set(state.prompts).size).toBe(12);
    expect(state.phase).toBe("answer");
    expect(state.endsAt).toBe(20_000);
    expect(view(state, "a").round).toMatchObject({ index: 1, total: 12, bonus: false });
    state.index = 11;
    expect(view(state, "a").round?.bonus).toBe(true);
  });

  it("matches answers by case, accents, spaces, articles and plurals", () => {
    expect(foldAnswer("  The  Apple ")).toBe("apple");
    expect(foldAnswer("Crème brûlée")).toBe("cremebrulee");
    expect(foldAnswer("an")).toBe("an");
    expect(foldAnswer("Ice-cream")).toBe(foldAnswer("ice cream"));
    expect(answerForms("Cherries")).toContain("cherry");
    expect(answerForms("boxes")).toContain("box");
    expect(answerForms("glass")).toEqual(["glass"]);
    const groups = groupAnswers({ a: "Apples", b: "an apple", c: "APPLE ", d: "Pear", e: "Shoes" });
    expect(groups.find((g) => g.members.includes("a"))?.members).toEqual(["a", "b", "c"]);
    expect(groupAnswers({ a: "shoe", b: "shoes", c: "potatoes", d: "potato" })).toHaveLength(2);
    expect(groupAnswers({ a: "Bus", b: "buses" })).toHaveLength(1);
    expect(groupAnswers({ a: "cat", b: "car" })).toHaveLength(2);
  });

  it("cleans answers", () => {
    expect(cleanAnswer("  big   red  apple ")).toBe("big red apple");
    expect(cleanAnswer("   ")).toEqual({ problem: "Type an answer" });
    expect(cleanAnswer("!!!")).toEqual({ problem: "Type an answer" });
    expect(cleanAnswer(5)).toEqual({ problem: "Type an answer" });
    expect((cleanAnswer("x".repeat(80)) as string).length).toBe(30);
  });

  it("never shows anyone’s answer before the reveal", () => {
    const state = begin();
    move(state, "a", { t: "answer", text: "Zebracorn" });
    move(state, "b", { t: "answer", text: "Pineapple" });
    for (const who of ["b", "c", null]) {
      const json = JSON.stringify(view(state, who));
      expect(json).not.toContain("Zebracorn");
      expect(json).not.toContain("zebracorn");
    }
    expect(view(state, "a").mine).toBe("Zebracorn");
    expect(view(state, "c").mine).toBeNull();
    expect(view(state, null).groups).toBeNull();
    expect(view(state, "c").players.find((p) => p.id === "a")?.answered).toBe(true);
    expect(view(state, "c").answered).toBe(2);
  });

  it("reveals when everyone has answered, groups biggest first, and scores one per match", () => {
    const state = begin();
    answerAll(state, { a: "Apple", b: "apples", c: "Banana", d: "the apple", e: "banana" });
    expect(state.phase).toBe("reveal");
    const v = view(state, null);
    expect(v.groups?.map((g) => [g.text, g.members.length, g.points])).toEqual([
      ["Apple", 3, 2],
      ["Banana", 2, 1],
    ]);
    expect(v.groups?.[0].also).toEqual(["apples", "the apple"]);
    // Scores settle when the host moves on.
    expect(state.players.every((p) => p.score === 0)).toBe(true);
    expect(move(state, "a", { t: "next" })).toBe("Only the host moves on");
    expect(move(state, null, { t: "next" }, true)).toBe(true);
    expect(state.players.map((p) => p.score)).toEqual([2, 2, 1, 2, 1]);
    expect(state.phase).toBe("answer");
    expect(state.index).toBe(1);
    expect(state.answers).toEqual({});
  });

  it("shows lone answers too, scoring nothing", () => {
    const state = begin();
    answerAll(state, { a: "Kiwi", b: "Mango", c: "Mango", d: "Fig", e: "Lime" });
    const groups = view(state, null).groups!;
    expect(groups).toHaveLength(4);
    expect(groups[0]).toMatchObject({ text: "Mango", points: 1 });
    expect(groups.slice(1).every((g) => g.points === 0 && g.members.length === 1)).toBe(true);
    move(state, null, { t: "next" }, true);
    expect(state.players.find((p) => p.id === "a")).toMatchObject({ score: 0, lone: 1, matched: 0 });
  });

  it("lets only the host merge groups, and undo it", () => {
    const state = begin();
    answerAll(state, { a: "Mobile", b: "phone", c: "Phone", d: "Fork", e: "Keys" });
    expect(move(state, "a", { t: "merge", a: "mobile", b: "phone" })).toBe("Only the host merges answers");
    expect(move(state, null, { t: "merge", a: "phone", b: "phone" }, true)).toBe("Pick two different answers");
    expect(move(state, null, { t: "merge", a: "nope", b: "phone" }, true)).toBe("Pick two different answers");
    expect(move(state, null, { t: "merge", a: "mobile", b: "phone" }, true)).toBe(true);
    let groups = view(state, null).groups!;
    expect(groups[0]).toMatchObject({ members: ["a", "b", "c"], points: 2, also: ["Mobile"] });
    expect(view(state, null).merges).toBe(1);
    expect(move(state, null, { t: "merge", a: "fork", b: "keys" }, true)).toBe(true);
    expect(move(state, null, { t: "unmerge" }, true)).toBe(true);
    groups = view(state, null).groups!;
    expect(groups.map((g) => g.members.length)).toEqual([3, 1, 1]);
    move(state, null, { t: "next" }, true);
    expect(state.players.map((p) => p.score)).toEqual([2, 2, 2, 0, 0]);
    expect(move(state, null, { t: "unmerge" }, true)).toBe(false);
  });

  it("doubles the bonus round when everyone writes the same", () => {
    const state = begin();
    state.index = state.prompts.length - 2;
    move(state, null, { t: "next" }, true);
    move(state, null, { t: "next" }, true);
    expect(state.index).toBe(state.prompts.length - 1);
    answerAll(state, { a: "Friday", b: "friday", c: "FRIDAY", d: "Fridays", e: "friday " });
    const v = view(state, null);
    expect(v.double).toBe(true);
    expect(v.groups?.[0].points).toBe(8);
    move(state, null, { t: "next" }, true);
    expect(state.phase).toBe("over");
    expect(state.players.every((p) => p.score === 8)).toBe(true);
  });

  it("doesn’t double the bonus round when one person differs or sat it out", () => {
    const state = begin();
    state.index = state.prompts.length - 1;
    answerAll(state, { a: "Friday", b: "friday", c: "FRIDAY", d: "Friday", e: "Saturday" });
    expect(view(state, null).double).toBe(false);
    const other = begin();
    other.index = other.prompts.length - 1;
    for (const id of ["a", "b", "c", "d"]) move(other, id, { t: "answer", text: "Friday" });
    tick(other, 21_000);
    expect(other.phase).toBe("reveal");
    expect(view(other, null).double).toBe(false);
    expect(view(other, null).groups?.[0].points).toBe(3);
  });

  it("doesn’t double a round that isn’t the last", () => {
    const state = begin();
    answerAll(state, { a: "x1", b: "x1", c: "x1", d: "x1", e: "x1" });
    expect(view(state, null).double).toBe(false);
    expect(view(state, null).groups?.[0].points).toBe(4);
  });

  it("runs on the clock: answers close, reveals move on", () => {
    const state = begin();
    move(state, "a", { t: "answer", text: "Plum" });
    expect(tick(state, 10_000)).toBe(false);
    expect(tick(state, 20_000)).toBe(true);
    expect(state.phase).toBe("reveal");
    expect(move(state, "b", { t: "answer", text: "Plum" })).toBe("Time’s up");
    expect(view(state, null).groups).toHaveLength(1);
    tick(state, 20_000 + syncRevealMs);
    expect(state.phase).toBe("answer");
    expect(state.index).toBe(1);
    expect(state.endsAt).toBe(40_000 + syncRevealMs);
  });

  it("lets a player change their answer, and ignores bad moves", () => {
    const state = begin();
    expect(move(state, "a", { t: "answer", text: "Pear" })).toBe(true);
    expect(move(state, "a", { t: "answer", text: "Plum" })).toBe(true);
    expect(state.answers.a).toBe("Plum");
    expect(move(state, "a", { t: "answer", text: "  " })).toBe("Type an answer");
    expect(move(state, null, { t: "answer", text: "x" })).toBe(false);
    expect(move(state, "zz", { t: "answer", text: "x" })).toBe(false);
    expect(move(state, "a", { t: "dance" })).toBe("That move isn’t right");
    expect(move(state, "a", null)).toBe("That move isn’t right");
  });

  it("doesn’t wait for players who left, and ends with too few", () => {
    const state = begin();
    const four = ["a", "b", "c", "d"];
    for (const id of four) move(state, id, { t: "answer", text: "Lemon" });
    expect(tick(state, 2000, four)).toBe(true);
    expect(state.phase).toBe("reveal");
    expect(view(state, null).players.find((p) => p.id === "e")?.left).toBe(true);
    expect(view(state, null).answering).toBe(4);
    tick(state, 3000, ["a", "b"]);
    expect(state.phase).toBe("over");
    expect(tick(state, 4000, ["a", "b"])).toBe(false);
  });

  it("counts matches and ends after the last prompt", () => {
    const state = begin({ prompts: 8 });
    for (let i = 0; i < 8; i++) {
      answerAll(state, { a: "Same", b: "same", c: "Other", d: "other", e: "Lone" + i }, 1000 + i);
      move(state, null, { t: "next" }, true);
    }
    expect(state.phase).toBe("over");
    expect(state.players.find((p) => p.id === "a")).toMatchObject({ score: 8, matched: 8 });
    expect(state.players.find((p) => p.id === "e")).toMatchObject({ score: 0, lone: 8 });
    expect(view(state, null).round).toBeNull();
  });

  it("scores a round from groups", () => {
    const state = begin();
    state.answers = { a: "Red", b: "red", c: "Blue" };
    expect(scoreRound(state).groups.map((g) => g.points)).toEqual([1, 0]);
    state.answers = { a: "The banana", b: "banana", c: "Kiwi" };
    expect(scoreRound(state).groups[0]).toMatchObject({ text: "banana", also: ["The banana"] });
  });
});
