import { addClaim, hasClaimed, oneOf, openRace, raceSettled, rankClaims, type Race } from "./race.ts";
import type { Ctx, GameRules, Seat } from "./types.ts";

/**
 * Clash: a colour word in a different ink. Tap the ink, or the word, or the colour of the shape around it, as the rule
 * says. Every device shows the same four buttons in the same order, so only reading the prompt decides who’s first.
 */

export const clashColors = ["yellow", "blue", "pink", "purple"] as const;
export type ClashColor = (typeof clashColors)[number];

export const clashShapes = ["circle", "square", "diamond", "hexagon"] as const;
export type ClashShape = (typeof clashShapes)[number];

/** ink: tap the colour the word is written in. word: tap what it says. shape: tap the colour of the shape. */
export type ClashRule = "ink" | "word" | "shape";

export interface ClashSettings {
  rounds: number;
  /** The rule changes every few rounds, announced with a countdown. Off: always the ink. */
  flips: boolean;
}

export const clashChoices = { rounds: [15, 20, 30] };
export const defaultClashSettings: ClashSettings = { rounds: 20, flips: true };

/** The rule shows, with a countdown, before the first round and every time it changes. */
export const clashRuleMs = 3500;
/** How long a prompt stays up when nobody gets it. */
export const clashRoundMs = 8000;
/** How long the answer shows before the next round. */
export const clashShowMs = 1800;
/** A wrong tap locks your buttons this long. */
export const clashFreezeMs = 1000;
/** With flips on, the rule holds for this many rounds. */
export const clashBlock = 5;
const ruleOrder: ClashRule[] = ["ink", "word", "shape"];

export type ClashPhase = "rule" | "live" | "shown" | "over";

export interface ClashPrompt {
  /** The colour the word names. */
  word: ClashColor;
  /** The colour it’s written in (or the shape is filled with, in a shape round). */
  ink: ClashColor;
  /** The shape around the word in a shape round, else null. */
  shape: ClashShape | null;
}

interface Player {
  id: string;
  score: number;
  /** Fastest right tap in ms, or null. */
  best: number | null;
  left: boolean;
}

export interface ClashResult {
  answer: ClashColor;
  by: string | null;
  ms: number | null;
}

export interface ClashState {
  settings: ClashSettings;
  phase: ClashPhase;
  players: Player[];
  /** 0-based index of the current round. */
  index: number;
  prompt: ClashPrompt;
  race: Race;
  /** Server time each player’s buttons unlock. */
  frozen: Record<string, number>;
  roundEndsAt: number;
  phaseEndsAt: number;
  result: ClashResult | null;
}

export interface ClashPlayerView {
  id: string;
  score: number;
  best: number | null;
  left: boolean;
}

export interface ClashView {
  phase: ClashPhase;
  settings: ClashSettings;
  /** 1-based round, and a key that changes with each round. */
  round: number;
  roundKey: string;
  /** The rule for this round, or for the coming rounds while it’s announced. */
  rule: ClashRule;
  /** The rule changed: the announcement says “New rule”. */
  flipped: boolean;
  /** What’s on screen, or null while the rule is announced. */
  prompt: ClashPrompt | null;
  /** You hold a seat and can tap. */
  seated: boolean;
  /** Your tap is in and waiting on the others. */
  claimed: boolean;
  frozenUntil: number;
  players: ClashPlayerView[];
  result: ClashResult | null;
  phaseEndsAt: number;
}

export type ClashMove = { t: "tap"; round: string; c: ClashColor; ms: number | null };

export function cleanClashSettings(raw: unknown): ClashSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    rounds: oneOf(clashChoices.rounds, r.rounds, defaultClashSettings.rounds),
    flips: typeof r.flips === "boolean" ? r.flips : defaultClashSettings.flips,
  };
}

/** The rule for a 0-based round: blocks of five, ink, word, shape, then round again. */
export function ruleFor(s: ClashSettings, index: number): ClashRule {
  return s.flips ? ruleOrder[Math.floor(index / clashBlock) % ruleOrder.length] : "ink";
}

/** What to tap for a prompt under a rule. */
export function answerOf(rule: ClashRule, p: ClashPrompt): ClashColor {
  return rule === "word" ? p.word : p.ink;
}

const roundKey = (state: ClashState) => `${state.index}`;
const pick = <T>(list: readonly T[], rand: () => number): T => list[Math.floor(rand() * list.length)] ?? list[0];

function isOver(state: ClashState, present: string[]): boolean {
  return state.players.filter((p) => present.includes(p.id)).length < 2;
}

