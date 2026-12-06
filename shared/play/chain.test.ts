import { describe, expect, it } from "vitest";
import { bookOf, chainGrace, chainRules, cleanChainSettings, cleanChainStrokes, defaultChainSettings, holderOf, type ChainSettings, type ChainState } from "./chain.ts";

const seats = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
const seeded = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

function setup(n = 4, settings: Partial<ChainSettings> = {}) {
  const ids = seats(n).map((s) => s.id);
  const rand = seeded();
  const ctx = (now = 0, present = ids) => ({ now, present, rand, byHost: false });
  const state = chainRules.start({ ...defaultChainSettings, ...settings }, seats(n), ctx());
  return { state, ids, ctx };
}

const line = [{ color: "#13111C", size: 0.018, points: [0.1, 0.1, 0.5, 0.5] }];

function playStep(state: ChainState, ctx: (now?: number, present?: string[]) => ReturnType<ReturnType<typeof setup>["ctx"]>, ids: string[], now = 0) {
  for (const id of ids) {
    const task = chainRules.view(state, id, { now }).task!;
    const move = task.kind === "draw" ? { t: "submit", strokes: line } : { t: "submit", text: `${id} says ${task.kind}` };
    expect(chainRules.move(state, id, move, ctx(now))).toBe(true);
  }
}

