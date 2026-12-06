import { chainPhrases } from "./chain-phrases.ts";
import type { Ctx, GameRules, Seat } from "./types.ts";

export type ChainStart = "write" | "random";

export interface ChainSettings {
  /** Everyone writes the first line, or each book starts with a random one. */
  start: ChainStart;
  /** Pages each book gets from the players; 0 is once round the table. */
  steps: number;
  writeTime: number;
  drawTime: number;
  describeTime: number;
  /** Likes on the reveal count as points. */
  likes: boolean;
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

export const chainChoices = {
  steps: [0, ...range(3, 12)],
  writeTime: [20, 30, 45, 60, 90],
  drawTime: [30, 45, 60, 80, 100, 120, 150, 180],
  describeTime: [15, 20, 30, 45, 60, 90],
};

export const defaultChainSettings: ChainSettings = {
  start: "write",
  steps: 0,
  writeTime: 45,
  drawTime: 80,
  describeTime: 30,
  likes: true,
};

export const maxChainText = 80;
/** Room for a careful drawing at three decimals a point, and still small enough to send to everyone. */
export const maxChainStrokes = 400;
export const maxChainNumbers = 16000;
/** Late answers (a slow phone, the client’s own time-up send) still count this long after the timer. */
export const chainGrace = 2500;

export interface ChainStroke {
  color: string;
  size: number;
  points: number[];
}

export type ChainTaskKind = "write" | "draw" | "describe";

export interface ChainPage {
  kind: "text" | "drawing";
  /** Who made it; null for a random first line nobody wrote. */
  author: string | null;
  text?: string;
  strokes?: ChainStroke[];
  /** Time ran out, or they’d left: nothing here. */
  skipped: boolean;
  /** A random line given to someone who didn’t write one. */
  auto?: boolean;
  likes: string[];
}

export type ChainPhase = "play" | "reveal" | "over";

export interface ChainState {
  settings: ChainSettings;
  order: string[];
  names: Record<string, string>;
  books: ChainPage[][];
  /** 1 when each book starts on a random line, else 0. */
  first: number;
  /** Pages each book ends with. */
  total: number;
  phase: ChainPhase;
  step: number;
  endsAt: number;
  /** This step’s answers, by book. */
  pending: Record<number, ChainPage>;
  phrases: string[];
  book: number;
  shown: number;
}

export interface ChainPageView {
  author: string | null;
  kind: "text" | "drawing";
  text?: string;
  strokes?: ChainStroke[];
  skipped: boolean;
  auto: boolean;
  likes: number;
  liked: boolean;
}

export interface ChainTask {
  book: number;
  kind: ChainTaskKind;
  /** What you’re drawing or describing; null when you write the first line. */
  prompt: ChainPageView | null;
  done: boolean;
}

export interface ChainView {
  phase: ChainPhase;
  /** This step, counted from 1, of `steps`. */
  stepNumber: number;
  steps: number;
  stepKind: ChainTaskKind;
  endsAt: number;
  likesOn: boolean;
  names: Record<string, string>;
  /** Everyone’s progress this step. */
  progress: { id: string; done: boolean }[];
  task: ChainTask | null;
  reveal: {
    book: number;
    books: number;
    owner: string;
    pages: ChainPageView[];
    /** Pages in this book. */
    total: number;
  } | null;
  /** Likes each player got, when likes are on. */
  scores: Record<string, number> | null;
}

export type ChainMove =
  | { t: "submit"; text: string }
  | { t: "submit"; strokes: ChainStroke[] }
  | { t: "next" }
  | { t: "like"; book: number; page: number };

function pick<T>(list: readonly T[], value: unknown, fallback: T): T {
  return list.includes(value as T) ? (value as T) : fallback;
}

export function cleanChainSettings(raw: unknown): ChainSettings {
  const s = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const d = defaultChainSettings;
  return {
    start: pick(["write", "random"] as const, s.start, d.start),
    steps: pick(chainChoices.steps, s.steps, d.steps),
    writeTime: pick(chainChoices.writeTime, s.writeTime, d.writeTime),
    drawTime: pick(chainChoices.drawTime, s.drawTime, d.drawTime),
    describeTime: pick(chainChoices.describeTime, s.describeTime, d.describeTime),
    likes: typeof s.likes === "boolean" ? s.likes : d.likes,
  };
}

export function cleanChainText(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const text = raw.replace(/\s+/g, " ").trim().slice(0, maxChainText);
  return text.length ? text : null;
}

const colorPattern = /^#[0-9a-fA-F]{6}$/;
const round3 = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 1000) / 1000;

