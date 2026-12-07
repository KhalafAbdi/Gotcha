import { addClaim, hasClaimed, oneOf, openRace, raceSettled, rankClaims, shuffled, type Race } from "./race.ts";
import type { Ctx, GameRules, Seat } from "./types.ts";

export type HuntOp = "add" | "sub" | "mul" | "div";
export const huntOps: HuntOp[] = ["add", "sub", "mul", "div"];
export const huntSymbols: Record<HuntOp, string> = { add: "+", sub: "−", mul: "×", div: "÷" };

export interface HuntSettings {
  /** The board holds the numbers 1 to this. */
  size: number;
  calls: number;
  /** The kinds of maths call. With any on, the last third of the calls are maths, like “7 + 38” or “6 × 7”. */
  add: boolean;
  sub: boolean;
  mul: boolean;
  div: boolean;
}

/** Square boards: 6 × 6, 8 × 8 and 10 × 10. Each holds more numbers than the most calls. */
export const huntChoices = { size: [36, 64, 100], calls: [10, 15, 20] };
export const defaultHuntSettings: HuntSettings = { size: 100, calls: 15, add: true, sub: true, mul: false, div: false };

export const huntCountdownMs = 3000;
/** How long a call stays open when nobody finds it. */
export const huntCallMs = 20000;
/** How long the found number shows before the next call. */
export const huntShowMs = 2200;
/** A wrong tap freezes your board this long. */
export const huntFreezeMs = 1000;

const numbersTo = (size: number) => Array.from({ length: size }, (_, i) => i + 1);

export type HuntPhase = "ready" | "live" | "found" | "over";

interface Player {
  id: string;
  score: number;
  /** Fastest find in ms, or null. */
  best: number | null;
  left: boolean;
}

export interface HuntResult {
  n: number;
  text: string;
  /** Who found it first, or null when the call ran out. */
  by: string | null;
  ms: number | null;
}

export interface HuntState {
  settings: HuntSettings;
  phase: HuntPhase;
  players: Player[];
  /** 0-based index of the current call. */
  index: number;
  target: number;
  text: string;
  gone: number[];
  /** Each player’s own order of 1 to the board size, reshuffled every call. */
  boards: Record<string, number[]>;
  race: Race;
  /** Server time each player’s board unfreezes. */
  frozen: Record<string, number>;
  callEndsAt: number;
  phaseEndsAt: number;
  result: HuntResult | null;
}

export interface HuntPlayerView {
  id: string;
  score: number;
  best: number | null;
  left: boolean;
}

export interface HuntView {
  phase: HuntPhase;
  settings: HuntSettings;
  /** 1-based number of the call, and a key that changes with each call. */
  call: number;
  callKey: string;
  /** What to find: a number, or maths from the late calls, like “6 × 7”. */
  text: string;
  maths: boolean;
  /** Your board, 0 where a number has gone; null on a screen without a seat. */
  board: number[] | null;
  /** Your tap is in and waiting on the others. */
  claimed: boolean;
  frozenUntil: number;
  players: HuntPlayerView[];
  result: HuntResult | null;
  phaseEndsAt: number;
  /** The call from which calls are maths, 1-based, or null. */
  mathsFrom: number | null;
}

export type HuntMove = { t: "tap"; call: string; n: number; ms: number };

export function cleanHuntSettings(raw: unknown): HuntSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const flag = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);
  const size = oneOf(huntChoices.size, r.size, defaultHuntSettings.size);
  const calls = Math.min(oneOf(huntChoices.calls, r.calls, defaultHuntSettings.calls), size);
  // Saved before the four kinds, { sums: true } meant addition only.
  if (!huntOps.some((op) => op in r) && typeof r.sums === "boolean") return { size, calls, add: r.sums, sub: false, mul: false, div: false };
  return {
    size,
    calls,
    add: flag(r.add, defaultHuntSettings.add),
    sub: flag(r.sub, defaultHuntSettings.sub),
    mul: flag(r.mul, defaultHuntSettings.mul),
    div: flag(r.div, defaultHuntSettings.div),
  };
}

