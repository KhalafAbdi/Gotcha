import { oneOf, shuffled } from "./race.ts";
import type { GameRules, Seat } from "./types.ts";

/**
 * Ten: a clock starts on every phone at once, shows for a few seconds, then goes dark. Stop it as close to the
 * target as you can. Each phone times itself from the moment it started the clock (as the reaction games do); the
 * server only keeps that time honest against its own.
 */

export interface TenSettings {
  rounds: number;
  /** How long the clock shows before it goes dark, in ms of real time. */
  hideMs: number;
}

export const tenChoices = { rounds: [5, 8, 10], hideMs: [2000, 3000, 5000] };
export const defaultTenSettings: TenSettings = { rounds: 8, hideMs: 3000 };

/** The target and the round’s twist show for this long before the clock starts. */
export const tenReadyMs = 4000;
/** After the target (in real time), how long the clock keeps running for late stoppers. */
export const tenOverMs = 3000;
export const tenResultMs = 7000;
/** A phone’s time may be this much shorter than the server waited (the message took a while to arrive). */
export const tenSlackMs = 1000;
/** Points by place: closest, second, third, fourth. */
export const tenPoints = [5, 3, 2, 1];
/** Within this much of the target (on the clock) is spot on, worth a bonus. */
export const tenSpotOnMs = 100;
export const tenSpotOnBonus = 2;
/** A round’s target is at least this much longer (real time) than the clock shows. */
const minDarkMs = 2000;

export type TenKind = "ten" | "seven" | "fifteen" | "short" | "long" | "fast" | "double" | "slow" | "down";

export interface TenTwist {
  kind: TenKind;
  /** On the clock, in ms. */
  target: number;
  /** Clock ms per real ms. */
  speed: number;
  /** The clock counts down from the target to zero. */
  down: boolean;
}

export const tenTwists: Record<TenKind, TenTwist> = {
  ten: { kind: "ten", target: 10000, speed: 1, down: false },
  seven: { kind: "seven", target: 7000, speed: 1, down: false },
  fifteen: { kind: "fifteen", target: 15000, speed: 1, down: false },
  short: { kind: "short", target: 5000, speed: 1, down: false },
  long: { kind: "long", target: 20000, speed: 1, down: false },
  fast: { kind: "fast", target: 10000, speed: 1.5, down: false },
  double: { kind: "double", target: 10000, speed: 2, down: false },
  slow: { kind: "slow", target: 6000, speed: 0.5, down: false },
  down: { kind: "down", target: 10000, speed: 1, down: true },
};

/** Rounds between the first and the last (both plain ten) come from these. */
const middle: TenKind[] = ["seven", "fifteen", "short", "long", "fast", "double", "slow", "down"];

export const realMs = (t: TenTwist) => Math.round(t.target / t.speed);

export type TenPhase = "ready" | "run" | "result" | "over";

interface Player {
  id: string;
  score: number;
  /** Closest this game, on the clock. */
  best: { off: number; round: number; target: number } | null;
  spotOn: number;
  left: boolean;
}

interface Stop {
  id: string;
  /** Real ms the phone timed, cleaned. */
  ms: number;
  order: number;
}

export interface TenResult {
  id: string;
  /** Where the clock stood when they stopped, in ms (counting up), or null: never stopped. */
  clock: number | null;
  /** clock − target: negative is early. Null: never stopped. */
  off: number | null;
  place: number | null;
  points: number;
  spotOn: boolean;
}

export interface TenState {
  settings: TenSettings;
  phase: TenPhase;
  players: Player[];
  round: number;
  twists: TenKind[];
  /** Server time the clock started. */
  startedAt: number;
  stops: Stop[];
  phaseEndsAt: number;
  results: TenResult[];
}

export interface TenPlayerView {
  id: string;
  score: number;
  best: { off: number; round: number; target: number } | null;
  spotOn: number;
  left: boolean;
}

export interface TenView {
  phase: TenPhase;
  settings: TenSettings;
  /** 1-based. */
  round: number;
  roundKey: string;
  twist: TenTwist;
  /** Server time the clock started (run), for a phone that joins or reloads mid-round. */
  startedAt: number;
  players: TenPlayerView[];
  /** You stopped this round. Others’ stops stay hidden until the result. */
  stopped: boolean;
  results: TenResult[];
  phaseEndsAt: number;
}

/** `ms`: real time since this phone started the clock. */
export type TenMove = { t: "stop"; round: string; ms: number };

export function cleanTenSettings(raw: unknown): TenSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    rounds: oneOf(tenChoices.rounds, r.rounds, defaultTenSettings.rounds),
    hideMs: oneOf(tenChoices.hideMs, r.hideMs, defaultTenSettings.hideMs),
  };
}

/** First and last are plain ten; the rest are twists that stay dark long enough with this hide time. */
export function planTwists(settings: TenSettings, rand: () => number): TenKind[] {
  const fits = middle.filter((k) => realMs(tenTwists[k]) >= settings.hideMs + minDarkMs);
  const out: TenKind[] = ["ten"];
  let bag: TenKind[] = [];
  while (out.length < settings.rounds - 1) {
    if (bag.length === 0) bag = shuffled(fits, rand).filter((k, i) => i > 0 || k !== out[out.length - 1]);
    out.push(bag.shift() as TenKind);
  }
  if (settings.rounds > 1) out.push("ten");
  return out;
}

