import { shuffled } from "./race.ts";
import type { Ctx, GameRules, Seat } from "./types.ts";
import { whoQuestions, type WhoQuestion } from "./who-questions.ts";
import { cleanWhoSettings, defaultWhoSettings, whoMaxAnswer, type WhoSettings } from "./who-settings.ts";

export { cleanWhoSettings, defaultWhoSettings, type WhoSettings } from "./who-settings.ts";

/** Time to answer, per question each. */
export const whoAnswerMsEach = 45_000;
/** A reveal moves on by itself after this, if the host doesn’t. */
export const whoRevealMs = 60_000;
/** Guess this fast for the bonus point. */
export const whoQuickMs = 5000;
export const whoPoints = { right: 2, quick: 1, fooled: 1 };

export type WhoPhase = "answer" | "guess" | "reveal" | "over";

interface Slot {
  q: WhoQuestion;
  answer: string | null;
}

interface Player {
  id: string;
  score: number;
  /** Right guesses. */
  right: number;
  /** Guessers fooled by your answers. */
  fooled: number;
  left: boolean;
}

interface Reveal {
  author: string;
  text: string;
  number: boolean;
  answer: string;
}

export interface WhoGuess {
  by: string;
  pick: string;
  points: number;
}

export interface WhoResult {
  author: string;
  guesses: WhoGuess[];
  authorPoints: number;
}

export interface WhoState {
  settings: WhoSettings;
  phase: WhoPhase;
  players: Player[];
  slots: Record<string, Slot[]>;
  swapped: string[];
  /** Questions nobody has, for swaps. */
  pool: WhoQuestion[];
  reveals: Reveal[];
  index: number;
  guesses: Record<string, { pick: string; at: number }>;
  stepAt: number;
  endsAt: number;
  result: WhoResult | null;
}

export interface WhoPlayerView {
  id: string;
  score: number;
  right: number;
  fooled: number;
  left: boolean;
  /** Answered all their questions. */
  done: boolean;
}

export interface WhoMySlot {
  text: string;
  number: boolean;
  answer: string | null;
}

export interface WhoView {
  phase: WhoPhase;
  settings: Omit<WhoSettings, "custom"> & { customCount: number };
  players: WhoPlayerView[];
  endsAt: number;
  /** Answer phase: your questions, or null on a screen without a seat. */
  mine: WhoMySlot[] | null;
  canSwap: boolean;
  /** Guess and reveal: the answer on show. */
  shown: { key: string; index: number; total: number; text: string; number: boolean; answer: string } | null;
  /** This answer is yours (only ever true for its author before the reveal). */
  yours: boolean;
  myGuess: string | null;
  guessed: number;
  guessers: number;
  result: WhoResult | null;
}

export type WhoMove =
  | { t: "answer"; slot: number; text: string }
  | { t: "swap"; slot: number }
  | { t: "guess"; pick: string }
  | { t: "next" };

/** A clean answer, or a string saying what’s wrong. */
export function cleanAnswer(raw: unknown, number: boolean): string | { problem: string } {
  if (typeof raw !== "string") return { problem: "Type an answer" };
  const text = raw.normalize("NFC").replace(/\s+/g, " ").trim().slice(0, whoMaxAnswer);
  if (!text) return { problem: "Type an answer" };
  if (number && !/^\d{1,7}$/.test(text)) return { problem: "A whole number, please" };
  return text;
}

const present = (state: WhoState, ctx: { present: string[] }) => state.players.filter((p) => ctx.present.includes(p.id));
const allAnswered = (state: WhoState, id: string) => (state.slots[id] ?? []).every((s) => s.answer !== null);

