import { describe, expect, it } from "vitest";
import {
  cleanClue,
  deckSize,
  fold,
  givesAway,
  guessIsRight,
  judgeClues,
  oneWordRules as rules,
  ratingFor,
  sameClue,
  stem,
  type OneWordState,
} from "./one-word.ts";
import { oneWordWords } from "./one-word-words.ts";

const seats = [
  { id: "a", name: "Ali" },
  { id: "b", name: "Zoe" },
  { id: "c", name: "Sam" },
  { id: "d", name: "Noor" },
];
const ids = seats.map((s) => s.id);
const ctx = (now = 0, present = ids) => ({ now, present, rand: () => 0 });
const mctx = (now = 0, byHost = false, present = ids) => ({ ...ctx(now, present), byHost });

function game(): OneWordState {
  return rules.start(rules.defaultSettings, seats, ctx());
}

function guesser(s: OneWordState) {
  return s.seats[s.guesser].id;
}

function givers(s: OneWordState) {
  return ids.filter((id) => id !== guesser(s));
}

describe("word lists", () => {
  it("has 300+ words, no repeats", () => {
    expect(oneWordWords.length).toBeGreaterThanOrEqual(300);
    expect(new Set(oneWordWords).size).toBe(oneWordWords.length);
  });
});

describe("normaliser", () => {
  it("folds case and accents", () => {
    expect(fold("Café")).toBe("cafe");
    expect(fold("Naïve")).toBe("naive");
  });

  it("matches plurals, word families and accents", () => {
    expect(sameClue("Dog", "dogs")).toBe(true);
    expect(sameClue("bake", "baking")).toBe(true);
    expect(sameClue("baker", "bakers")).toBe(true);
    expect(sameClue("run", "running")).toBe(true);
    expect(sameClue("berry", "berries")).toBe(true);
    expect(sameClue("glass", "glasses")).toBe(true);
    expect(sameClue("darkness", "dark")).toBe(true);
    expect(sameClue("café", "CAFE")).toBe(true);
    expect(sameClue("chocolate", "chocolat")).toBe(true);
  });

  it("keeps different words apart", () => {
    expect(sameClue("beach", "bench")).toBe(false);
    expect(sameClue("cat", "car")).toBe(false);
    expect(sameClue("bus", "bush")).toBe(false);
    expect(sameClue("light", "night")).toBe(false);
    expect(sameClue("sea", "ships")).toBe(false);
    expect(sameClue("parent", "patent")).toBe(false);
    expect(sameClue("ideaa0", "ideab0")).toBe(false);
  });

  it("stems", () => {
    expect(stem("Swimming")).toBe(stem("swim"));
    expect(stem("bus")).toBe("bus");
  });

  it("spots clues that give the word away", () => {
    expect(givesAway("Lighthouses", "lighthouse")).toBe(true);
    expect(givesAway("light", "lighthouse")).toBe(true);
    expect(givesAway("cakes", "pancake")).toBe(true);
    expect(givesAway("PANCAKE", "pancake")).toBe(true);
    expect(givesAway("pancak", "pancake")).toBe(true);
    expect(givesAway("syrup", "pancake")).toBe(false);
    expect(givesAway("ant", "elephant")).toBe(false);
  });

  it("judges clues: the word first, then matches", () => {
    const judged = judgeClues(
      [
        { playerId: "a", text: "Light" },
        { playerId: "b", text: "tower" },
        { playerId: "c", text: "ships" },
        { playerId: "d", text: "Ship" },
        { playerId: "e", text: "sea" },
      ],
      "lighthouse",
    );
    expect(judged.map((c) => c.removed)).toEqual(["word", null, "match", "match", null]);
  });

  it("cleans clues", () => {
    expect(cleanClue("  sea ")).toBe("sea");
    expect(cleanClue("two words")).toEqual({ error: "One word only" });
    expect(cleanClue("")).toEqual({ error: "Type a clue" });
    expect(cleanClue("!!!")).toEqual({ error: "Use letters or numbers" });
    expect(cleanClue(42)).toEqual({ error: "Type a clue" });
  });

  it("checks guesses with close spelling", () => {
    expect(guessIsRight("lighthouse", "Lighthouse")).toBe(true);
    expect(guessIsRight("lighthouse", "a lighthose")).toBe(true);
    expect(guessIsRight("pancake", "pancakes")).toBe(true);
    expect(guessIsRight("cat", "car")).toBe(false);
    expect(guessIsRight("pancake", "waffle")).toBe(false);
    expect(guessIsRight("café", "cafe")).toBe(true);
  });

  it("rates every score", () => {
    for (let n = 0; n <= deckSize; n++) expect(ratingFor(n).length).toBeGreaterThan(0);
    expect(ratingFor(13)).toContain("Flawless");
  });
});

