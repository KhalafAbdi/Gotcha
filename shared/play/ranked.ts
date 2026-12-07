import { shuffled } from "./race.ts";
import { rankedTopics, type RankedTopic } from "./ranked-topics.ts";
import { cleanRankedSettings, defaultRankedSettings, type RankedSettings } from "./ranked-settings.ts";
import type { Ctx, GameRules, Seat } from "./types.ts";

export { cleanRankedSettings, defaultRankedSettings, type RankedSettings } from "./ranked-settings.ts";

/** Things to put in order each round. */
export const rankedSize = 5;
/** A reveal moves on by itself after this, if the host doesn’t. */
export const rankedRevealMs = 45_000;
/**
 * Guessers score a point for each thing in the judge’s spot, and a bonus for all five.
 * The judge scores for each guesser who got at least `judgeNeeds` right, so an honest order pays.
 */
export const rankedPoints = { spot: 1, allFive: 2, judgeEach: 1, judgeNeeds: 3 };

export type RankedPhase = "rank" | "reveal" | "over";

interface Player {
  id: string;
  score: number;
  /** Things put in the judge’s spot, over the game. */
  hits: number;
  /** As judge: guessers who got at least `judgeNeeds` right. */
  read: number;
  left: boolean;
}

export interface RankedShownTopic {
  title: string;
  top: string;
  bottom: string;
  /** In a random order, the same for everyone. An order is a list of indexes into this, top first. */
  items: string[];
}

export interface RankedGuess {
  by: string;
  order: number[];
  right: number;
  points: number;
}

export interface RankedResult {
  judge: string;
  /** The judge didn’t put anything in order: nobody scores. */
  void: boolean;
  /** The judge’s order, top first. */
  order: number[];
  /** Everyone else’s order on average, top first. */
  room: number[];
  /** For each spot: how many guessers put the judge’s thing there. */
  hits: number[];
  guesses: RankedGuess[];
  judgePoints: number;
}

export interface RankedState {
  settings: RankedSettings;
  phase: RankedPhase;
  players: Player[];
  /** Who judges each round, in turn. */
  judges: string[];
  round: number;
  deck: RankedTopic[];
  topic: RankedShownTopic | null;
  orders: Record<string, { order: number[]; locked: boolean }>;
  endsAt: number;
  result: RankedResult | null;
}

export interface RankedPlayerView {
  id: string;
  score: number;
  hits: number;
  read: number;
  left: boolean;
  /** Locked in this round. */
  locked: boolean;
}

export interface RankedView {
  phase: RankedPhase;
  settings: RankedSettings;
  players: RankedPlayerView[];
  endsAt: number;
  /** 1-based. */
  round: number;
  rounds: number;
  judge: string | null;
  topic: RankedShownTopic | null;
  role: "judge" | "guess" | "watch";
  /** Your own order this round, as last sent, or null. Never anyone else’s before the reveal. */
  mine: number[] | null;
  myLocked: boolean;
  locked: number;
  /** Players who need to lock in, the judge included. */
  lockers: number;
  result: RankedResult | null;
}

export type RankedMove = { t: "rank"; order: number[]; lock: boolean } | { t: "next" };

/** A list of 0–4, each once, or null. */
export function cleanOrder(raw: unknown): number[] | null {
  if (!Array.isArray(raw) || raw.length !== rankedSize) return null;
  if (!raw.every((n) => Number.isInteger(n) && n >= 0 && n < rankedSize)) return null;
  return new Set(raw).size === rankedSize ? (raw as number[]).slice() : null;
}

/** How many things sit in the same spot in both orders. */
export function sameSpots(a: number[], b: number[]): number {
  return a.reduce((n, x, i) => n + (x === b[i] ? 1 : 0), 0);
}

/** Things by their average spot across these orders, top first; ties keep the judge’s order. */
export function roomOrder(orders: number[][], judge: number[]): number[] {
  const avg = (item: number) => orders.reduce((s, o) => s + o.indexOf(item), 0) / Math.max(1, orders.length);
  return [...judge].sort((x, y) => avg(x) - avg(y) || judge.indexOf(x) - judge.indexOf(y));
}

/** The judges in turn: the table in a random order, round once or twice. */
export function judgeOrder(ids: string[], laps: number, rand: () => number): string[] {
  const table = shuffled(ids, rand);
  return Array.from({ length: laps }, () => table).flat();
}

const here = (state: RankedState, ctx: { present: string[] }) => state.players.filter((p) => ctx.present.includes(p.id));
const judgeOf = (state: RankedState) => state.judges[state.round] ?? null;

function nextRound(state: RankedState, ctx: Ctx) {
  state.orders = {};
  state.result = null;
  state.topic = null;
  // A judge who left mid-round never had their round: drop it rather than count it.
  const unplayed = state.phase === "rank" && state.round >= 0 && !ctx.present.includes(state.judges[state.round]);
  if (unplayed) state.judges.splice(state.round, 1);
  else state.round++;
  // Someone who has gone misses their turn to judge, and the count of rounds shrinks to match.
  while (state.round < state.judges.length && !ctx.present.includes(state.judges[state.round])) state.judges.splice(state.round, 1);
  if (state.round >= state.judges.length) {
    state.phase = "over";
    return;
  }
  if (!state.deck.length) state.deck = shuffled(rankedTopics, ctx.rand);
  const t = state.deck.shift()!;
  state.topic = { title: t.title, top: t.top, bottom: t.bottom, items: shuffled(t.items, ctx.rand) };
  state.phase = "rank";
  state.endsAt = ctx.now + state.settings.rankTime * 1000;
}