/** Everyone’s answers in a random order, never the same author twice running when it can be helped. */
export function orderReveals(list: Reveal[], rand: () => number): Reveal[] {
  const left = shuffled(list, rand);
  const out: Reveal[] = [];
  while (left.length) {
    const prev = out.at(-1)?.author;
    const counts = new Map<string, number>();
    for (const r of left) counts.set(r.author, (counts.get(r.author) ?? 0) + 1);
    // An author with more than half of what’s left must go now, or they’d end up back to back.
    const [most, n] = [...counts].sort((x, y) => y[1] - x[1])[0];
    let i = most !== prev && n * 2 > left.length ? left.findIndex((r) => r.author === most) : left.findIndex((r) => r.author !== prev);
    if (i < 0) i = 0;
    out.push(...left.splice(i, 1));
  }
  return out;
}

function startGuessing(state: WhoState, ctx: Ctx) {
  const reveals: Reveal[] = [];
  for (const p of state.players) {
    for (const s of state.slots[p.id] ?? []) if (s.answer !== null) reveals.push({ author: p.id, text: s.q.text, number: !!s.q.number, answer: s.answer });
  }
  state.reveals = orderReveals(reveals, ctx.rand);
  state.index = -1;
  nextReveal(state, ctx);
}

function nextReveal(state: WhoState, ctx: Ctx) {
  state.index++;
  state.guesses = {};
  state.result = null;
  if (state.index >= state.reveals.length) {
    state.phase = "over";
    return;
  }
  state.phase = "guess";
  state.stepAt = ctx.now;
  state.endsAt = ctx.now + state.settings.guessTime * 1000;
}

function settle(state: WhoState, now: number) {
  const reveal = state.reveals[state.index];
  const author = state.players.find((p) => p.id === reveal.author);
  const guesses: WhoGuess[] = [];
  let fooled = 0;
  for (const [by, g] of Object.entries(state.guesses)) {
    const p = state.players.find((q) => q.id === by);
    if (!p) continue;
    let points = 0;
    if (g.pick === reveal.author) {
      points = whoPoints.right + (g.at - state.stepAt <= whoQuickMs ? whoPoints.quick : 0);
      p.right++;
    } else fooled++;
    p.score += points;
    guesses.push({ by, pick: g.pick, points });
  }
  const authorPoints = fooled * whoPoints.fooled;
  if (author) {
    author.score += authorPoints;
    author.fooled += fooled;
  }
  state.result = { author: reveal.author, guesses, authorPoints };
  state.phase = "reveal";
  state.endsAt = now + whoRevealMs;
}

/** Deals questions: the host’s own first, spread round, then the pack. */
function deal(settings: WhoSettings, ids: string[], rand: () => number) {
  const custom: WhoQuestion[] = settings.custom.map((text, i) => ({ id: `c${i}`, text }));
  const pack = whoQuestions.filter((x) => settings.pack === "everyday" || !x.personal);
  const deck = [...shuffled(custom, rand), ...shuffled(pack, rand)];
  const slots: Record<string, Slot[]> = {};
  for (const id of ids) slots[id] = [];
  for (let round = 0; round < settings.perPlayer; round++) {
    for (const id of shuffled(ids, rand)) {
      const next = deck.shift();
      if (next) slots[id].push({ q: next, answer: null });
    }
  }
  return { slots, pool: deck };
}

