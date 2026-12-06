import { describe, expect, it } from "vitest";
import { fuseChunks, fuseDictionary, wordsWithChunk } from "./fuse-dictionary.ts";
import { cleanFuseSettings, defaultFuseSettings, fuseBoomMs, fuseCountdownMs, fuseRules, type FuseSettings, type FuseState } from "./fuse.ts";

const seats = ["a", "b", "c"].map((id) => ({ id, name: id.toUpperCase() }));
const ids = seats.map((s) => s.id);
const rand = () => 0;

function begin(settings: Partial<FuseSettings> = {}, present = ids) {
  const state = fuseRules.start({ ...defaultFuseSettings, ...settings }, seats, { now: 0, present, rand });
  fuseRules.tick(state, { now: fuseCountdownMs, present, rand });
  return state;
}

function wordFor(state: FuseState): string {
  return wordsWithChunk(state.chunk).find((w) => !state.used.includes(w) && fuseDictionary().words.has(w))!;
}

const move = (state: FuseState, by: string | null, m: unknown, now = fuseCountdownMs + 100, present = ids) =>
  fuseRules.move(state, by, m, { now, present, rand, byHost: false });

describe("fuse dictionary", () => {
  it("has thousands of words, inflected forms included", () => {
    expect(fuseDictionary().words.size).toBeGreaterThan(5000);
    expect(fuseDictionary().words.has("running")).toBe(true);
    expect(fuseDictionary().words.has("babies")).toBe(true);
  });

  it("only picks chunks plenty of words hold", () => {
    for (const diff of ["easy", "normal", "hard"] as const) {
      const chunks = fuseChunks(diff);
      expect(chunks.length).toBeGreaterThan(40);
      for (const c of chunks) expect(wordsWithChunk(c).length).toBeGreaterThanOrEqual(6);
    }
  });
});