describe("rules", () => {
  it("cleans settings", () => {
    expect(rules.cleanSettings({ extra: true, clueTime: 90, guessTime: 1 })).toEqual({ clueTime: 90, guessTime: 45 });
    expect(rules.cleanSettings(null)).toEqual(rules.defaultSettings);
  });

  it("starts with 13 cards and a guesser", () => {
    const s = game();
    expect(s.deck).toHaveLength(deckSize);
    expect(new Set(s.deck).size).toBe(deckSize);
    expect(s.phase).toBe("clues");
    expect(s.endsAt).toBe(60_000);
  });

  it("hides the word from the guesser and the screen", () => {
    const s = game();
    const g = guesser(s);
    expect(rules.view(s, g, { now: 0 }).word).toBeNull();
    expect(rules.view(s, null, { now: 0 }).word).toBeNull();
    expect(rules.view(s, null, { now: 0 }).role).toBe("watch");
    expect(rules.view(s, givers(s)[0], { now: 0 }).word).toBe(s.deck[0]);
  });

  it("rejects bad clue moves", () => {
    const s = game();
    expect(rules.move(s, guesser(s), { type: "clue", text: "sea" }, mctx())).toBe("You’re not writing a clue this card");
    expect(rules.move(s, null, { type: "clue", text: "sea" }, mctx())).toBe("You’re not writing a clue this card");
    expect(rules.move(s, "zz", { type: "clue", text: "sea" }, mctx())).toBe("You’re not writing a clue this card");
    expect(rules.move(s, givers(s)[0], { type: "clue", text: "two words" }, mctx())).toBe("One word only");
    expect(rules.move(s, givers(s)[0], "junk", mctx())).toBe("Unknown move");
    expect(rules.move(s, guesser(s), { type: "guess", text: "x" }, mctx())).toBe("It’s not time to guess");
  });

  it("runs a card: clues cancel, the guesser sees only what’s left, right wins a card", () => {
    const s = game();
    const word = s.deck[0];
    const [x, y, z] = givers(s);
    expect(rules.move(s, x, { type: "clue", text: "zebra1" }, mctx())).toBe(true);
    expect(rules.move(s, y, { type: "clue", text: "Zebra1" }, mctx())).toBe(true);
    // Another clue-giver can change their mind before all are in.
    expect(rules.move(s, y, { type: "unclue" }, mctx())).toBe(true);
    expect(rules.move(s, y, { type: "clue", text: "ZEBRA1" }, mctx())).toBe(true);
    expect(rules.view(s, null, { now: 0 }).cluesIn).toEqual([x, y]);
    expect(rules.move(s, z, { type: "clue", text: word }, mctx())).toBe(true);
    expect(s.phase).toBe("guess");

    const g = guesser(s);
    const gv = rules.view(s, g, { now: 0 });
    expect(gv.clues).toEqual([]);
    expect(gv.word).toBeNull();
    const cv = rules.view(s, x, { now: 0 });
    expect(cv.clues.map((c) => c.removed).sort()).toEqual(["match", "match", "word"]);

    expect(rules.move(s, x, { type: "guess", text: word }, mctx())).toBe("Only the guesser can guess");
    expect(rules.move(s, g, { type: "guess", text: word.toUpperCase() }, mctx(1000))).toBe(true);
    expect(s.phase).toBe("reveal");
    expect(s.results[0]).toBe("won");
    expect(rules.view(s, g, { now: 1000 }).word).toBe(word);
    expect(rules.view(s, g, { now: 1000 }).clues).toHaveLength(3);
    expect(rules.view(s, g, { now: 1000 }).score).toBe(1);
  });

  it("a wrong guess loses this card and the next; a pass loses only this one", () => {
    const s = game();
    for (const id of givers(s)) rules.move(s, id, { type: "clue", text: `clue${id}` }, mctx());
    rules.move(s, guesser(s), { type: "guess", text: "qqqqqqqq" }, mctx());
    expect(s.results.slice(0, 3)).toEqual(["wrong", "burned", null]);
    const first = guesser(s);
    expect(rules.move(s, first, { type: "next" }, mctx(0, false))).toBe("The host moves on");
    expect(rules.move(s, null, { type: "next" }, mctx(0, true))).toBe(true);
    expect(s.card).toBe(2);
    expect(guesser(s)).not.toBe(first);
    for (const id of givers(s)) rules.move(s, id, { type: "clue", text: `clue${id}` }, mctx());
    rules.move(s, guesser(s), { type: "pass" }, mctx());
    expect(s.results.slice(0, 4)).toEqual(["wrong", "burned", "passed", null]);
  });

  it("timers move the card on", () => {
    const s = game();
    rules.move(s, givers(s)[0], { type: "clue", text: "sea" }, mctx());
    expect(rules.tick(s, ctx(59_000))).toBe(false);
    expect(rules.tick(s, ctx(60_000))).toBe(true);
    expect(s.phase).toBe("guess");
    expect(rules.tick(s, ctx(60_000 + 45_000))).toBe(true);
    expect(s.phase).toBe("reveal");
    expect(s.outcome).toBe("timeout");
    expect(s.results[0]).toBe("passed");
    expect(rules.tick(s, ctx(105_000 + 12_000))).toBe(true);
    expect(s.phase).toBe("clues");
    expect(s.card).toBe(1);
  });

  it("doesn’t wait for a clue-giver who left", () => {
    const s = game();
    const [x, y, z] = givers(s);
    rules.move(s, x, { type: "clue", text: "one" }, mctx(0, false, ids.filter((id) => id !== z)));
    rules.move(s, y, { type: "clue", text: "two" }, mctx(0, false, ids.filter((id) => id !== z)));
    expect(s.phase).toBe("guess");
  });

  it("a guesser who leaves gives up the card; the next guesser is someone here", () => {
    const s = game();
    const g = guesser(s);
    const here = ids.filter((id) => id !== g);
    expect(rules.tick(s, ctx(1000, here))).toBe(true);
    expect(s.outcome).toBe("left");
    expect(s.results[0]).toBe("passed");
    rules.tick(s, ctx(1000 + 12_000, here));
    expect(here).toContain(guesser(s));
  });

  it("ends when fewer than two are left", () => {
    const s = game();
    expect(rules.tick(s, ctx(0, ["a"]))).toBe(true);
    expect(s.phase).toBe("over");
    expect(rules.tick(s, ctx(1, ["a"]))).toBe(false);
  });

  it("plays all 13 cards to the end, with a rating", () => {
    const s = game();
    let now = 0;
    let guard = 0;
    while (s.phase !== "over" && guard++ < 40) {
      for (const id of givers(s)) rules.move(s, id, { type: "clue", text: `c${id}` }, mctx(now));
      const word = s.deck[s.card];
      rules.move(s, guesser(s), { type: "guess", text: s.card % 3 === 0 ? "zzzzzz" : word }, mctx(now));
      now += 1000;
      rules.move(s, null, { type: "next" }, mctx(now, true));
    }
    expect(s.phase).toBe("over");
    expect(s.results.every((r) => r !== null)).toBe(true);
    const v = rules.view(s, "a", { now });
    expect(v.rating).toBe(ratingFor(v.score));
    expect(v.log.length).toBeGreaterThan(0);
    expect(v.score).toBe(s.results.filter((r) => r === "won").length);
  });

  it("a wrong guess on the last card burns nothing more", () => {
    const s = game();
    s.results = s.results.map((_, i) => (i < deckSize - 1 ? "passed" : null));
    s.card = deckSize - 1;
    for (const id of givers(s)) rules.move(s, id, { type: "clue", text: `c${id}` }, mctx());
    rules.move(s, guesser(s), { type: "guess", text: "zzzzzz" }, mctx());
    expect(s.results).toHaveLength(deckSize);
    rules.move(s, null, { type: "next" }, mctx(1, true));
    expect(s.phase).toBe("over");
  });
});