export const whoRules: GameRules<WhoState, WhoSettings, WhoView> = {
  id: "who",
  ready: true,
  minPlayers: 3,
  maxPlayers: 10,
  defaultSettings: defaultWhoSettings,
  cleanSettings: cleanWhoSettings,
  settingsProblem: () => null,

  start(settings, seats: Seat[], ctx) {
    const s = cleanWhoSettings(settings);
    const ids = seats.map((x) => x.id);
    const { slots, pool } = deal(s, ids, ctx.rand);
    return {
      settings: s,
      phase: "answer",
      players: ids.map((id) => ({ id, score: 0, right: 0, fooled: 0, left: false })),
      slots,
      swapped: [],
      pool,
      reveals: [],
      index: -1,
      guesses: {},
      stepAt: ctx.now,
      endsAt: ctx.now + s.perPlayer * whoAnswerMsEach,
      result: null,
    };
  },

  move(state, playerId, raw, ctx) {
    if (!raw || typeof raw !== "object") return "That move isn’t right";
    const move = raw as Record<string, unknown>;

    if (move.t === "next") {
      if (!ctx.byHost) return "Only the host moves on";
      if (state.phase === "answer") startGuessing(state, ctx);
      else if (state.phase === "reveal") nextReveal(state, ctx);
      else return false;
      return true;
    }

    if (playerId === null || !state.players.some((p) => p.id === playerId)) return false;

    if (move.t === "answer" || move.t === "swap") {
      if (state.phase !== "answer") return "Answering is over";
      const slots = state.slots[playerId] ?? [];
      const slot = typeof move.slot === "number" ? slots[move.slot] : undefined;
      if (!slot) return "That question isn’t yours";
      if (move.t === "swap") {
        if (state.swapped.includes(playerId)) return "You’ve used your swap";
        const fresh = state.pool.shift();
        if (!fresh) return "No more questions to swap in";
        state.pool.push(slot.q);
        slot.q = fresh;
        slot.answer = null;
        state.swapped.push(playerId);
        return true;
      }
      const answer = cleanAnswer(move.text, !!slot.q.number);
      if (typeof answer !== "string") return answer.problem;
      slot.answer = answer;
      return true;
    }

    if (move.t === "guess") {
      if (state.phase !== "guess") return false;
      const reveal = state.reveals[state.index];
      if (playerId === reveal.author) return "This one’s yours";
      if (state.guesses[playerId]) return false;
      if (typeof move.pick !== "string" || move.pick === playerId || !state.players.some((p) => p.id === move.pick)) return "Pick someone else";
      state.guesses[playerId] = { pick: move.pick, at: ctx.now };
      return true;
    }

    return "That move isn’t right";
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
    const here = present(state, ctx);
    if (here.length < 2) {
      state.phase = "over";
      return true;
    }

    if (state.phase === "answer") {
      if (ctx.now >= state.endsAt || here.every((p) => allAnswered(state, p.id))) {
        startGuessing(state, ctx);
        return true;
      }
      return changed;
    }

    if (state.phase === "guess") {
      const author = state.reveals[state.index].author;
      const waiting = here.filter((p) => p.id !== author && !state.guesses[p.id]);
      if (ctx.now >= state.endsAt || waiting.length === 0) {
        settle(state, ctx.now);
        return true;
      }
      return changed;
    }

    if (ctx.now >= state.endsAt) {
      nextReveal(state, ctx);
      return true;
    }
    return changed;
  },

  view(state, viewerId) {
    const reveal = state.reveals[state.index];
    const showing = (state.phase === "guess" || state.phase === "reveal") && reveal;
    const here = state.players.filter((p) => !p.left);
    const { custom, ...rest } = state.settings;
    return {
      phase: state.phase,
      settings: { ...rest, customCount: custom.length },
      players: state.players.map((p) => ({ id: p.id, score: p.score, right: p.right, fooled: p.fooled, left: p.left, done: allAnswered(state, p.id) })),
      endsAt: state.endsAt,
      mine:
        state.phase === "answer" && viewerId && state.slots[viewerId]
          ? state.slots[viewerId].map((s) => ({ text: s.q.text, number: !!s.q.number, answer: s.answer }))
          : null,
      canSwap: !!viewerId && !state.swapped.includes(viewerId) && state.pool.length > 0,
      shown: showing ? { key: `${state.index}`, index: state.index + 1, total: state.reveals.length, text: reveal.text, number: reveal.number, answer: reveal.answer } : null,
      yours: !!showing && viewerId === reveal.author,
      myGuess: viewerId ? (state.guesses[viewerId]?.pick ?? null) : null,
      guessed: state.phase === "guess" ? Object.keys(state.guesses).length : 0,
      guessers: showing ? here.filter((p) => p.id !== reveal.author).length : 0,
      result: state.phase === "reveal" ? state.result : null,
    };
  },
};

