import { fuseAlphabet, fuseChunks, fuseDictionary, fuseLetterPattern, type FuseDifficulty } from "./fuse-dictionary.ts";
import type { Ctx, GameRules, Seat } from "./types.ts";

export type { FuseDifficulty } from "./fuse-dictionary.ts";

/** “bomb”: one fuse burns across turns until it blows; “turn”: every turn lights a new one. */
export type FuseMode = "bomb" | "turn";

export interface FuseSettings {
  lives: number;
  /** The shortest a fuse can be, in seconds; it may burn up to `fuseSpread` longer. */
  minFuse: number;
  mode: FuseMode;
  difficulty: FuseDifficulty;
}

export const fuseChoices = {
  lives: [1, 2, 3, 4, 5],
  minFuse: [5, 10, 15, 20],
};

/** How much longer than the minimum a fuse may burn: a bomb 10–25 s, a turn 10–18 s. */
export const fuseSpread: Record<FuseMode, number> = { bomb: 15, turn: 8 };

export const defaultFuseSettings: FuseSettings = { lives: 3, minFuse: 10, mode: "bomb", difficulty: "normal" };

export const fuseMaxDraft = 30;
export const fuseCountdownMs = 3000;
export const fuseBoomMs = 2600;
const recentChunks = 12;

export type FusePhase = "ready" | "play" | "boom" | "over";

interface Player {
  id: string;
  lives: number;
  /** Letters used toward the bonus life. */
  letters: string[];
  words: number;
  /** The order they went out in, or null while still in. */
  outAt: number | null;
  left: boolean;
}

export interface FuseLogEntry {
  by: string;
  word: string;
  chunk: string;
}

export interface FuseState {
  settings: FuseSettings;
  phase: FusePhase;
  players: Player[];
  turn: string;
  chunk: string;
  draft: string;
  /** Server ms the bomb blows: never sent to anyone. */
  fuseAt: number;
  /** When the countdown or the boom pause ends. */
  phaseEndsAt: number;
  used: string[];
  /** Newest first. */
  log: FuseLogEntry[];
  miss: { by: string; word: string; reason: string; at: number } | null;
  boom: { by: string; chunk: string; out: boolean; at: number } | null;
  bonus: { by: string; at: number } | null;
  pastChunks: string[];
  outCount: number;
  turnStartedAt: number;
  winner: string | null;
}

export interface FusePlayerView {
  id: string;
  lives: number;
  out: boolean;
  left: boolean;
  words: number;
  /** Players outlasted: the score on the podium. */
  score: number;
}

export interface FuseView {
  phase: FusePhase;
  settings: FuseSettings;
  players: FusePlayerView[];
  turn: string;
  chunk: string;
  draft: string;
  phaseEndsAt: number;
  turnStartedAt: number;
  usedCount: number;
  log: FuseLogEntry[];
  miss: { by: string; word: string; reason: string; at: number } | null;
  boom: { by: string; chunk: string; out: boolean; at: number } | null;
  bonus: { by: string; at: number } | null;
  alphabet: string;
  /** Your letters toward a bonus life, or null on a screen without a seat. */
  myLetters: string[] | null;
  winner: string | null;
}

export type FuseMove = { t: "type"; text: string } | { t: "word"; word: string };

function oneOf<T>(list: readonly T[], value: unknown, fallback: T): T {
  return list.includes(value as T) ? (value as T) : fallback;
}

export function cleanFuseSettings(raw: unknown): FuseSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = defaultFuseSettings;
  return {
    lives: oneOf(fuseChoices.lives, r.lives, d.lives),
    minFuse: oneOf(fuseChoices.minFuse, r.minFuse, d.minFuse),
    mode: oneOf<FuseMode>(["bomb", "turn"], r.mode, d.mode),
    difficulty: oneOf<FuseDifficulty>(["easy", "normal", "hard"], r.difficulty, d.difficulty),
  };
}

/** Lowercased and trimmed, accented letters kept whole. */
export function normalizeWord(text: string): string {
  return text.normalize("NFC").trim().toLowerCase();
}

function fuseLength(s: FuseSettings, rand: () => number): number {
  return Math.round((s.minFuse + rand() * fuseSpread[s.mode]) * 1000);
}

