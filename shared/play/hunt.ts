import { addClaim, hasClaimed, oneOf, openRace, raceSettled, rankClaims, shuffled, type Race } from "./race.ts";
import type { Ctx, GameRules, Seat } from "./types.ts";

export interface HuntSettings {
  calls: number;
  /** The last third of the calls are sums, like “7 + 38”. */
  sums: boolean;
}

export const huntChoices = { calls: [10, 15, 20] };
export const defaultHuntSettings: HuntSettings = { calls: 15, sums: true };

export const huntCountdownMs = 3000;
/** How long a call stays open when nobody finds it. */
export const huntCallMs = 20000;
/** How long the found number shows before the next call. */
export const huntShowMs = 2200;
/** A wrong tap freezes your board this long. */
export const huntFreezeMs = 1000;

const numbers = Array.from({ length: 100 }, (_, i) => i + 1);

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
  /** Each player’s own order of 1–100, reshuffled every call. */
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
  /** What to find: a number, or a sum from the late calls. */
  text: string;
  sum: boolean;
  /** Your board, 0 where a number has gone; null on a screen without a seat. */
  board: number[] | null;
  /** Your tap is in and waiting on the others. */
  claimed: boolean;
  frozenUntil: number;
  players: HuntPlayerView[];
  result: HuntResult | null;
  phaseEndsAt: number;
  /** The call from which calls are sums, 1-based, or null. */
  sumsFrom: number | null;
}

export type HuntMove = { t: "tap"; call: string; n: number; ms: number };

export function cleanHuntSettings(raw: unknown): HuntSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    calls: oneOf(huntChoices.calls, r.calls, defaultHuntSettings.calls),
    sums: typeof r.sums === "boolean" ? r.sums : defaultHuntSettings.sums,
  };
}

/** 0-based index of the first sum, or null without sums. */
export function firstSum(s: HuntSettings): number | null {
  return s.sums ? s.calls - Math.floor(s.calls / 3) : null;
}

const callKey = (state: HuntState) => `${state.index}`;

function isOver(state: HuntState, present: string[]): boolean {
  return state.players.filter((p) => present.includes(p.id)).length < 2;
}

function nextCall(state: HuntState, ctx: Ctx) {
  const left = numbers.filter((n) => !state.gone.includes(n));
  const target = left[Math.floor(ctx.rand() * left.length)] ?? 1;
  const from = firstSum(state.settings);
  state.target = target;
  if (from !== null && state.index >= from && target >= 2) {
    const a = 1 + Math.floor(ctx.rand() * (target - 1));
    state.text = `${a} + ${target - a}`;
  } else state.text = String(target);
  for (const p of state.players) state.boards[p.id] = shuffled(numbers, ctx.rand);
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

  start(settings, seats: Seat[], ctx) {
    return {
      settings: cleanHuntSettings(settings),
      phase: "ready",
      players: seats.map((s) => ({ id: s.id, score: 0, best: null, left: false })),
      index: 0,
      target: 0,
      text: "",
      gone: [],
      boards: Object.fromEntries(seats.map((s) => [s.id, shuffled(numbers, ctx.rand)])),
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
    const from = firstSum(state.settings);
    const showing = state.phase === "live" || state.phase === "found";
    return {
      phase: state.phase,
      settings: state.settings,
      call: Math.min(state.index + 1, state.settings.calls),
      callKey: callKey(state),
      text: showing ? state.text : "",
      sum: showing && state.text.includes("+"),
      board: board ? board.map((n) => (state.gone.includes(n) && n !== state.result?.n ? 0 : n)) : null,
      claimed: viewerId ? hasClaimed(state.race, viewerId) : false,
      frozenUntil: viewerId ? (state.frozen[viewerId] ?? 0) : 0,
      players: state.players.map((p) => ({ id: p.id, score: p.score, best: p.best, left: p.left })),
      result: state.phase === "found" || state.phase === "over" ? state.result : null,
      phaseEndsAt: state.phaseEndsAt,
      sumsFrom: from === null ? null : from + 1,
    };
  },
};