export const hasMaths = (s: HuntSettings) => huntOps.some((op) => s[op]);

/** 0-based index of the first maths call, or null without maths. */
export function firstMaths(s: HuntSettings): number | null {
  return hasMaths(s) ? s.calls - Math.floor(s.calls / 3) : null;
}

/** The biggest factor in a × call and divisor in a ÷ call: the times tables. */
const maxFactor = 10;
/** The most a − call takes away. */
const maxTakeAway = 50;

const between = (lo: number, hi: number, rand: () => number) => lo + Math.floor(rand() * (hi - lo + 1));

function factorPairs(t: number): [number, number][] {
  const pairs: [number, number][] = [];
  for (let a = 2; a <= maxFactor; a++) if (t % a === 0 && t / a >= 2 && t / a <= maxFactor) pairs.push([a, t / a]);
  return pairs;
}

/** Can this kind make a call for t, with every number in it within 1–size? */
function canMake(op: HuntOp, t: number, size: number): boolean {
  if (op === "add") return t >= 2;
  if (op === "sub") return t <= size - 1;
  if (op === "div") return t * 2 <= size;
  return factorPairs(t).length > 0;
}

function mathsText(op: HuntOp, t: number, size: number, rand: () => number): string {
  const sym = huntSymbols[op];
  if (op === "add") {
    const a = between(1, t - 1, rand);
    return `${a} ${sym} ${t - a}`;
  }
  if (op === "sub") {
    const b = between(1, Math.min(size - t, maxTakeAway), rand);
    return `${t + b} ${sym} ${b}`;
  }
  if (op === "div") {
    const b = between(2, Math.min(maxFactor, Math.floor(size / t)), rand);
    return `${t * b} ${sym} ${b}`;
  }
  const pairs = factorPairs(t);
  const [a, b] = pairs[Math.floor(rand() * pairs.length)];
  return `${a} ${sym} ${b}`;
}

/** A maths call for one of the numbers left: a random kind that can make one, then a number it can make. */
export function pickMaths(s: HuntSettings, left: number[], rand: () => number): { target: number; text: string } | null {
  for (const op of shuffled(huntOps.filter((o) => s[o]), rand)) {
    const can = left.filter((t) => canMake(op, t, s.size));
    if (!can.length) continue;
    const target = can[Math.floor(rand() * can.length)];
    return { target, text: mathsText(op, target, s.size, rand) };
  }
  return null;
}

/** The number a call asks for, worked out from its text: “42”, “7 + 38”, “50 − 8”, “6 × 7” or “84 ÷ 2”. */
export function huntAnswer(text: string): number {
  const m = /^(\d+) ([+−×÷]) (\d+)$/.exec(text.trim());
  if (!m) return Number(text);
  const a = Number(m[1]);
  const b = Number(m[3]);
  return m[2] === "+" ? a + b : m[2] === "−" ? a - b : m[2] === "×" ? a * b : a / b;
}

const callKey = (state: HuntState) => `${state.index}`;

function isOver(state: HuntState, present: string[]): boolean {
  return state.players.filter((p) => present.includes(p.id)).length < 2;
}

function nextCall(state: HuntState, ctx: Ctx) {
  const all = numbersTo(state.settings.size);
  const left = all.filter((n) => !state.gone.includes(n));
  const from = firstMaths(state.settings);
  const maths = from !== null && state.index >= from ? pickMaths(state.settings, left, ctx.rand) : null;
  state.target = maths?.target ?? left[Math.floor(ctx.rand() * left.length)] ?? 1;
  state.text = maths?.text ?? String(state.target);
  for (const p of state.players) state.boards[p.id] = shuffled(all, ctx.rand);
  state.race = openRace(ctx.now);
  state.frozen = {};
  state.result = null;
  state.phase = "live";
  state.callEndsAt = ctx.now + huntCallMs;
}