function pickChunk(state: FuseState, rand: () => number): string {
  const all = fuseChunks(state.settings.difficulty);
  const fresh = all.filter((c) => !state.pastChunks.includes(c));
  const list = fresh.length ? fresh : all;
  const chunk = list[Math.floor(rand() * list.length)] ?? "an";
  state.pastChunks = [chunk, ...state.pastChunks].slice(0, recentChunks);
  return chunk;
}

const alive = (p: Player) => p.outAt === null;

/** The next player still in and here, after `from`, going round the circle. */
function nextAlive(state: FuseState, from: string, present: string[]): string | null {
  const i = state.players.findIndex((p) => p.id === from);
  for (let k = 1; k <= state.players.length; k++) {
    const p = state.players[(i + k) % state.players.length];
    if (alive(p) && present.includes(p.id)) return p.id;
  }
  return null;
}

function knockOut(state: FuseState, p: Player) {
  if (alive(p)) p.outAt = state.outCount++;
}

/** Ends the game when one (or nobody) is left standing. */
function checkOver(state: FuseState, present: string[]): boolean {
  const standing = state.players.filter((p) => alive(p) && present.includes(p.id));
  if (standing.length > 1) return false;
  // Anyone still in but gone goes out before the last one standing.
  for (const p of state.players) if (alive(p) && !present.includes(p.id)) knockOut(state, p);
  state.winner = standing[0]?.id ?? null;
  state.phase = "over";
  state.draft = "";
  return true;
}

function passTo(state: FuseState, id: string, ctx: Ctx, newFuse: boolean) {
  state.turn = id;
  state.draft = "";
  state.turnStartedAt = ctx.now;
  if (newFuse) state.fuseAt = ctx.now + fuseLength(state.settings, ctx.rand);
}

/** How many players this one outlasted. */
export function fuseScore(state: FuseState, id: string): number {
  const p = state.players.find((q) => q.id === id);
  if (!p) return 0;
  const outAt = p.outAt;
  if (outAt === null) return state.players.filter((q) => !alive(q)).length;
  return state.players.filter((q) => q.outAt !== null && q.outAt < outAt).length;
}

/** Why this word doesn’t pass the bomb, or null when it does. */
export function checkWord(state: FuseState, word: string): string | null {
  if (!word) return "Type a word first";
  if (!fuseLetterPattern.test(word)) return "Letters only";
  if (word.length < 3) return "Three letters or more";
  if (!word.includes(state.chunk)) return `It needs “${state.chunk.toUpperCase()}” in it`;
  if (state.used.includes(word)) return "Already used this game";
  if (!fuseDictionary().words.has(word)) return "Not in the word list";
  return null;
}

