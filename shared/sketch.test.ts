import { describe, expect, it } from "vitest";
import {
  applyDraw,
  checkGuess,
  containsWord,
  guess,
  chooseWord,
  cleanSettings,
  cutAfterFirstGuess,
  defaultSketchSettings,
  drawerOf,
  hintFor,
  hintTotal,
  nextTurn,
  parseCustomWords,
  settingsProblem,
  sketchView,
  startSketch,
  tick,
  type SketchSettings,
  type Stroke,
} from "./sketch.ts";

const fixed = () => 0.42;
const settings = (patch: Partial<SketchSettings> = {}): SketchSettings => ({ ...defaultSketchSettings, ...patch });
const players = ["ali", "zoe", "sam"];

describe("custom words", () => {
  it("splits on commas, trims and drops repeats and long words", () => {
    expect(parseCustomWords(" coffee machine , Printer,printer,, " + "x".repeat(33))).toEqual(["coffee machine", "Printer"]);
  });

  it("needs ten words to play with custom words only", () => {
    expect(settingsProblem(settings({ customOnly: true, customWords: "a, b" }))).toMatch(/at least 10/);
    const ten = Array.from({ length: 10 }, (_, i) => `word${i}`).join(",");
    expect(settingsProblem(settings({ customOnly: true, customWords: ten }))).toBeNull();
    const game = startSketch(settings({ customOnly: true, customWords: ten }), players, 0, fixed);
    expect(game.pool).toHaveLength(10);
  });

  it("cleans settings a client sends", () => {
    expect(cleanSettings({ drawTime: 9999, rounds: 4, customOnly: "yes" })).toMatchObject({
      drawTime: 80,
      rounds: 4,
      customOnly: false,
    });
  });
});

describe("a turn", () => {
  it("lets the drawer pick from the word count, and only the drawer sees the choices", () => {
    const game = startSketch(settings({ wordCount: 4 }), players, 0, fixed);
    expect(game.phase).toBe("choosing");
    expect(drawerOf(game)).toBe("ali");
    expect(game.choices).toHaveLength(4);
    expect(sketchView(game, "ali").choices).toHaveLength(4);
    expect(sketchView(game, "zoe").choices).toBeNull();
    expect(sketchView(game, null).choices).toBeNull();
  });

  it("skips choosing when there is one word to choose from", () => {
    const game = startSketch(settings({ wordCount: 1 }), players, 0, fixed);
    expect(game.phase).toBe("drawing");
  });

  it("picks the first word when the drawer takes too long", () => {
    const game = startSketch(settings(), players, 0, fixed);
    expect(tick(game, 15_000, players, fixed)).toBe(true);
    expect(game.phase).toBe("drawing");
    expect(game.word).toBe(game.choices[0]);
  });

  it("shows the word to the drawer only while drawing", () => {
    const game = startSketch(settings(), players, 0, fixed);
    chooseWord(game, 1, 0, fixed);
    expect(sketchView(game, "ali").word).toBe(game.choices[1]);
    expect(sketchView(game, "zoe").word).toBeNull();
    expect(sketchView(game, null).word).toBeNull();
  });

  it("scores right guesses by time left, gives the drawer a share, and ends when everyone has it", () => {
    const game = startSketch(settings({ drawTime: 80 }), players, 0, fixed);
    chooseWord(game, 0, 0, fixed);
    const word = game.word;
    expect(guess(game, "ali", word, 1000, players)).toBeNull();
    expect(guess(game, "zoe", "nothing like it", 1000, players)).toBe("wrong");
    expect(guess(game, "zoe", word.toUpperCase(), 40_000, players)).toBe("correct");
    expect(guess(game, "zoe", word, 41_000, players)).toBeNull();
    expect(game.scores).toEqual({ ali: 80, zoe: 300, sam: 0 });
    expect(sketchView(game, "zoe").word).toBe(word);
    expect(sketchView(game, "sam").word).toBeNull();
    expect(game.phase).toBe("drawing");
    expect(guess(game, "sam", word, 60_000, players)).toBe("correct");
    expect(game.guessed).toEqual(["zoe", "sam"]);
    expect(game.phase).toBe("reveal");
    expect(sketchView(game, "sam").word).toBe(word);
  });

  it("cuts the time left after the first right guess, never adding any", () => {
    expect(cutAfterFirstGuess(80)).toBe(32_000);
    expect(cutAfterFirstGuess(240)).toBe(90_000);
    const game = startSketch(settings({ drawTime: 80 }), players, 0, fixed);
    chooseWord(game, 0, 0, fixed);
    guess(game, "zoe", game.word, 2_000, players);
    expect(game.endsAt).toBe(34_000);
    guess(game, "sam", "nope", 3_000, players);
    expect(game.endsAt).toBe(34_000);
    const late = startSketch(settings({ drawTime: 80 }), players, 0, fixed);
    chooseWord(late, 0, 0, fixed);
    guess(late, "zoe", late.word, 70_000, players);
    expect(late.endsAt).toBe(80_000);
  });

  it("ends the turn with no points when time runs out", () => {
    const game = startSketch(settings({ drawTime: 30 }), players, 0, fixed);
    chooseWord(game, 0, 0, fixed);
    tick(game, 30_000, players, fixed);
    expect(game.phase).toBe("reveal");
    expect(game.guessed).toEqual([]);
    expect(Object.values(game.scores).every((s) => s === 0)).toBe(true);
  });
});