/** A word in another colour, never the same answer twice in a row. */
function makePrompt(rule: ClashRule, last: ClashColor | null, rand: () => number): ClashPrompt {
  for (let tries = 0; tries < 20; tries++) {
    const word = pick(clashColors, rand);
    const ink = pick(clashColors.filter((c) => c !== word), rand);
    const p: ClashPrompt = { word, ink, shape: rule === "shape" ? pick(clashShapes, rand) : null };
    if (answerOf(rule, p) !== last || tries === 19) return p;
  }
  return { word: "yellow", ink: "blue", shape: null };
}

function startRound(state: ClashState, ctx: Ctx) {
  const rule = ruleFor(state.settings, state.index);
  state.prompt = makePrompt(rule, state.result?.answer ?? null, ctx.rand);
  state.race = openRace(ctx.now);
  state.frozen = {};
  state.result = null;
  state.phase = "live";
  state.roundEndsAt = ctx.now + clashRoundMs;
}

function endRound(state: ClashState, by: string | null, ms: number | null, now: number) {
  if (by) {
    const p = state.players.find((q) => q.id === by);
    if (p) {
      p.score++;
      if (ms !== null && (p.best === null || ms < p.best)) p.best = ms;
    }
  }
  state.result = { answer: answerOf(ruleFor(state.settings, state.index), state.prompt), by, ms };
  state.phase = "shown";
  state.phaseEndsAt = now + clashShowMs;
}

export const clashRules: GameRules<ClashState, ClashSettings, ClashView> = {
  id: "clash",
  ready: true,
  minPlayers: 2,
  maxPlayers: 10,
  defaultSettings: defaultClashSettings,
  cleanSettings: cleanClashSettings,
  settingsProblem: () => null,

  start(settings, seats: Seat[], ctx) {
    return {
      settings: cleanClashSettings(settings),
      phase: "rule",
      players: seats.map((s) => ({ id: s.id, score: 0, best: null, left: false })),
      index: 0,
      prompt: { word: "yellow", ink: "blue", shape: null },
      race: openRace(ctx.now),
      frozen: {},
      roundEndsAt: 0,
      phaseEndsAt: ctx.now + clashRuleMs,
      result: null,
    };
  },

  move(state, playerId, raw, ctx) {
    if (!raw || typeof raw !== "object") return "That move isn’t right";
    const move = raw as Record<string, unknown>;
    if (move.t !== "tap" || !clashColors.includes(move.c as ClashColor)) return "That move isn’t right";
    if (state.phase !== "live" || move.round !== roundKey(state)) return false;
    if (playerId === null || !state.players.some((p) => p.id === playerId)) return false;
    if ((state.frozen[playerId] ?? 0) > ctx.now || hasClaimed(state.race, playerId)) return false;
    if (move.c !== answerOf(ruleFor(state.settings, state.index), state.prompt)) {
      state.frozen[playerId] = ctx.now + clashFreezeMs;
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
    if (state.phase === "rule") {
      if (ctx.now < state.phaseEndsAt) return changed;
      startRound(state, ctx);
      return true;
    }
    if (state.phase === "live") {
      if (raceSettled(state.race, ctx.now)) {
        const first = rankClaims(state.race)[0];
        endRound(state, first.id, first.ms, ctx.now);
        return true;
      }
      if (state.race.firstAt === null && ctx.now >= state.roundEndsAt) {
        endRound(state, null, null, ctx.now);
        return true;
      }
      return changed;
    }
    // Shown: the answer, then the next round, a new rule, or the end.
    if (ctx.now < state.phaseEndsAt) return changed;
    state.index++;
    if (state.index >= state.settings.rounds) state.phase = "over";
    else if (ruleFor(state.settings, state.index) !== ruleFor(state.settings, state.index - 1)) {
      state.phase = "rule";
      state.phaseEndsAt = ctx.now + clashRuleMs;
    } else startRound(state, ctx);
    return true;
  },

  view(state, viewerId) {
    const seated = viewerId !== null && state.players.some((p) => p.id === viewerId);
    const showing = state.phase === "live" || state.phase === "shown";
    return {
      phase: state.phase,
      settings: state.settings,
      round: Math.min(state.index + 1, state.settings.rounds),
      roundKey: roundKey(state),
      rule: ruleFor(state.settings, Math.min(state.index, state.settings.rounds - 1)),
      flipped: state.index > 0,
      prompt: showing ? { ...state.prompt } : null,
      seated,
      claimed: viewerId ? hasClaimed(state.race, viewerId) : false,
      frozenUntil: viewerId ? (state.frozen[viewerId] ?? 0) : 0,
      players: state.players.map((p) => ({ id: p.id, score: p.score, best: p.best, left: p.left })),
      result: state.phase === "shown" || state.phase === "over" ? state.result : null,
      phaseEndsAt: state.phaseEndsAt,
    };
  },
};