export const fuseRules: GameRules<FuseState, FuseSettings, FuseView> = {
  id: "fuse",
  ready: true,
  minPlayers: 2,
  maxPlayers: 10,
  defaultSettings: defaultFuseSettings,
  cleanSettings: cleanFuseSettings,
  settingsProblem: () => null,

  start(settings, seats: Seat[], ctx) {
    const s = cleanFuseSettings(settings);
    const order = seats.map((seat) => seat.id);
    const first = order[Math.floor(ctx.rand() * order.length)] ?? "";
    const state: FuseState = {
      settings: s,
      phase: "ready",
      players: order.map((id) => ({ id, lives: s.lives, letters: [], words: 0, outAt: null, left: false })),
      turn: first,
      chunk: "",
      draft: "",
      fuseAt: 0,
      phaseEndsAt: ctx.now + fuseCountdownMs,
      used: [],
      log: [],
      miss: null,
      boom: null,
      bonus: null,
      pastChunks: [],
      outCount: 0,
      turnStartedAt: ctx.now,
      winner: null,
    };
    state.chunk = pickChunk(state, ctx.rand);
    return state;
  },

  move(state, playerId, raw, ctx) {
    if (!raw || typeof raw !== "object") return "That move isn’t right";
    const move = raw as Record<string, unknown>;
    if (move.t !== "type" && move.t !== "word") return "That move isn’t right";
    const typing = move.t === "type";
    if (state.phase !== "play") return typing ? false : "Wait for the bomb";
    if (playerId === null || playerId !== state.turn) return typing ? false : "It isn’t your turn";

    if (typing) {
      if (typeof move.text !== "string") return false;
      const text = move.text.normalize("NFC").toLowerCase().replace(/[^\p{L}]/gu, "").slice(0, fuseMaxDraft);
      if (text === state.draft) return false;
      state.draft = text;
      return true;
    }

    if (typeof move.word !== "string") return "Type a word first";
    const word = normalizeWord(move.word).slice(0, 40);
    const problem = checkWord(state, word);
    if (problem) {
      state.miss = { by: playerId, word, reason: problem, at: ctx.now };
      state.draft = "";
      return true;
    }

    const me = state.players.find((p) => p.id === playerId);
    if (!me) return "You’re not in this game";
    state.used.push(word);
    state.log = [{ by: playerId, word, chunk: state.chunk }, ...state.log].slice(0, 30);
    state.miss = null;
    me.words++;
    for (const ch of word) if (fuseAlphabet.includes(ch) && !me.letters.includes(ch)) me.letters.push(ch);
    if ([...fuseAlphabet].every((ch) => me.letters.includes(ch))) {
      me.letters = [];
      if (me.lives < state.settings.lives) me.lives++;
      state.bonus = { by: playerId, at: ctx.now };
    }
    state.chunk = pickChunk(state, ctx.rand);
    const next = nextAlive(state, playerId, ctx.present) ?? playerId;
    passTo(state, next, ctx, state.settings.mode === "turn");
    return true;
  },

  tick(state, ctx) {
    if (state.phase === "over") return false;
    let changed = false;
    for (const p of state.players) {
      const gone = !ctx.present.includes(p.id);
      if (gone !== p.left) {
        p.left = gone;
        changed = true;
      }
    }

    if (state.phase === "ready") {
      if (checkOver(state, ctx.present)) return true;
      if (ctx.now < state.phaseEndsAt) return changed;
      state.phase = "play";
      const first = ctx.present.includes(state.turn) ? state.turn : nextAlive(state, state.turn, ctx.present);
      passTo(state, first ?? state.turn, ctx, true);
      return true;
    }

    if (state.phase === "boom") {
      if (checkOver(state, ctx.present)) return true;
      if (ctx.now < state.phaseEndsAt) return changed;
      const next = nextAlive(state, state.boom?.by ?? state.turn, ctx.present);
      if (!next) return checkOver(state, ctx.present) || changed;
      state.phase = "play";
      state.boom = null;
      state.chunk = pickChunk(state, ctx.rand);
      passTo(state, next, ctx, true);
      return true;
    }

    if (checkOver(state, ctx.present)) return true;
    const holder = state.players.find((p) => p.id === state.turn);
    if (!holder || !alive(holder) || !ctx.present.includes(holder.id)) {
      // They left holding the bomb: they’re out, and it moves on.
      if (holder) knockOut(state, holder);
      if (checkOver(state, ctx.present)) return true;
      const next = nextAlive(state, state.turn, ctx.present);
      if (next) passTo(state, next, ctx, state.settings.mode === "turn");
      return true;
    }
    if (ctx.now < state.fuseAt) return changed;

    holder.lives--;
    const out = holder.lives <= 0;
    if (out) knockOut(state, holder);
    state.boom = { by: holder.id, chunk: state.chunk, out, at: ctx.now };
    state.miss = null;
    state.draft = "";
    if (checkOver(state, ctx.present)) return true;
    state.phase = "boom";
    state.phaseEndsAt = ctx.now + fuseBoomMs;
    return true;
  },

  view(state, viewerId) {
    const me = viewerId ? state.players.find((p) => p.id === viewerId) : undefined;
    return {
      phase: state.phase,
      settings: state.settings,
      players: state.players.map((p) => ({ id: p.id, lives: p.lives, out: !alive(p), left: p.left, words: p.words, score: fuseScore(state, p.id) })),
      turn: state.turn,
      chunk: state.chunk,
      draft: state.draft,
      phaseEndsAt: state.phaseEndsAt,
      turnStartedAt: state.turnStartedAt,
      usedCount: state.used.length,
      log: state.log.slice(0, 12),
      miss: state.miss,
      boom: state.boom,
      bonus: state.bonus,
      alphabet: fuseAlphabet,
      myLetters: me ? [...me.letters] : null,
      winner: state.winner,
    };
  },
};