describe("chain", () => {
  it("cleans settings", () => {
    expect(cleanChainSettings({ drawTime: 7, steps: 99, theme: "xx", likes: "yes" })).toEqual(defaultChainSettings);
    expect(cleanChainSettings({ start: "random", steps: 5, likes: false })).toMatchObject({ start: "random", steps: 5, likes: false });
  });

  it("passes every book once round: write, draw, describe, draw", () => {
    const { state, ids, ctx } = setup(4);
    expect(chainRules.view(state, "p0", { now: 0 }).task).toMatchObject({ kind: "write", prompt: null, done: false });
    playStep(state, ctx, ids);
    expect(state.step).toBe(1);
    const t1 = chainRules.view(state, "p0", { now: 0 }).task!;
    expect(t1.kind).toBe("draw");
    expect(t1.prompt?.text).toMatch(/says write/);
    // You never get your own book back on its next page
    expect(t1.prompt?.author).not.toBe("p0");
    playStep(state, ctx, ids);
    expect(chainRules.view(state, "p1", { now: 0 }).task).toMatchObject({ kind: "describe", prompt: { kind: "drawing" } });
    playStep(state, ctx, ids);
    playStep(state, ctx, ids);
    expect(state.phase).toBe("reveal");
    for (const book of state.books) {
      expect(book.map((p) => p.kind)).toEqual(["text", "drawing", "text", "drawing"]);
      expect(new Set(book.map((p) => p.author)).size).toBe(4);
    }
  });

  it("each step every player holds exactly one book", () => {
    const { state, ids } = setup(7);
    for (let step = 0; step < 7; step++) {
      const holders = state.books.map((_, b) => holderOf(state, b, step));
      expect(new Set(holders).size).toBe(7);
      for (const id of ids) expect(holderOf(state, bookOf(state, id, step), step)).toBe(id);
    }
  });

  it("keeps other books secret while playing", () => {
    const { state, ids, ctx } = setup(3);
    playStep(state, ctx, ids);
    const view = chainRules.view(state, "p0", { now: 0 });
    expect(JSON.stringify(view)).not.toContain("p1 says");
    expect(JSON.stringify(view).match(/says write/g)?.length).toBe(1);
    const screen = chainRules.view(state, null, { now: 0 });
    expect(screen.task).toBeNull();
    expect(JSON.stringify(screen)).not.toContain("says");
    expect(screen.reveal).toBeNull();
  });

  it("rejects bad moves", () => {
    const { state, ctx } = setup(3);
    expect(chainRules.move(state, "p0", { t: "submit", text: "   " }, ctx())).toBeTypeOf("string");
    expect(chainRules.move(state, "p0", { t: "submit", strokes: line }, ctx())).toBeTypeOf("string");
    expect(chainRules.move(state, "zz", { t: "submit", text: "hi" }, ctx())).toBeTypeOf("string");
    expect(chainRules.move(state, null, { t: "submit", text: "hi" }, ctx())).toBeTypeOf("string");
    expect(chainRules.move(state, "p0", "nope", ctx())).toBeTypeOf("string");
    expect(chainRules.move(state, "p0", { t: "submit", text: "hi" }, ctx())).toBe(true);
    expect(chainRules.move(state, "p0", { t: "submit", text: "again" }, ctx())).toBeTypeOf("string");
    expect(chainRules.move(state, "p0", { t: "next" }, ctx())).toBe(false);
    expect(chainRules.move(state, "p1", { t: "submit", text: "x".repeat(500) }, ctx())).toBe(true);
    expect(state.pending[bookOf(state, "p1", 0)].text!.length).toBe(80);
  });

  it("checks drawings", () => {
    expect(cleanChainStrokes(line)).toEqual(line);
    expect(cleanChainStrokes([{ color: "red", size: 0.01, points: [0, 0] }])).toBeNull();
    expect(cleanChainStrokes([{ color: "#000000", size: 0.01, points: [0] }])).toBeNull();
    expect(cleanChainStrokes([{ color: "#000000", size: 0.01, points: [0, Number.NaN] }])).toBeNull();
    expect(cleanChainStrokes([{ color: "#000000", size: 5, points: [2, -1, 0.12345, 0.5] }])).toEqual([{ color: "#000000", size: 0.1, points: [1, 0, 0.123, 0.5] }]);
    expect(cleanChainStrokes([{ color: "#000000", size: 0.01, points: Array(20000).fill(0.5) }])).toBeNull();
    expect(cleanChainStrokes(Array(401).fill(line[0]))).toBeNull();
  });

  it("time running out fills in: random line for writers, skipped pages for the rest", () => {
    const { state, ctx } = setup(3);
    expect(chainRules.move(state, "p0", { t: "submit", text: "mine" }, ctx())).toBe(true);
    const ends = state.endsAt;
    expect(chainRules.tick(state, ctx(ends))).toBe(false);
    expect(chainRules.tick(state, ctx(ends + chainGrace))).toBe(true);
    expect(state.step).toBe(1);
    expect(state.books.filter((b) => b[0].auto).length).toBe(2);
    // Nobody draws: the next ones describe the line before it
    expect(chainRules.tick(state, ctx(state.endsAt + chainGrace))).toBe(true);
    expect(state.books.every((b) => b[1].skipped)).toBe(true);
    expect(chainRules.view(state, "p0", { now: 0 }).task).toMatchObject({ kind: "draw", prompt: { kind: "text" } });
    // An empty drawing counts as skipped
    expect(chainRules.move(state, "p0", { t: "submit", strokes: [] }, ctx(state.endsAt))).toBe(true);
    expect(chainRules.move(state, "p0", { t: "submit", strokes: [] }, ctx(state.endsAt))).toBeTypeOf("string");
    expect(chainRules.move(state, "p1", { t: "submit", strokes: line }, ctx(state.endsAt + chainGrace + 1))).toBe("Time’s up");
  });

  it("doesn’t wait for someone who left", () => {
    const { state, ctx } = setup(4);
    const here = ["p0", "p1", "p2"];
    for (const id of here) chainRules.move(state, id, { t: "submit", text: "hi" }, ctx(0, here));
    expect(state.step).toBe(1);
    const gone = bookOf(state, "p3", 1);
    for (const id of here) {
      const task = chainRules.view(state, id, { now: 0 }).task!;
      chainRules.move(state, id, { t: "submit", strokes: line }, ctx(0, here));
      expect(task.kind).toBe("draw");
    }
    expect(state.step).toBe(2);
    expect(state.books[gone][1].skipped).toBe(true);
    // Everyone gone: the tick runs the game to the reveal
    let guard = 0;
    while (state.phase === "play" && guard++ < 20) chainRules.tick(state, ctx(0, []));
    expect(state.phase).toBe("reveal");
  });

  it("starts from random lines when asked", () => {
    const { state, ids, ctx } = setup(3, { start: "random", steps: 3 });
    expect(state.books.every((b) => b.length === 1 && b[0].author === null)).toBe(true);
    const task = chainRules.view(state, "p0", { now: 0 }).task!;
    expect(task.kind).toBe("draw");
    expect(state.books[task.book][0].text).toBe(task.prompt?.text);
    // The owner draws their own book’s line first
    expect(state.order[task.book]).toBe("p0");
    expect(chainRules.view(state, "p0", { now: 0 })).toMatchObject({ stepNumber: 1, steps: 3, stepKind: "draw" });
    playStep(state, ctx, ids);
    playStep(state, ctx, ids);
    playStep(state, ctx, ids);
    expect(state.phase).toBe("reveal");
    expect(state.books[0].length).toBe(4);
  });

  it("reveals page by page, takes likes, and ends", () => {
    const { state, ids, ctx } = setup(3);
    for (let i = 0; i < 3; i++) playStep(state, ctx, ids);
    expect(state.phase).toBe("reveal");
    const owner = state.order[0];
    const other = state.order[1];
    const v = chainRules.view(state, other, { now: 0 }).reveal!;
    expect(v).toMatchObject({ book: 0, books: 3, owner, total: 3 });
    expect(v.pages.length).toBe(1);
    // Only the owner (or the host) moves on while the owner is here
    expect(chainRules.move(state, other, { t: "next" }, ctx())).toBeTypeOf("string");
    expect(chainRules.move(state, null, { t: "next" }, { ...ctx(), byHost: true })).toBe(true);
    expect(chainRules.move(state, owner, { t: "next" }, ctx())).toBe(true);
    expect(chainRules.view(state, other, { now: 0 }).reveal!.pages.length).toBe(3);
    // Likes: not your own, not unseen pages, toggles
    const page1Author = state.books[0][1].author!;
    const liker = ids.find((id) => id !== page1Author)!;
    expect(chainRules.move(state, page1Author, { t: "like", book: 0, page: 1 }, ctx())).toBeTypeOf("string");
    expect(chainRules.move(state, liker, { t: "like", book: 1, page: 0 }, ctx())).toBeTypeOf("string");
    expect(chainRules.move(state, liker, { t: "like", book: 0, page: 1 }, ctx())).toBe(true);
    expect(chainRules.view(state, liker, { now: 0 }).reveal!.pages[1]).toMatchObject({ likes: 1, liked: true });
    expect(chainRules.view(state, liker, { now: 0 }).scores![page1Author]).toBe(1);
    expect(chainRules.move(state, liker, { t: "like", book: 0, page: 1 }, ctx())).toBe(true);
    expect(chainRules.view(state, liker, { now: 0 }).scores![page1Author]).toBe(0);
    chainRules.move(state, liker, { t: "like", book: 0, page: 1 }, ctx());
    // The owner left: anyone moves on
    const away = ids.filter((id) => id !== owner);
    expect(chainRules.move(state, other, { t: "next" }, ctx(0, away))).toBe(true);
    expect(state.book).toBe(1);
    let guard = 0;
    while (state.phase === "reveal" && guard++ < 20) chainRules.move(state, null, { t: "next" }, { ...ctx(), byHost: true });
    expect(state.phase).toBe("over");
    expect(chainRules.view(state, "p0", { now: 0 }).scores![page1Author]).toBe(1);
  });

  it("likes off: no likes, no scores", () => {
    const { state, ids, ctx } = setup(3, { likes: false });
    for (let i = 0; i < 3; i++) playStep(state, ctx, ids);
    chainRules.move(state, null, { t: "next" }, { ...ctx(), byHost: true });
    const liker = ids.find((id) => id !== state.books[0][1].author)!;
    expect(chainRules.move(state, liker, { t: "like", book: 0, page: 1 }, ctx())).toBe(false);
    expect(chainRules.view(state, liker, { now: 0 }).scores).toBeNull();
  });

  it("has enough phrases", async () => {
    const { chainPhrases } = await import("./chain-phrases.ts");
    expect(chainPhrases.length).toBeGreaterThanOrEqual(100);
    expect(chainPhrases.every((p) => p.length <= 80)).toBe(true);
  });
});
