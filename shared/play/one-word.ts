import type { Ctx, GameRules, MoveCtx, Seat } from "./types.ts";
import { oneWordWords } from "./one-word-words.ts";

export interface OneWordSettings {
  clueTime: number;
  guessTime: number;
}

export const oneWordChoices = {
  clueTime: [30, 45, 60, 90, 120],
  guessTime: [20, 30, 45, 60, 90],
};

export const oneWordDefaults: OneWordSettings = { clueTime: 60, guessTime: 45 };

export const deckSize = 13;
export const revealSeconds = 12;
export const maxClueLength = 24;

export type OneWordPhase = "clues" | "guess" | "reveal" | "over";
/** What happened to each card of the deck. */
export type CardResult = "won" | "wrong" | "passed" | "burned";
export type Outcome = "right" | "wrong" | "pass" | "timeout" | "left";
export type Removed = "match" | "word";

export interface Clue {
  playerId: string;
  text: string;
  removed: Removed | null;
}

export interface LogEntry {
  card: number;
  word: string;
  guesserId: string;
  outcome: Outcome;
  guess: string | null;
}

export interface OneWordState {
  settings: OneWordSettings;
  seats: Seat[];
  deck: string[];
  card: number;
  results: (CardResult | null)[];
  guesser: number;
  phase: OneWordPhase;
  endsAt: number;
  /** Clues typed this card, by player. */
  typed: Record<string, string>;
  /** The clues once judged, in seat order. */
  clues: Clue[];
  guess: string | null;
  outcome: Outcome | null;
  log: LogEntry[];
}

export interface OneWordView {
  phase: OneWordPhase;
  deckSize: number;
  card: number;
  results: (CardResult | null)[];
  score: number;
  guesserId: string;
  endsAt: number;
  clueTime: number;
  guessTime: number;
  /** guesser, clue (writes a clue) or watch (a screen, or someone not in this game). */
  role: "guesser" | "clue" | "watch";
  /** The secret word, for clue-givers, and for everyone once the card is over. */
  word: string | null;
  clueGivers: string[];
  /** Who has sent a clue this card. */
  cluesIn: string[];
  myClue: string | null;
  /** The guesser (and a screen) see only the clues left; clue-givers see the removed ones too. */
  clues: Clue[];
  guess: string | null;
  outcome: Outcome | null;
  log: LogEntry[];
  rating: string | null;
}

// ——— Words: folding, stems, matches ———

