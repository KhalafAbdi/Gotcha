import { wordList } from "./words.ts";

export type SketchMode = "normal" | "hidden";

export interface SketchSettings {
  drawTime: number;
  rounds: number;
  mode: SketchMode;
  wordCount: number;
  hints: number;
  customWords: string;
  customOnly: boolean;
}

export const defaultSketchSettings: SketchSettings = {
  drawTime: 80,
  rounds: 3,
  mode: "normal",
  wordCount: 3,
  hints: 2,
  customWords: "",
  customOnly: false,
};

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

export const sketchChoices = {
  drawTime: [30, 45, 60, 80, 100, 120, 150, 180],
  rounds: range(1, 10),
  wordCount: range(1, 5),
  hints: range(0, 5),
};

export const minCustomWords = 10;
export const maxCustomLength = 20000;
export const chooseSeconds = 15;
export const revealSeconds = 6;

export interface Stroke {
  id: string;
  color: string;
  size: number;
  points: number[];
}

export type DrawOp =
  | { op: "start"; stroke: Stroke }
  | { op: "points"; id: string; points: number[] }
  | { op: "undo" }
  | { op: "clear" };

export type SketchPhase = "choosing" | "drawing" | "reveal" | "over";

export interface SketchGame {
  settings: SketchSettings;
  pool: string[];
  used: string[];
  round: number;
  order: string[];
  turn: number;
  turnId: number;
  phase: SketchPhase;
  startedAt: number;
  endsAt: number;
  choices: string[];
  word: string;
  hintOrder: number[];
  hintsShown: number;
  strokes: Stroke[];
  scores: Record<string, number>;
  guessed: string[];
  gained: Record<string, number>;
}

export interface SketchView {
  phase: SketchPhase;
  round: number;
  rounds: number;
  drawerId: string;
  turnId: number;
  endsAt: number;
  drawTime: number;
  mode: SketchMode;
  hint: string | null;
  word: string | null;
  choices: string[] | null;
  scores: Record<string, number>;
  /** Who guessed the word this turn, first first. */
  guessed: string[];
  gained: Record<string, number>;
}

export type GuessResult = "correct" | "close" | "wrong";

export type Random = () => number;

export function parseCustomWords(text: string): string[] {
  const seen = new Set<string>();
  const words: string[] = [];
  for (const raw of text.slice(0, maxCustomLength).split(",")) {
    const word = raw.trim().replace(/\s+/g, " ");
    if (word.length < 1 || word.length > 32 || seen.has(word.toLowerCase())) continue;
    seen.add(word.toLowerCase());
    words.push(word);
  }
  return words;
}

export function settingsProblem(settings: SketchSettings): string | null {
  if (settings.customOnly && parseCustomWords(settings.customWords).length < minCustomWords) {
    return `Add at least ${minCustomWords} custom words, or untick custom words only`;
  }
  return null;
}

export function wordPool(settings: SketchSettings): string[] {
  const custom = parseCustomWords(settings.customWords);
  if (settings.customOnly && custom.length >= minCustomWords) return custom;
  return [...new Set([...wordList, ...custom])];
}

function pickFrom<T>(list: readonly T[], value: unknown, fallback: T): T {
  return list.includes(value as T) ? (value as T) : fallback;
}

/** Settings as sent by a client, made safe. */
export function cleanSettings(input: unknown): SketchSettings {
  const s = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  const d = defaultSketchSettings;
  return {
    drawTime: pickFrom(sketchChoices.drawTime, s.drawTime, d.drawTime),
    rounds: pickFrom(sketchChoices.rounds, s.rounds, d.rounds),
    mode: pickFrom(["normal", "hidden"] as const, s.mode, d.mode),
    wordCount: pickFrom(sketchChoices.wordCount, s.wordCount, d.wordCount),
    hints: pickFrom(sketchChoices.hints, s.hints, d.hints),
    customWords: typeof s.customWords === "string" ? s.customWords.slice(0, maxCustomLength) : "",
    customOnly: s.customOnly === true,
  };
}

function shuffle<T>(list: T[], rand: Random): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const isLetter = (ch: string) => /[\p{L}\p{N}]/u.test(ch);

function letterIndexes(word: string): number[] {
  return [...word].flatMap((ch, i) => (isLetter(ch) ? [i] : []));
}

/** Hints never give the whole word away: at most all letters but one. */
export function hintTotal(word: string, hints: number): number {
  return Math.max(0, Math.min(hints, letterIndexes(word).length - 1));
}

export function drawerOf(game: SketchGame): string {
  return game.order[game.turn];
}