describe("guesses", () => {
  it("ignores case, spaces and punctuation", () => {
    expect(checkGuess("fire truck", "Fire-Truck!")).toBe("correct");
    expect(checkGuess("café", "CAFÉ")).toBe("correct");
  });

  it("says when a guess is one letter off, or two for long words", () => {
    expect(checkGuess("hamster", "hamstr")).toBe("close");
    expect(checkGuess("hamster", "hamsters")).toBe("close");
    expect(checkGuess("cat", "car")).toBe("wrong");
    expect(checkGuess("lighthouse", "lihthose")).toBe("close");
    expect(checkGuess("hamster", "mouse")).toBe("wrong");
  });

  it("spots the word inside a chat message", () => {
    expect(containsWord("fire truck", "it’s a FIRE truck lol")).toBe(true);
    expect(containsWord("fire truck", "a red car")).toBe(false);
  });
});

describe("hints", () => {
  it("never gives every letter away", () => {
    expect(hintTotal("cat", 5)).toBe(2);
    expect(hintTotal("a", 3)).toBe(0);
    expect(hintTotal("fire truck", 2)).toBe(2);
  });

  it("keeps spaces and reveals letters over the turn", () => {
    const game = startSketch(settings({ wordCount: 1, customOnly: true, drawTime: 60, hints: 2, customWords: "fire truck,a1,a2,a3,a4,a5,a6,a7,a8,a9" }), players, 0, () => 0);
    game.choices = ["fire truck"];
    game.phase = "choosing";
    chooseWord(game, 0, 0, fixed);
    expect(hintFor(game)).toBe("____ _____");
    expect(tick(game, 19_000, players, fixed)).toBe(false);
    expect(tick(game, 20_000, players, fixed)).toBe(true);
    expect(hintFor(game)!.replace(/[_ ]/g, "")).toHaveLength(1);
    tick(game, 40_000, players, fixed);
    expect(hintFor(game)!.replace(/[_ ]/g, "")).toHaveLength(2);
  });

  it("shows nothing in hidden mode", () => {
    const game = startSketch(settings({ mode: "hidden" }), players, 0, fixed);
    chooseWord(game, 0, 0, fixed);
    expect(sketchView(game, "zoe").hint).toBeNull();
  });
});

describe("turns and rounds", () => {
  it("goes round everyone, then ends after the last round", () => {
    const game = startSketch(settings({ rounds: 2 }), players, 0, fixed);
    const drawers = [drawerOf(game)];
    while (game.phase !== "over") {
      nextTurn(game, players, 0, fixed);
      if ((game.phase as string) !== "over") drawers.push(drawerOf(game));
    }
    expect(drawers).toEqual(["ali", "zoe", "sam", "ali", "zoe", "sam"]);
  });

  it("skips a drawer who has left, and lets someone new in from the next round", () => {
    const game = startSketch(settings({ rounds: 2 }), players, 0, fixed);
    nextTurn(game, ["ali", "sam"], 0, fixed);
    expect(drawerOf(game)).toBe("sam");
    nextTurn(game, ["ali", "sam", "noor"], 0, fixed);
    expect(game.round).toBe(2);
    expect(game.order).toEqual(["ali", "sam", "noor"]);
    expect(game.scores.noor).toBe(0);
  });

  it("moves on when the drawer leaves mid-turn", () => {
    const game = startSketch(settings(), players, 0, fixed);
    chooseWord(game, 0, 0, fixed);
    tick(game, 1000, ["zoe", "sam"], fixed);
    expect(game.phase).toBe("reveal");
  });
});

describe("drawing", () => {
  it("starts, extends, undoes and clears strokes", () => {
    const strokes: Stroke[] = [];
    expect(applyDraw(strokes, { op: "start", stroke: { id: "a", color: "#000", size: 0.01, points: [0.1, 0.2] } })).toBe(true);
    expect(applyDraw(strokes, { op: "points", id: "a", points: [0.3, 2] })).toBe(true);
    expect(strokes[0].points).toEqual([0.1, 0.2, 0.3, 1]);
    expect(applyDraw(strokes, { op: "points", id: "b", points: [0.3, 0.3] })).toBe(false);
    expect(applyDraw(strokes, { op: "points", id: "a", points: [0.3] })).toBe(false);
    applyDraw(strokes, { op: "start", stroke: { id: "b", color: "#000", size: 0.01, points: [0, 0] } });
    applyDraw(strokes, { op: "undo" });
    expect(strokes.map((s) => s.id)).toEqual(["a"]);
    applyDraw(strokes, { op: "clear" });
    expect(strokes).toEqual([]);
  });
});