/** Lower case, no accents, letters and digits only. */
export function fold(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

const suffixes = ["ations", "ation", "ments", "ment", "ness", "ings", "ing", "ers", "ies", "er", "ed", "es", "ly", "s", "y", "e"];

/** A rough stem, so “bakers”, “baking” and “bake” land together. */
export function stem(word: string): string {
  let w = fold(word);
  for (let pass = 0; pass < 2; pass++) {
    const suffix = suffixes.find((s) => w.endsWith(s) && w.length - s.length >= 3);
    if (!suffix) break;
    w = w.slice(0, -suffix.length);
    if (w.length >= 4 && w[w.length - 1] === w[w.length - 2] && !/[aeiouy]/.test(w[w.length - 1])) w = w.slice(0, -1);
  }
  return w;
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

/** Two clues the same or nearly: case, accents, plurals, word families, a typo in a long word. */
export function sameClue(a: string, b: string): boolean {
  const fa = fold(a);
  const fb = fold(b);
  if (!fa || !fb) return false;
  if (fa === fb) return true;
  if (stem(fa) === stem(fb)) return true;
  return Math.min(fa.length, fb.length) >= 8 && editDistance(fa, fb) <= 1;
}

/** A clue that says the secret word, part of it, or a form of it. */
export function givesAway(clue: string, word: string): boolean {
  const c = fold(clue);
  const w = fold(word);
  if (!c || !w) return false;
  if (c.includes(w)) return true;
  const cs = stem(c);
  if (cs === stem(w)) return true;
  if (cs.length >= 4 && w.includes(cs)) return true;
  const bare = [c, c.replace(/s$/, ""), c.replace(/(es|er)$/, "")];
  if (bare.some((b) => b.length >= 4 && w.includes(b))) return true;
  const parts = word.split(/[\s-]+/).map(fold).filter((p) => p.length >= 3);
  if (parts.length > 1 && parts.some((p) => c.includes(p) || cs === stem(p))) return true;
  return w.length >= 4 && editDistance(c, w) <= (w.length >= 8 ? 2 : 1);
}

/** Removes clues that say the word, then clues that match another clue. */
export function judgeClues(typed: { playerId: string; text: string }[], word: string): Clue[] {
  return typed.map((clue) => {
    if (givesAway(clue.text, word)) return { ...clue, removed: "word" as const };
    const matched = typed.some((other) => other.playerId !== clue.playerId && sameClue(other.text, clue.text));
    return { ...clue, removed: matched ? ("match" as const) : null };
  });
}

const articles = new Set(["a", "an", "the"]);

/** Right, or close enough: plurals and a letter off (two in a long word) count. */
export function guessIsRight(word: string, guess: string): boolean {
  const tokens = guess.trim().split(/\s+/);
  if (tokens.length > 1 && articles.has(tokens[0].toLowerCase())) tokens.shift();
  const g = fold(tokens.join(" "));
  const w = fold(word);
  if (!g) return false;
  if (g === w || stem(g) === stem(w)) return true;
  const d = editDistance(w, g);
  return (w.length >= 4 && d <= 1) || (w.length >= 8 && d <= 2);
}

/** A clue as typed, made tidy; an error when it isn’t one word. */
export function cleanClue(raw: unknown): string | { error: string } {
  if (typeof raw !== "string") return { error: "Type a clue" };
  const text = raw.trim().replace(/\s+/g, " ");
  if (!text) return { error: "Type a clue" };
  if (text.includes(" ")) return { error: "One word only" };
  if ([...text].length > maxClueLength) return { error: "That’s a long word. Try a shorter one" };
  if (!fold(text)) return { error: "Use letters or numbers" };
  return text;
}

export function ratingFor(score: number): string {
  if (score >= 13) return "Thirteen of thirteen. Flawless";
  if (score >= 11) return "Mind readers, all of you";
  if (score >= 9) return "A proper team";
  if (score >= 7) return "Solid. There’s more in you";
  if (score >= 4) return "Warming up. Go again";
  return "Rough one. Shake it off and go again";
}

// ——— The game ———

function pick<T>(list: readonly T[], value: unknown, fallback: T): T {
  return list.includes(value as T) ? (value as T) : fallback;
}

function shuffle<T>(list: readonly T[], rand: () => number): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function scoreOf(state: Pick<OneWordState, "results">): number {
  return state.results.filter((r) => r === "won").length;
}

function guesserId(state: OneWordState): string {
  return state.seats[state.guesser].id;
}

function clueGivers(state: OneWordState): string[] {
  const g = guesserId(state);
  return state.seats.map((s) => s.id).filter((id) => id !== g);
}

function present(state: OneWordState, ctx: Ctx): string[] {
  return state.seats.map((s) => s.id).filter((id) => ctx.present.includes(id));
}

function typedInOrder(state: OneWordState) {
  return state.seats.filter((s) => state.typed[s.id] !== undefined).map((s) => ({ playerId: s.id, text: state.typed[s.id] }));
}

function beginClues(state: OneWordState, now: number) {
  state.phase = "clues";
  state.endsAt = now + state.settings.clueTime * 1000;
  state.typed = {};
  state.clues = [];
  state.guess = null;
  state.outcome = null;
}

function toGuess(state: OneWordState, now: number) {
  state.clues = judgeClues(typedInOrder(state), state.deck[state.card]);
  state.phase = "guess";
  state.endsAt = now + state.settings.guessTime * 1000;
}

function resolve(state: OneWordState, outcome: Outcome, guess: string | null, now: number) {
  if (state.phase === "clues") state.clues = judgeClues(typedInOrder(state), state.deck[state.card]);
  state.outcome = outcome;
  state.guess = guess;
  state.results[state.card] = outcome === "right" ? "won" : outcome === "wrong" ? "wrong" : "passed";
  if (outcome === "wrong" && state.card + 1 < deckSize) state.results[state.card + 1] = "burned";
  state.log.push({ card: state.card, word: state.deck[state.card], guesserId: guesserId(state), outcome, guess });
  state.phase = "reveal";
  state.endsAt = now + revealSeconds * 1000;
}

function nextCard(state: OneWordState, ctx: Ctx) {
  const next = state.results.findIndex((r) => r === null);
  if (next < 0) {
    state.phase = "over";
    state.endsAt = 0;
    return;
  }
  state.card = next;
  const here = present(state, ctx);
  for (let step = 1; step <= state.seats.length; step++) {
    const i = (state.guesser + step) % state.seats.length;
    if (here.length === 0 || here.includes(state.seats[i].id)) {
      state.guesser = i;
      break;
    }
  }
  beginClues(state, ctx.now);
}

function cluesDone(state: OneWordState, ctx: Ctx): boolean {
  return clueGivers(state).every((id) => !ctx.present.includes(id) || state.typed[id] !== undefined);
}

export const oneWordRules: GameRules<OneWordState, OneWordSettings, OneWordView> = {
  id: "one-word",
  ready: true,
  minPlayers: 3,
  maxPlayers: 10,
  defaultSettings: oneWordDefaults,

  cleanSettings(raw) {
    const s = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
    return {
      clueTime: pick(oneWordChoices.clueTime, s.clueTime, oneWordDefaults.clueTime),
      guessTime: pick(oneWordChoices.guessTime, s.guessTime, oneWordDefaults.guessTime),
    };
  },

  settingsProblem: () => null,

  start(settings, players, ctx) {
    const seats = players.map((p) => ({ id: p.id, name: p.name }));
    const state: OneWordState = {
      settings,
      seats,
      deck: shuffle(oneWordWords, ctx.rand).slice(0, deckSize),
      card: 0,
      results: Array.from({ length: deckSize }, () => null),
      guesser: Math.floor(ctx.rand() * seats.length) % Math.max(1, seats.length),
      phase: "clues",
      endsAt: 0,
      typed: {},
      clues: [],
      guess: null,
      outcome: null,
      log: [],
    };
    beginClues(state, ctx.now);
    return state;
  },

  move(state, playerId, raw, ctx: MoveCtx) {
    const move = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
    const seated = playerId !== null && state.seats.some((s) => s.id === playerId);

    switch (move.type) {
      case "clue": {
        if (state.phase !== "clues") return "The clues are in already";
        if (!seated || playerId === guesserId(state)) return "You’re not writing a clue this card";
        const clue = cleanClue(move.text);
        if (typeof clue !== "string") return clue.error;
        state.typed[playerId!] = clue;
        if (cluesDone(state, ctx)) toGuess(state, ctx.now);
        return true;
      }
      case "unclue": {
        if (state.phase !== "clues" || !seated || state.typed[playerId!] === undefined) return false;
        delete state.typed[playerId!];
        return true;
      }
      case "guess": {
        if (state.phase !== "guess") return "It’s not time to guess";
        if (playerId !== guesserId(state)) return "Only the guesser can guess";
        if (typeof move.text !== "string" || !fold(move.text)) return "Type a guess";
        const text = move.text.trim().replace(/\s+/g, " ").slice(0, 40);
        resolve(state, guessIsRight(state.deck[state.card], text) ? "right" : "wrong", text, ctx.now);
        return true;
      }
      case "pass": {
        if (state.phase !== "guess") return "It’s not time to guess";
        if (playerId !== guesserId(state)) return "Only the guesser can pass";
        resolve(state, "pass", null, ctx.now);
        return true;
      }
      case "next": {
        if (!ctx.byHost) return "The host moves on";
        if (state.phase !== "reveal") return false;
        nextCard(state, ctx);
        return true;
      }
      default:
        return "Unknown move";
    }
  },

  tick(state, ctx) {
    if (state.phase === "over") return false;
    if (present(state, ctx).length < 2) {
      state.phase = "over";
      state.endsAt = 0;
      return true;
    }
    const guesserHere = ctx.present.includes(guesserId(state));
    if (state.phase === "clues") {
      if (!guesserHere) {
        resolve(state, "left", null, ctx.now);
        return true;
      }
      if (ctx.now >= state.endsAt || cluesDone(state, ctx)) {
        toGuess(state, ctx.now);
        return true;
      }
      return false;
    }
    if (state.phase === "guess") {
      if (!guesserHere) {
        resolve(state, "left", null, ctx.now);
        return true;
      }
      if (ctx.now >= state.endsAt) {
        resolve(state, "timeout", null, ctx.now);
        return true;
      }
      return false;
    }
    if (state.phase === "reveal" && ctx.now >= state.endsAt) {
      nextCard(state, ctx);
      return true;
    }
    return false;
  },

  view(state, viewerId) {
    const guesser = guesserId(state);
    const seated = viewerId !== null && state.seats.some((s) => s.id === viewerId);
    const role = viewerId === guesser ? "guesser" : seated ? "clue" : "watch";
    const open = state.phase === "reveal" || state.phase === "over";
    const clues = open || role === "clue" ? state.clues : state.phase === "guess" ? state.clues.filter((c) => c.removed === null) : [];
    const score = scoreOf(state);
    return {
      phase: state.phase,
      deckSize,
      card: state.card,
      results: state.results.slice(),
      score,
      guesserId: guesser,
      endsAt: state.endsAt,
      clueTime: state.settings.clueTime,
      guessTime: state.settings.guessTime,
      role,
      word: open || role === "clue" ? state.deck[state.card] : null,
      clueGivers: clueGivers(state),
      cluesIn: Object.keys(state.typed),
      myClue: viewerId !== null && state.phase === "clues" ? (state.typed[viewerId] ?? null) : null,
      clues: clues.map((c) => ({ ...c })),
      guess: open ? state.guess : null,
      outcome: open ? state.outcome : null,
      log: state.phase === "over" ? state.log.map((l) => ({ ...l })) : [],
      rating: state.phase === "over" ? ratingFor(score) : null,
    };
  },
};