export function startSketch(settings: SketchSettings, playerIds: string[], now: number, rand: Random = Math.random): SketchGame {
  const game: SketchGame = {
    settings,
    pool: wordPool(settings),
    used: [],
    round: 1,
    order: playerIds.slice(),
    turn: 0,
    turnId: 0,
    phase: "choosing",
    startedAt: now,
    endsAt: now,
    choices: [],
    word: "",
    hintOrder: [],
    hintsShown: 0,
    strokes: [],
    scores: Object.fromEntries(playerIds.map((id) => [id, 0])),
    guessed: [],
    gained: {},
  };
  beginTurn(game, now, rand);
  return game;
}

function beginTurn(game: SketchGame, now: number, rand: Random) {
  let fresh = game.pool.filter((w) => !game.used.includes(w));
  if (fresh.length < game.settings.wordCount) {
    game.used = [];
    fresh = game.pool;
  }
  game.turnId += 1;
  game.choices = shuffle(fresh, rand).slice(0, game.settings.wordCount);
  game.word = "";
  game.strokes = [];
  game.guessed = [];
  game.gained = {};
  game.hintOrder = [];
  game.hintsShown = 0;
  game.phase = "choosing";
  game.startedAt = now;
  game.endsAt = now + chooseSeconds * 1000;
  if (game.choices.length === 1) chooseWord(game, 0, now, rand);
}

export function chooseWord(game: SketchGame, index: number, now: number, rand: Random = Math.random): boolean {
  if (game.phase !== "choosing") return false;
  const word = game.choices[index];
  if (word === undefined) return false;
  game.word = word;
  game.used.push(word);
  game.hintOrder = shuffle(letterIndexes(word), rand);
  game.hintsShown = 0;
  game.phase = "drawing";
  game.startedAt = now;
  game.endsAt = now + game.settings.drawTime * 1000;
  return true;
}

function reveal(game: SketchGame, now: number) {
  game.phase = "reveal";
  game.startedAt = now;
  game.endsAt = now + revealSeconds * 1000;
}

const toTen = (n: number) => Math.round(n / 10) * 10;

