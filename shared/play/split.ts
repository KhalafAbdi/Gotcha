import { shuffled } from "./race.ts";
import { cleanSplitSettings, defaultSplitSettings, type SplitSettings } from "./split-settings.ts";
import { splitEveryday, splitWork } from "./split-statements.ts";
import type { Ctx, GameRules, Seat } from "./types.ts";

export { cleanSplitSettings, defaultSplitSettings, type SplitSettings } from "./split-settings.ts";

/** A reveal moves on by itself after this, if the host doesn’t. */
export const splitRevealMs = 45_000;
/** Points for guessing how many agreed: spot on, or one off. */
export const splitPoints = { exact: 3, close: 1 };

export type SplitPhase = "vote" | "reveal" | "over";

interface Player {
  id: string;
  score: number;
  /** Exact guesses. */
  exact: number;
  /** Times on the smaller side. */
  alone: number;
  left: boolean;
}

interface Vote {
  agree: boolean;
  guess: number;
}

export interface SplitVoteResult {
  id: string;
  /** Left out when votes are anonymous, except for your own. */
  agree?: boolean;
  guess: number;
  points: number;
}

export interface SplitResult {
  agree: number;
  disagree: number;
  votes: SplitVoteResult[];
}

export interface SplitState {
  settings: SplitSettings;
  phase: SplitPhase;
  players: Player[];
  statements: string[];
  index: number;
  /** Players in this round: the top of the guess range. */
  size: number;
  votes: Record<string, Vote>;
  endsAt: number;
  result: { agree: number; disagree: number; votes: (Vote & { id: string; points: number })[] } | null;
}

export interface SplitPlayerView {
  id: string;
  score: number;
  exact: number;
  /** Times on the smaller side, or 0 when votes are anonymous. */
  alone: number;
  left: boolean;
  /** Locked in this round. Never what they picked. */
  locked: boolean;
}

export interface SplitView {
  phase: SplitPhase;
  settings: SplitSettings;
  players: SplitPlayerView[];
  endsAt: number;
  /** Statement on show, 1-based number of it and how many there are. */
  text: string;
  number: number;
  total: number;
  /** Guesses run from 0 to this. */
  size: number;
  /** Your own vote, once locked. */
  mine: Vote | null;
  locked: number;
  voters: number;
  result: SplitResult | null;
}

export type SplitMove = { t: "lock"; agree: boolean; guess: number } | { t: "next" };

/** Points for a guess against the real count. */
export function splitScore(guess: number, real: number): number {
  const off = Math.abs(guess - real);
  return off === 0 ? splitPoints.exact : off === 1 ? splitPoints.close : 0;
}

const here = (state: SplitState, ctx: { present: string[] }) => state.players.filter((p) => ctx.present.includes(p.id));

function startRound(state: SplitState, ctx: Ctx) {
  state.index++;
  state.votes = {};
  state.result = null;
  if (state.index >= state.statements.length) {
    state.phase = "over";
    return;
  }
  state.phase = "vote";
  state.size = Math.max(1, here(state, ctx).length);
  state.endsAt = ctx.now + state.settings.time * 1000;
}

function settle(state: SplitState, now: number) {
  const entries = Object.entries(state.votes);
  const agree = entries.filter(([, v]) => v.agree).length;
  const disagree = entries.length - agree;
  const votes = entries.map(([id, v]) => {
    const points = splitScore(v.guess, agree);
    const p = state.players.find((x) => x.id === id);
    if (p) {
      p.score += points;
      if (points === splitPoints.exact) p.exact++;
      if (agree !== disagree && v.agree === (agree < disagree)) p.alone++;
    }
    return { id, ...v, points };
  });
  state.result = { agree, disagree, votes };
  state.phase = "reveal";
  state.endsAt = now + splitRevealMs;
}

export function dealStatements(settings: SplitSettings, rand: () => number): string[] {
  return shuffled(settings.pack === "work" ? splitWork : splitEveryday, rand).slice(0, settings.rounds);
}

export const splitRules: GameRules<SplitState, SplitSettings, SplitView> = {
  id: "split",
  ready: true,
  minPlayers: 4,
  maxPlayers: 10,
  defaultSettings: defaultSplitSettings,
  cleanSettings: cleanSplitSettings,
  settingsProblem: () => null,

  start(settings, seats: Seat[], ctx) {
    const s = cleanSplitSettings(settings);
    const state: SplitState = {
      settings: s,
      phase: "vote",
      players: seats.map((x) => ({ id: x.id, score: 0, exact: 0, alone: 0, left: false })),
      statements: dealStatements(s, ctx.rand),
      index: -1,
      size: seats.length,
      votes: {},
      endsAt: 0,
      result: null,
    };
    startRound(state, ctx);
    return state;
  },

  move(state, playerId, raw, ctx) {
    if (!raw || typeof raw !== "object") return "That move isn’t right";
    const move = raw as Record<string, unknown>;

    if (move.t === "next") {
      if (!ctx.byHost) return "Only the host moves on";
      if (state.phase === "vote") settle(state, ctx.now);
      else if (state.phase === "reveal") startRound(state, ctx);
      else return false;
      return true;
    }

    if (playerId === null || !state.players.some((p) => p.id === playerId)) return false;

    if (move.t === "lock") {
      if (state.phase !== "vote") return "Voting is over";
      if (state.votes[playerId]) return "You’ve locked in";
      if (typeof move.agree !== "boolean") return "Agree or disagree first";
      const guess = move.guess;
      if (typeof guess !== "number" || !Number.isInteger(guess) || guess < 0 || guess > state.size) return `Guess from 0 to ${state.size}`;
      state.votes[playerId] = { agree: move.agree, guess };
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
    if (now.length < splitRules.minPlayers) {
      state.phase = "over";
      return true;
    }
    if (state.phase === "vote") {
      if (ctx.now >= state.endsAt || now.every((p) => state.votes[p.id])) {
        settle(state, ctx.now);
        return true;
      }
      return changed;
    }
    if (ctx.now >= state.endsAt) {
      startRound(state, ctx);
      return true;
    }
    return changed;
  },

  view(state, viewerId) {
    const r = state.result;
    const live = state.phase === "vote" || state.phase === "reveal";
    return {
      phase: state.phase,
      settings: state.settings,
      players: state.players.map((p) => ({ id: p.id, score: p.score, exact: p.exact, alone: state.settings.showVotes ? p.alone : 0, left: p.left, locked: state.phase === "vote" && !!state.votes[p.id] })),
      endsAt: state.endsAt,
      text: live ? (state.statements[state.index] ?? "") : "",
      number: state.index + 1,
      total: state.statements.length,
      size: state.size,
      mine: viewerId && state.votes[viewerId] ? { ...state.votes[viewerId] } : null,
      locked: state.phase === "vote" ? Object.keys(state.votes).length : 0,
      voters: state.players.filter((p) => !p.left).length,
      result:
        state.phase === "reveal" && r
          ? {
              agree: r.agree,
              disagree: r.disagree,
              votes: r.votes.map((v) =>
                state.settings.showVotes || v.id === viewerId ? { id: v.id, agree: v.agree, guess: v.guess, points: v.points } : { id: v.id, guess: v.guess, points: v.points },
              ),
            }
          : null,
    };
  },
};