describe("fuse rules", () => {
  it("cleans settings from a browser", () => {
    expect(cleanFuseSettings({ lives: 99, minFuse: 3, mode: "nope" })).toEqual(defaultFuseSettings);
    expect(cleanFuseSettings({ lives: 5, minFuse: 20, mode: "turn", difficulty: "hard" })).toEqual({ lives: 5, minFuse: 20, mode: "turn", difficulty: "hard" });
  });

  it("counts down, then hands someone the bomb with a chunk", () => {
    const state = fuseRules.start(defaultFuseSettings, seats, { now: 0, present: ids, rand });
    expect(state.phase).toBe("ready");
    expect(fuseRules.tick(state, { now: 1000, present: ids, rand })).toBe(false);
    fuseRules.tick(state, { now: fuseCountdownMs, present: ids, rand });
    expect(state.phase).toBe("play");
    expect(state.turn).toBe("a");
    expect(state.chunk.length).toBeGreaterThanOrEqual(2);
  });

  it("passes the bomb on a good word and refuses bad ones", () => {
    const state = begin();
    expect(move(state, "b", { t: "word", word: "x" })).toBe("It isn’t your turn");
    expect(move(state, "a", { t: "nope" })).toBe("That move isn’t right");
    expect(move(state, "a", { t: "word", word: "zzzq" + state.chunk })).toBe(true);
    expect(state.miss?.reason).toBe("Not in the word list");
    expect(state.turn).toBe("a");
    move(state, "a", { t: "word", word: "qq" });
    expect(state.miss?.reason).toMatch(/Three letters|needs/);
    const word = wordFor(state);
    expect(move(state, "a", { t: "word", word: ` ${word.toUpperCase()} ` })).toBe(true);
    expect(state.turn).toBe("b");
    expect(state.used).toEqual([word]);
    expect(state.players[0].words).toBe(1);
    // the same word again is refused
    state.chunk = word.slice(0, 2);
    move(state, "b", { t: "word", word });
    expect(state.miss?.reason).toBe("Already used this game");
  });

  it("shows the current player’s draft to everyone, and only theirs", () => {
    const state = begin();
    expect(move(state, "b", { t: "type", text: "hello" })).toBe(false);
    expect(move(state, "a", { t: "type", text: "Ca-t 1" })).toBe(true);
    expect(fuseRules.view(state, "c", { now: 0 }).draft).toBe("cat");
    expect(move(state, "a", { t: "type", text: "x".repeat(100) })).toBe(true);
    expect(state.draft.length).toBe(30);
  });

  it("never sends the fuse time to anyone", () => {
    const state = begin();
    for (const viewer of [...ids, null]) {
      const view = JSON.stringify(fuseRules.view(state, viewer, { now: 0 }));
      expect(view).not.toContain(String(state.fuseAt));
      expect(view).not.toContain("fuseAt");
    }
    expect(fuseRules.view(state, null, { now: 0 }).myLetters).toBeNull();
    expect(fuseRules.view(state, "a", { now: 0 }).myLetters).toEqual([]);
  });

  it("keeps the fuse burning across turns in bomb mode, and relights it in turn mode", () => {
    const bomb = begin({ mode: "bomb" });
    const fuse = bomb.fuseAt;
    move(bomb, "a", { t: "word", word: wordFor(bomb) });
    expect(bomb.fuseAt).toBe(fuse);
    const turn = begin({ mode: "turn" });
    const before = turn.fuseAt;
    move(turn, "a", { t: "word", word: wordFor(turn) }, before - 1000);
    expect(turn.fuseAt).toBe(before - 1000 + 10_000);
  });

  it("lights fuses between the minimum and 15 s more", () => {
    const state = fuseRules.start({ ...defaultFuseSettings, minFuse: 10 }, seats, { now: 0, present: ids, rand: () => 0.999 });
    fuseRules.tick(state, { now: fuseCountdownMs, present: ids, rand: () => 0.999 });
    expect(state.fuseAt - fuseCountdownMs).toBeGreaterThan(24_000);
    expect(state.fuseAt - fuseCountdownMs).toBeLessThanOrEqual(25_000);
  });

  it("costs a life when it blows, then moves on to the next player", () => {
    const state = begin({ lives: 2 });
    const t = state.fuseAt;
    fuseRules.tick(state, { now: t, present: ids, rand });
    expect(state.phase).toBe("boom");
    expect(state.players[0].lives).toBe(1);
    expect(state.boom).toMatchObject({ by: "a", out: false });
    fuseRules.tick(state, { now: t + fuseBoomMs, present: ids, rand });
    expect(state.phase).toBe("play");
    expect(state.turn).toBe("b");
    expect(state.fuseAt).toBeGreaterThan(t + fuseBoomMs);
  });

  it("plays to the last one standing and ranks by who outlasted whom", () => {
    const state = begin({ lives: 1 });
    let now = state.fuseAt;
    fuseRules.tick(state, { now, present: ids, rand }); // a out
    expect(state.boom?.out).toBe(true);
    now += fuseBoomMs;
    fuseRules.tick(state, { now, present: ids, rand });
    expect(state.turn).toBe("b");
    now = state.fuseAt;
    fuseRules.tick(state, { now, present: ids, rand }); // b out
    expect(state.phase).toBe("over");
    expect(state.winner).toBe("c");
    const view = fuseRules.view(state, "a", { now });
    expect(view.players.map((p) => p.score)).toEqual([0, 1, 2]);
    expect(fuseRules.tick(state, { now: now + 9999, present: ids, rand })).toBe(false);
    expect(move(state, "c", { t: "word", word: "cat" }, now)).toBe("Wait for the bomb");
  });

  it("skips someone who leaves holding the bomb, and ends when one is left", () => {
    const state = begin();
    expect(fuseRules.tick(state, { now: fuseCountdownMs + 500, present: ["b", "c"], rand })).toBe(true);
    expect(state.players[0].outAt).not.toBeNull();
    expect(state.turn).toBe("b");
    fuseRules.tick(state, { now: fuseCountdownMs + 600, present: ["b"], rand });
    expect(state.phase).toBe("over");
    expect(state.winner).toBe("b");
    expect(fuseRules.view(state, "b", { now: 0 }).players.find((p) => p.id === "b")?.score).toBe(2);
  });

  it("skips players who aren’t here when passing the bomb", () => {
    const state = begin();
    move(state, "a", { t: "word", word: wordFor(state) }, fuseCountdownMs + 100, ["a", "c"]);
    expect(state.turn).toBe("c");
  });

  it("gives a life back for using every letter", () => {
    const state = begin({ lives: 3 });
    state.players[0].lives = 2;
    state.players[0].letters = [..."abcdefghijklmnoprstuvwy"].filter((ch) => ch !== "e");
    const word = wordsWithChunk(state.chunk).find((w) => w.includes("e"));
    if (!word) return;
    move(state, "a", { t: "word", word });
    expect(state.players[0].lives).toBe(3);
    expect(state.players[0].letters).toEqual([]);
    expect(state.bonus?.by).toBe("a");
  });
});
