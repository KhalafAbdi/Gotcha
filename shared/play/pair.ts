import { addClaim, hasClaimed, oneOf, openRace, raceSettled, rankClaims, shuffled, type Race } from "./race.ts";
import type { Ctx, GameRules, Seat } from "./types.ts";

export interface PairSettings {
  /** First to this many wins. */
  target: number;
}

export const pairChoices = { target: [5, 10, 15] };
export const defaultPairSettings: PairSettings = { target: 10 };

/** Symbols in the set: the browser draws them, the server only knows their numbers. */
export const pairSymbolCount = 16;
/** Symbols on a card. */
export const pairCardSize = 8;
export const pairCountdownMs = 3000;
/** How long a deal stays up when nobody finds their match. */
export const pairRoundMs = 30000;
export const pairShowMs = 2000;
export const pairLockMs = 1000;

export type PairPhase = "ready" | "live" | "found" | "over";

/** A symbol on a card: which one, turned and sized a little at random. */
export interface PairSymbol {
  k: number;
  /** Degrees. */
  r: number;
  /** 0.8–1.15. */
  s: number;
}

interface Player {
  id: string;
  score: number;
  /** All the find times, for the average. */
  finds: number[];
  left: boolean;
}

export interface PairResult {
  by: string | null;
  ms: number | null;
  /** The symbol the winner matched. */
  k: number | null;
}

export interface PairState {
  settings: PairSettings;
  phase: PairPhase;
  players: Player[];
  round: number;
  middle: PairSymbol[];
  cards: Record<string, PairSymbol[]>;
  /** Each player’s one match with the middle card. */
  shared: Record<string, number>;
  race: Race;
  locked: Record<string, number>;
  roundEndsAt: number;
  phaseEndsAt: number;
  result: PairResult | null;
}

export interface PairPlayerView {
  id: string;
  score: number;
  /** Average find time in ms, or null. */
  average: number | null;
  left: boolean;
}

export interface PairView {
  phase: PairPhase;
  settings: PairSettings;
  round: number;
  roundKey: string;
  middle: PairSymbol[];
  /** Your card, or null on a screen without a seat. */
  card: PairSymbol[] | null;
  /** Your match, only once the round is over. */
  myMatch: number | null;
  claimed: boolean;
  lockedUntil: number;
  players: PairPlayerView[];
  result: PairResult | null;
  phaseEndsAt: number;
}

export type PairMove = { t: "tap"; round: string; k: number; ms: number };

export function cleanPairSettings(raw: unknown): PairSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return { target: oneOf(pairChoices.target, r.target, defaultPairSettings.target) };
}

const roundKey = (state: PairState) => `${state.round}`;

function dress(keys: number[], rand: () => number): PairSymbol[] {
  return keys.map((k) => ({ k, r: Math.round(rand() * 80 - 40), s: Math.round((0.8 + rand() * 0.35) * 100) / 100 }));
}

/** A middle card and one card per player, each sharing exactly one symbol with the middle. */
export function deal(state: PairState, ctx: Ctx) {
  const all = shuffled(Array.from({ length: pairSymbolCount }, (_, i) => i), ctx.rand);
  const middle = all.slice(0, pairCardSize);
  const rest = all.slice(pairCardSize);
  state.middle = dress(middle, ctx.rand);
  state.cards = {};
  state.shared = {};
  for (const p of state.players) {
    const match = middle[Math.floor(ctx.rand() * middle.length)];
    const others = shuffled(rest, ctx.rand).slice(0, pairCardSize - 1);
    state.cards[p.id] = dress(shuffled([...others, match], ctx.rand), ctx.rand);
    state.shared[p.id] = match;
  }
  state.race = openRace(ctx.now);
  state.locked = {};
  state.result = null;
  state.phase = "live";
  state.roundEndsAt = ctx.now + pairRoundMs;
}

function endRound(state: PairState, by: string | null, ms: number | null, now: number) {
  const p = by ? state.players.find((q) => q.id === by) : undefined;
  if (p && ms !== null) {
    p.score++;
    p.finds.push(ms);
  }
  state.result = { by, ms, k: by ? (state.shared[by] ?? null) : null };
  state.phase = "found";
  state.phaseEndsAt = now + pairShowMs;
}

const average = (list: number[]) => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null);

export const pairRules: GameRules<PairState, PairSettings, PairView> = {
  id: "pair",
  ready: true,
  minPlayers: 2,
  maxPlayers: 10,
  defaultSettings: defaultPairSettings,
  cleanSettings: cleanPairSettings,
  settingsProblem: () => null,

  start(settings, seats: Seat[], ctx) {
    return {
      settings: cleanPairSettings(settings),
      phase: "ready",
      players: seats.map((s) => ({ id: s.id, score: 0, finds: [], left: false })),
      round: 0,
      middle: [],
      cards: {},
      shared: {},
      race: openRace(ctx.now),
      locked: {},
      roundEndsAt: 0,
      phaseEndsAt: ctx.now + pairCountdownMs,
      result: null,
    };
  },

  move(state, playerId, raw, ctx) {
    if (!raw || typeof raw !== "object") return "That move isn’t right";
    const move = raw as Record<string, unknown>;
    if (move.t !== "tap") return "That move isn’t right";
    if (state.phase !== "live" || move.round !== roundKey(state)) return false;
    if (playerId === null || !(playerId in state.shared)) return false;
    if ((state.locked[playerId] ?? 0) > ctx.now || hasClaimed(state.race, playerId)) return false;
    if (move.k !== state.shared[playerId]) {
      state.locked[playerId] = ctx.now + pairLockMs;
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
    if (state.players.filter((p) => !p.left).length < 2) {
      state.phase = "over";
      return true;
    }
    if (state.phase === "ready") {
      if (ctx.now < state.phaseEndsAt) return changed;
      deal(state, ctx);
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
    if (ctx.now < state.phaseEndsAt) return changed;
    if (state.players.some((p) => p.score >= state.settings.target)) {
      state.phase = "over";
      return true;
    }
    state.round++;
    deal(state, ctx);
    return true;
  },

  view(state, viewerId) {
    const card = viewerId ? state.cards[viewerId] : undefined;
    const done = state.phase === "found" || state.phase === "over";
    return {
      phase: state.phase,
      settings: state.settings,
      round: state.round + 1,
      roundKey: roundKey(state),
      middle: state.middle,
      card: card ?? null,
      myMatch: done && viewerId ? (state.shared[viewerId] ?? null) : null,
      claimed: viewerId ? hasClaimed(state.race, viewerId) : false,
      lockedUntil: viewerId ? (state.locked[viewerId] ?? 0) : 0,
      players: state.players.map((p) => ({ id: p.id, score: p.score, average: average(p.finds), left: p.left })),
      result: done ? state.result : null,
      phaseEndsAt: state.phaseEndsAt,
    };
  },
};