/** A drawing from a browser, made safe; null when it’s not one or too big. */
export function cleanChainStrokes(raw: unknown): ChainStroke[] | null {
  if (!Array.isArray(raw) || raw.length > maxChainStrokes) return null;
  let numbers = 0;
  const out: ChainStroke[] = [];
  for (const s of raw) {
    if (typeof s !== "object" || s === null) return null;
    const { color, size, points } = s as Record<string, unknown>;
    if (typeof color !== "string" || !colorPattern.test(color)) return null;
    if (typeof size !== "number" || !Number.isFinite(size)) return null;
    if (!Array.isArray(points) || points.length < 2 || points.length % 2 !== 0) return null;
    if (!points.every((n) => typeof n === "number" && Number.isFinite(n))) return null;
    numbers += points.length;
    if (numbers > maxChainNumbers) return null;
    out.push({ color, size: Math.min(0.1, Math.max(0.001, size)), points: (points as number[]).map(round3) });
  }
  return out;
}

function shuffle<T>(list: T[], rand: () => number): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function nextPhrase(state: ChainState, rand: () => number): string {
  if (state.phrases.length === 0) state.phrases = shuffle(chainPhrases, rand);
  return state.phrases.pop()!;
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Who holds book b at step s: books pass one seat on each step. */
export function holderOf(state: ChainState, book: number, step: number): string {
  return state.order[mod(book + step - state.first, state.order.length)];
}

export function bookOf(state: ChainState, playerId: string, step: number): number {
  const seat = state.order.indexOf(playerId);
  return seat < 0 ? -1 : mod(seat - step + state.first, state.order.length);
}

/** The last page someone made something on: what the next person works from. */
function lastReal(pages: ChainPage[]): ChainPage | null {
  for (let i = pages.length - 1; i >= 0; i--) if (!pages[i].skipped) return pages[i];
  return null;
}

/** Draw what was written, describe what was drawn; a skipped page passes on the one before it. */
export function taskKind(state: ChainState, book: number): ChainTaskKind {
  if (state.step === 0) return "write";
  const last = lastReal(state.books[book]);
  return !last || last.kind === "drawing" ? "describe" : "draw";
}

function stepKind(state: ChainState): ChainTaskKind {
  const kinds = state.books.map((_, b) => taskKind(state, b));
  return kinds.includes("draw") ? "draw" : kinds.includes("describe") ? "describe" : "write";
}

function startStep(state: ChainState, now: number) {
  const kind = stepKind(state);
  const seconds = kind === "write" ? state.settings.writeTime : kind === "draw" ? state.settings.drawTime : state.settings.describeTime;
  state.pending = {};
  state.endsAt = now + seconds * 1000;
}

function advance(state: ChainState, ctx: Ctx) {
  for (let b = 0; b < state.books.length; b++) {
    const author = holderOf(state, b, state.step);
    const kind = taskKind(state, b);
    const page: ChainPage =
      state.pending[b] ??
      (kind === "write"
        ? { kind: "text", author, text: nextPhrase(state, ctx.rand), skipped: false, auto: true, likes: [] }
        : { kind: kind === "draw" ? "drawing" : "text", author, skipped: true, likes: [] });
    state.books[b].push(page);
  }
  state.pending = {};
  state.step++;
  if (state.step >= state.total) {
    state.phase = "reveal";
    state.book = 0;
    state.shown = 1;
    state.endsAt = 0;
    return;
  }
  startStep(state, ctx.now);
}

function allPresentDone(state: ChainState, present: string[]): boolean {
  return state.books.every((_, b) => state.pending[b] !== undefined || !present.includes(holderOf(state, b, state.step)));
}

function pageView(page: ChainPage, viewerId: string | null): ChainPageView {
  return {
    author: page.author,
    kind: page.kind,
    text: page.text,
    strokes: page.strokes,
    skipped: page.skipped,
    auto: page.auto === true,
    likes: page.likes.length,
    liked: viewerId !== null && page.likes.includes(viewerId),
  };
}

export function chainScores(state: ChainState): Record<string, number> {
  const scores: Record<string, number> = Object.fromEntries(state.order.map((id) => [id, 0]));
  for (const book of state.books) for (const page of book) if (page.author && scores[page.author] !== undefined) scores[page.author] += page.likes.length;
  return scores;
}

export const chainRules: GameRules<ChainState, ChainSettings, ChainView> = {
  id: "chain",
  ready: true,
  minPlayers: 3,
  maxPlayers: 10,
  defaultSettings: defaultChainSettings,
  cleanSettings: cleanChainSettings,
  settingsProblem: () => null,

  start(settings: ChainSettings, players: Seat[], ctx: Ctx): ChainState {
    const order = shuffle(players.map((p) => p.id), ctx.rand);
    const first = settings.start === "random" ? 1 : 0;
    const state: ChainState = {
      settings,
      order,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      books: order.map(() => []),
      first,
      total: first + (settings.steps === 0 ? order.length : settings.steps),
      phase: "play",
      step: first,
      endsAt: 0,
      pending: {},
      phrases: [],
      book: 0,
      shown: 0,
    };
    if (first) for (const book of state.books) book.push({ kind: "text", author: null, text: nextPhrase(state, ctx.rand), skipped: false, likes: [] });
    startStep(state, ctx.now);
    return state;
  },

  move(state, playerId, raw, ctx) {
    if (typeof raw !== "object" || raw === null) return "That move makes no sense";
    const move = raw as Record<string, unknown>;

    if (move.t === "submit") {
      if (state.phase !== "play") return "Nothing to hand in now";
      if (!playerId) return "Join the game to play";
      const book = bookOf(state, playerId, state.step);
      if (book < 0) return "You’re not in this game";
      if (state.pending[book]) return "You’ve handed that in";
      if (ctx.now > state.endsAt + chainGrace) return "Time’s up";
      const kind = taskKind(state, book);
      if (kind === "draw") {
        const strokes = cleanChainStrokes(move.strokes);
        if (!strokes) return "That drawing didn’t come through";
        state.pending[book] = strokes.length
          ? { kind: "drawing", author: playerId, strokes, skipped: false, likes: [] }
          : { kind: "drawing", author: playerId, skipped: true, likes: [] };
      } else {
        const text = cleanChainText(move.text);
        if (!text) return kind === "write" ? "Write something first" : "Say what you see first";
        state.pending[book] = { kind: "text", author: playerId, text, skipped: false, likes: [] };
      }
      if (allPresentDone(state, ctx.present)) advance(state, ctx);
      return true;
    }

    if (move.t === "next") {
      if (state.phase !== "reveal") return false;
      const owner = state.order[state.book];
      if (!ctx.byHost && playerId !== owner && ctx.present.includes(owner)) return "The book’s owner moves it on";
      if (state.shown < state.books[state.book].length) state.shown++;
      else if (state.book + 1 < state.books.length) {
        state.book++;
        state.shown = 1;
      } else state.phase = "over";
      return true;
    }

    if (move.t === "like") {
      if (state.phase !== "reveal" || !state.settings.likes) return false;
      if (!playerId || !state.order.includes(playerId)) return "Join the game to like";
      const b = move.book;
      const p = move.page;
      if (typeof b !== "number" || typeof p !== "number" || !Number.isInteger(b) || !Number.isInteger(p)) return "No such page";
      if (b < 0 || b > state.book || p < 0) return "No such page";
      const pages = state.books[b];
      if (p >= (b === state.book ? state.shown : pages.length)) return "No such page";
      const page = pages[p];
      if (page.skipped || !page.author) return "Nothing to like there";
      if (page.author === playerId) return "That one’s yours";
      const at = page.likes.indexOf(playerId);
      if (at >= 0) page.likes.splice(at, 1);
      else page.likes.push(playerId);
      return true;
    }

    return "That move makes no sense";
  },

  tick(state, ctx) {
    if (state.phase !== "play") return false;
    if (ctx.now >= state.endsAt + chainGrace || allPresentDone(state, ctx.present)) {
      advance(state, ctx);
      return true;
    }
    return false;
  },

  view(state, viewerId) {
    const seated = viewerId !== null && state.order.includes(viewerId);
    const playing = state.phase === "play";
    let task: ChainTask | null = null;
    if (playing && seated) {
      const book = bookOf(state, viewerId!, state.step);
      const kind = taskKind(state, book);
      const last = kind === "write" ? null : lastReal(state.books[book]);
      task = { book, kind, prompt: last ? pageView({ ...last, likes: [] }, null) : null, done: state.pending[book] !== undefined };
    }
    return {
      phase: state.phase,
      stepNumber: Math.min(state.step, state.total - 1) - state.first + 1,
      steps: state.total - state.first,
      stepKind: playing ? stepKind(state) : "write",
      endsAt: state.endsAt,
      likesOn: state.settings.likes,
      names: state.names,
      progress: playing ? state.order.map((id) => ({ id, done: state.pending[bookOf(state, id, state.step)] !== undefined })) : [],
      task,
      reveal:
        state.phase === "reveal"
          ? {
              book: state.book,
              books: state.books.length,
              owner: state.order[state.book],
              pages: state.books[state.book].slice(0, state.shown).map((p) => pageView(p, viewerId)),
              total: state.books[state.book].length,
            }
          : null,
      scores: state.settings.likes ? chainScores(state) : null,
    };
  },
};