function settle(state: RankedState, now: number) {
  const judge = judgeOf(state)!;
  const theirs = state.orders[judge]?.order;
  const guesses: RankedGuess[] = [];
  let judgePoints = 0;
  if (theirs) {
    for (const p of state.players) {
      const o = state.orders[p.id];
      if (p.id === judge || !o) continue;
      const right = sameSpots(o.order, theirs);
      const points = right * rankedPoints.spot + (right === rankedSize ? rankedPoints.allFive : 0);
      p.score += points;
      p.hits += right;
      if (right >= rankedPoints.judgeNeeds) judgePoints += rankedPoints.judgeEach;
      guesses.push({ by: p.id, order: o.order, right, points });
    }
    const j = state.players.find((p) => p.id === judge);
    if (j) {
      j.score += judgePoints;
      j.read += judgePoints / rankedPoints.judgeEach;
    }
  }
  const order = theirs ?? [];
  state.result = {
    judge,
    void: !theirs,
    order,
    room: theirs ? roomOrder(guesses.map((g) => g.order), theirs) : [],
    hits: theirs ? theirs.map((item, i) => guesses.filter((g) => g.order[i] === item).length) : [],
    guesses,
    judgePoints,
  };
  state.phase = "reveal";
  state.endsAt = now + rankedRevealMs;
}

export const rankedRules: GameRules<RankedState, RankedSettings, RankedView> = {
  id: "ranked",
  ready: true,
  minPlayers: 3,
  maxPlayers: 10,
  defaultSettings: defaultRankedSettings,
  cleanSettings: cleanRankedSettings,
  settingsProblem: () => null,

  start(settings, seats: Seat[], ctx) {
    const s = cleanRankedSettings(settings);
    const ids = seats.map((x) => x.id);
    const state: RankedState = {
      settings: s,
      phase: "rank",
      players: ids.map((id) => ({ id, score: 0, hits: 0, read: 0, left: false })),
      judges: judgeOrder(ids, s.laps, ctx.rand),
      round: -1,
      deck: shuffled(rankedTopics, ctx.rand),
      topic: null,
      orders: {},
      endsAt: 0,
      result: null,
    };
    nextRound(state, { ...ctx, present: ids });
    return state;
  },

  move(state, playerId, raw, ctx) {
    if (!raw || typeof raw !== "object") return "That move isn’t right";
    const move = raw as Record<string, unknown>;

    if (move.t === "next") {
      if (!ctx.byHost) return "Only the host moves on";
      if (state.phase === "rank") settle(state, ctx.now);
      else if (state.phase === "reveal") nextRound(state, ctx);
      else return false;
      return true;
    }

    if (move.t === "rank") {
      if (playerId === null || !state.players.some((p) => p.id === playerId)) return false;
      if (state.phase !== "rank") return "Ranking is over";
      const order = cleanOrder(move.order);
      if (!order) return "Put all five in order";
      state.orders[playerId] = { order, locked: move.lock === true };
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
    const now = here(state, ctx);
    if (now.length < rankedRules.minPlayers) {
      state.phase = "over";
      return true;
    }

    if (state.phase === "rank") {
      const judge = judgeOf(state)!;
      if (!ctx.present.includes(judge)) {
        nextRound(state, ctx);
        return true;
      }
      if (ctx.now >= state.endsAt || now.every((p) => state.orders[p.id]?.locked)) {
        settle(state, ctx.now);
        return true;
      }
      return changed;
    }

    if (ctx.now >= state.endsAt) {
      nextRound(state, ctx);
      return true;
    }
    return changed;
  },

  view(state, viewerId) {
    const judge = state.phase === "over" ? null : judgeOf(state);
    const seated = viewerId !== null && state.players.some((p) => p.id === viewerId);
    const ranking = state.phase === "rank";
    const mine = ranking && seated ? state.orders[viewerId]?.order : undefined;
    const active = state.players.filter((p) => !p.left);
    return {
      phase: state.phase,
      settings: state.settings,
      players: state.players.map((p) => ({ id: p.id, score: p.score, hits: p.hits, read: p.read, left: p.left, locked: ranking && !!state.orders[p.id]?.locked })),
      endsAt: state.endsAt,
      round: Math.min(state.round, state.judges.length - 1) + 1,
      // Judges still to come who have left will be skipped, so leave them out of the count.
      rounds: state.judges.filter((id, i) => i <= state.round || !state.players.find((p) => p.id === id)?.left).length,
      judge,
      topic: state.phase === "over" ? null : state.topic,
      role: !seated ? "watch" : viewerId === judge ? "judge" : "guess",
      mine: mine ? mine.slice() : null,
      myLocked: ranking && seated && !!state.orders[viewerId]?.locked,
      locked: ranking ? active.filter((p) => state.orders[p.id]?.locked).length : 0,
      lockers: active.length,
      result: state.phase === "reveal" ? state.result : null,
    };
  },
};