function endCall(state: HuntState, by: string | null, ms: number | null, now: number) {
  if (by) {
    const p = state.players.find((q) => q.id === by);
    if (p) {
      p.score++;
      if (ms !== null && (p.best === null || ms < p.best)) p.best = ms;
    }
  }
  state.result = { n: state.target, text: state.text, by, ms };
  state.gone.push(state.target);
  state.phase = "found";
  state.phaseEndsAt = now + huntShowMs;
}

export const huntRules: GameRules<HuntState, HuntSettings, HuntView> = {
  id: "hunt",
  ready: true,
  minPlayers: 2,
  maxPlayers: 10,
  defaultSettings: defaultHuntSettings,
  cleanSettings: cleanHuntSettings,
  settingsProblem: () => null,

  start(raw, seats: Seat[], ctx) {
    const settings = cleanHuntSettings(raw);
    return {
      settings,
      phase: "ready",
      players: seats.map((s) => ({ id: s.id, score: 0, best: null, left: false })),
      index: 0,
      target: 0,
      text: "",
      gone: [],
      boards: Object.fromEntries(seats.map((s) => [s.id, shuffled(numbersTo(settings.size), ctx.rand)])),
      race: openRace(ctx.now),
      frozen: {},
      callEndsAt: 0,
      phaseEndsAt: ctx.now + huntCountdownMs,
      result: null,
    };
  },

  move(state, playerId, raw, ctx) {
    if (!raw || typeof raw !== "object") return "That move isn’t right";
    const move = raw as Record<string, unknown>;
    if (move.t !== "tap") return "That move isn’t right";
    if (state.phase !== "live" || move.call !== callKey(state)) return false;
    if (playerId === null || !state.players.some((p) => p.id === playerId)) return false;
    if ((state.frozen[playerId] ?? 0) > ctx.now || hasClaimed(state.race, playerId)) return false;
    if (move.n !== state.target) {
      state.frozen[playerId] = ctx.now + huntFreezeMs;
      return true;
    }
    return addClaim(state.race, playerId, move.ms, ctx.now);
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
    if (isOver(state, ctx.present)) {
      state.phase = "over";
      return true;
    }
    if (state.phase === "ready") {
      if (ctx.now < state.phaseEndsAt) return changed;
      nextCall(state, ctx);
      return true;
    }
    if (state.phase === "live") {
      if (raceSettled(state.race, ctx.now)) {
        const first = rankClaims(state.race)[0];
        endCall(state, first.id, first.ms, ctx.now);
        return true;
      }
      if (state.race.firstAt === null && ctx.now >= state.callEndsAt) {
        endCall(state, null, null, ctx.now);
        return true;
      }
      return changed;
    }
    // Found: show it, then the next call or the end.
    if (ctx.now < state.phaseEndsAt) return changed;
    state.index++;
    if (state.index >= state.settings.calls) state.phase = "over";
    else nextCall(state, ctx);
    return true;
  },

  view(state, viewerId) {
    const board = viewerId ? state.boards[viewerId] : undefined;
    const from = firstMaths(state.settings);
    const showing = state.phase === "live" || state.phase === "found";
    return {
      phase: state.phase,
      settings: state.settings,
      call: Math.min(state.index + 1, state.settings.calls),
      callKey: callKey(state),
      text: showing ? state.text : "",
      maths: showing && state.text !== String(state.target),
      board: board ? board.map((n) => (state.gone.includes(n) && n !== state.result?.n ? 0 : n)) : null,
      claimed: viewerId ? hasClaimed(state.race, viewerId) : false,
      frozenUntil: viewerId ? (state.frozen[viewerId] ?? 0) : 0,
      players: state.players.map((p) => ({ id: p.id, score: p.score, best: p.best, left: p.left })),
      result: state.phase === "found" || state.phase === "over" ? state.result : null,
      phaseEndsAt: state.phaseEndsAt,
      mathsFrom: from === null ? null : from + 1,
    };
  },
};