const roundKey = (state: TenState) => `${state.round}`;
const twistOf = (state: TenState) => tenTwists[state.twists[Math.min(state.round, state.twists.length - 1)]];

/**
 * A phone’s time, cleaned: never more than the server has waited (the phone started after the server did), and at
 * most `tenSlackMs` less.
 */
export function stopTime(startedAt: number, raw: unknown, now: number): number {
  const waited = Math.max(0, now - startedAt);
  const ms = typeof raw === "number" && Number.isFinite(raw) ? raw : waited;
  return Math.round(Math.min(waited, Math.max(waited - tenSlackMs, ms)));
}

function settle(state: TenState, now: number) {
  const t = twistOf(state);
  const timed = state.stops.map((s) => {
    const clock = Math.round((s.ms * t.speed) / 10) * 10;
    return { id: s.id, clock, off: clock - t.target, order: s.order };
  });
  // Closest first; on a tie, under beats over, then the same distance and side share a place.
  timed.sort((a, b) => Math.abs(a.off) - Math.abs(b.off) || a.off - b.off || a.order - b.order);
  const results: TenResult[] = timed.map((r) => {
    const first = timed.findIndex((q) => q.off === r.off);
    const spotOn = Math.abs(r.off) <= tenSpotOnMs;
    return { id: r.id, clock: r.clock, off: r.off, place: first + 1, points: (tenPoints[first] ?? 0) + (spotOn ? tenSpotOnBonus : 0), spotOn };
  });
  for (const p of state.players) {
    if (!results.some((r) => r.id === p.id)) results.push({ id: p.id, clock: null, off: null, place: null, points: 0, spotOn: false });
  }
  for (const r of results) {
    const p = state.players.find((q) => q.id === r.id);
    if (!p) continue;
    p.score += r.points;
    if (r.spotOn) p.spotOn++;
    if (r.off !== null && (p.best === null || Math.abs(r.off) < Math.abs(p.best.off))) p.best = { off: r.off, round: state.round + 1, target: t.target };
  }
  state.results = results;
  state.phase = "result";
  state.phaseEndsAt = now + tenResultMs;
}

function ready(state: TenState, now: number) {
  state.phase = "ready";
  state.stops = [];
  state.results = [];
  state.phaseEndsAt = now + tenReadyMs;
}

export const tenRules: GameRules<TenState, TenSettings, TenView> = {
  id: "ten",
  ready: true,
  minPlayers: 2,
  maxPlayers: 10,
  defaultSettings: defaultTenSettings,
  cleanSettings: cleanTenSettings,
  settingsProblem: () => null,

  start(settings, seats: Seat[], ctx) {
    const clean = cleanTenSettings(settings);
    const state: TenState = {
      settings: clean,
      phase: "ready",
      players: seats.map((s) => ({ id: s.id, score: 0, best: null, spotOn: 0, left: false })),
      round: 0,
      twists: planTwists(clean, ctx.rand),
      startedAt: 0,
      stops: [],
      phaseEndsAt: 0,
      results: [],
    };
    ready(state, ctx.now);
    return state;
  },

  move(state, playerId, raw, ctx) {
    if (!raw || typeof raw !== "object") return "That move isn’t right";
    const move = raw as Record<string, unknown>;
    if (move.t !== "stop") return "That move isn’t right";
    if (move.round !== roundKey(state) || state.phase !== "run") return false;
    if (playerId === null || !state.players.some((p) => p.id === playerId)) return false;
    if (state.stops.some((s) => s.id === playerId)) return false;
    state.stops.push({ id: playerId, ms: stopTime(state.startedAt, move.ms, ctx.now), order: state.stops.length });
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
    if (state.players.filter((p) => !p.left).length < 2) {
      state.phase = "over";
      return true;
    }

    switch (state.phase) {
      case "ready":
        if (ctx.now < state.phaseEndsAt) return changed;
        state.phase = "run";
        state.startedAt = ctx.now;
        state.phaseEndsAt = ctx.now + realMs(twistOf(state)) + tenOverMs;
        return true;

      case "run": {
        const waiting = state.players.filter((p) => !p.left && !state.stops.some((s) => s.id === p.id));
        if (waiting.length === 0 || ctx.now >= state.phaseEndsAt) {
          settle(state, ctx.now);
          return true;
        }
        return changed;
      }

      case "result":
        if (ctx.now < state.phaseEndsAt) return changed;
        state.round++;
        if (state.round >= state.settings.rounds) state.phase = "over";
        else ready(state, ctx.now);
        return true;
    }
    return changed;
  },

  view(state, viewerId) {
    return {
      phase: state.phase,
      settings: state.settings,
      round: Math.min(state.round + 1, state.settings.rounds),
      roundKey: roundKey(state),
      twist: twistOf(state),
      startedAt: state.phase === "run" ? state.startedAt : 0,
      players: state.players.map((p) => ({ id: p.id, score: p.score, best: p.best, spotOn: p.spotOn, left: p.left })),
      stopped: viewerId !== null && state.stops.some((s) => s.id === viewerId),
      results: state.phase === "result" || state.phase === "over" ? state.results : [],
      phaseEndsAt: state.phaseEndsAt,
    };
  },
};