/** Case, spaces and punctuation don’t matter: “Fire-truck!” is “fire truck”. */
export function normalizeGuess(text: string): string {
  return text.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

export function editDistance(a: string, b: string): number {
  const x = [...a];
  const y = [...b];
  let row = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i++) {
    const next = [i];
    for (let j = 1; j <= y.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[y.length];
}

/** Right, one letter off (two for long words), or wrong. */
export function checkGuess(word: string, text: string): GuessResult {
  const w = normalizeGuess(word);
  const g = normalizeGuess(text);
  if (!g) return "wrong";
  if (g === w) return "correct";
  const d = editDistance(w, g);
  if ((w.length >= 4 && d === 1) || (w.length >= 8 && d === 2)) return "close";
  return "wrong";
}

/** True when the text would give the word away. */
export function containsWord(word: string, text: string): boolean {
  const w = normalizeGuess(word);
  return w.length > 0 && normalizeGuess(text).includes(w);
}

/** Whether this player is guessing right now: not the drawer, not already right. */
export function isGuessing(game: SketchGame, playerId: string): boolean {
  return game.phase === "drawing" && playerId !== drawerOf(game) && !game.guessed.includes(playerId);
}

/**
 * A guess typed in the chat. Sooner is worth more; the drawer earns a share of every right guess.
 * The turn ends once everyone here has it. Null when this player isn’t guessing.
 */
export function guess(game: SketchGame, playerId: string, text: string, now: number, present: string[]): GuessResult | null {
  if (!isGuessing(game, playerId)) return null;
  const result = checkGuess(game.word, text);
  if (result !== "correct") return result;
  const total = game.settings.drawTime * 1000;
  const left = Math.max(0, Math.min(total, game.endsAt - now));
  const points = toTen(100 + (400 * left) / total);
  const drawerId = drawerOf(game);
  const guessers = Math.max(1, present.filter((id) => id !== drawerId).length);
  const drawerPoints = Math.max(10, toTen(points / (2 * guessers)));
  game.scores[playerId] = (game.scores[playerId] ?? 0) + points;
  game.scores[drawerId] = (game.scores[drawerId] ?? 0) + drawerPoints;
  game.gained[playerId] = points;
  game.gained[drawerId] = (game.gained[drawerId] ?? 0) + drawerPoints;
  if (game.guessed.length === 0) game.endsAt = Math.min(game.endsAt, now + cutAfterFirstGuess(game.settings.drawTime));
  game.guessed.push(playerId);
  if (everyoneGuessed(game, present)) reveal(game, now);
  return "correct";
}

/** As skribbl: once someone has it, the rest get 40% of the draw time, at most 90 s (80 s → 32 s, 240 s → 90 s). */
export function cutAfterFirstGuess(drawTime: number): number {
  return Math.min(90, Math.round(drawTime * 0.4)) * 1000;
}

function everyoneGuessed(game: SketchGame, present: string[]): boolean {
  const drawerId = drawerOf(game);
  const guessers = present.filter((id) => id !== drawerId);
  return guessers.length > 0 && guessers.every((id) => game.guessed.includes(id));
}

/** Next drawer, skipping anyone who has left; a new round takes whoever is here now. */
export function nextTurn(game: SketchGame, connected: string[], now: number, rand: Random = Math.random): boolean {
  for (;;) {
    game.turn += 1;
    if (game.turn >= game.order.length) {
      game.round += 1;
      if (game.round > game.settings.rounds || connected.length === 0) {
        game.round = game.settings.rounds;
        game.turn = Math.max(0, game.order.length - 1);
        game.phase = "over";
        game.endsAt = now;
        return true;
      }
      game.order = connected.slice();
      game.turn = 0;
      for (const id of connected) game.scores[id] ??= 0;
    }
    if (connected.includes(drawerOf(game))) {
      beginTurn(game, now, rand);
      return true;
    }
  }
}

export function tick(game: SketchGame, now: number, connected: string[], rand: Random = Math.random): boolean {
  const drawerHere = connected.includes(drawerOf(game));
  switch (game.phase) {
    case "choosing":
      if (!drawerHere) return nextTurn(game, connected, now, rand);
      if (now >= game.endsAt) return chooseWord(game, 0, now, rand);
      return false;
    case "drawing": {
      if (!drawerHere || now >= game.endsAt || everyoneGuessed(game, connected)) {
        reveal(game, now);
        return true;
      }
      if (game.settings.mode === "hidden") return false;
      const total = hintTotal(game.word, game.settings.hints);
      const elapsed = now - game.startedAt;
      const span = game.settings.drawTime * 1000;
      let due = 0;
      for (let k = 1; k <= total; k++) if (elapsed >= (span * k) / (total + 1)) due = k;
      if (due > game.hintsShown) {
        game.hintsShown = due;
        return true;
      }
      return false;
    }
    case "reveal":
      return now >= game.endsAt ? nextTurn(game, connected, now, rand) : false;
    case "over":
      return false;
  }
}

/** The word as the guessers see it: "_" for a hidden letter, spaces and dashes kept. */
export function hintFor(game: SketchGame): string | null {
  if (game.settings.mode === "hidden") return null;
  const shown = new Set(game.hintOrder.slice(0, game.hintsShown));
  return [...game.word].map((ch, i) => (isLetter(ch) && !shown.has(i) ? "_" : ch)).join("");
}

export function sketchView(game: SketchGame, viewerId: string | null): SketchView {
  const drawerId = drawerOf(game);
  const isDrawer = viewerId !== null && viewerId === drawerId;
  const knows = isDrawer || (viewerId !== null && game.guessed.includes(viewerId));
  const ended = game.phase === "reveal" || game.phase === "over";
  return {
    phase: game.phase,
    round: game.round,
    rounds: game.settings.rounds,
    drawerId,
    turnId: game.turnId,
    endsAt: game.endsAt,
    drawTime: game.settings.drawTime,
    mode: game.settings.mode,
    hint: game.phase === "drawing" ? hintFor(game) : null,
    word: ended || (knows && game.phase === "drawing") ? game.word : null,
    choices: isDrawer && game.phase === "choosing" ? game.choices : null,
    scores: game.scores,
    guessed: game.guessed,
    gained: game.gained,
  };
}

const maxStrokes = 3000;
const maxPoints = 6000;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

function cleanPoints(points: unknown): number[] | null {
  if (!Array.isArray(points) || points.length % 2 !== 0) return null;
  if (!points.every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  return (points as number[]).map(clamp01);
}

/** Applies a drawing step in place. Shared by the server and every client, so all copies agree. */
export function applyDraw(strokes: Stroke[], op: DrawOp): boolean {
  switch (op.op) {
    case "start": {
      const s = op.stroke;
      const points = cleanPoints(s?.points);
      if (!points || typeof s.id !== "string" || typeof s.color !== "string" || typeof s.size !== "number") return false;
      if (strokes.length >= maxStrokes || strokes.some((x) => x.id === s.id)) return false;
      strokes.push({ id: s.id, color: s.color.slice(0, 16), size: Math.min(0.1, Math.max(0.001, s.size)), points });
      return true;
    }
    case "points": {
      const stroke = strokes.find((s) => s.id === op.id);
      const points = cleanPoints(op.points);
      if (!stroke || !points || stroke.points.length + points.length > maxPoints) return false;
      stroke.points.push(...points);
      return true;
    }
    case "undo":
      return strokes.pop() !== undefined;
    case "clear": {
      const had = strokes.length > 0;
      strokes.length = 0;
      return had;
    }
    default:
      return false;
  }
}
