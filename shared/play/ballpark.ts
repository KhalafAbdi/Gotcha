import { ballparkQuestions, type BallparkQuestion } from "./ballpark-questions.ts";
import { ballparkLateBets, ballparkMaxGuess, ballparkPoints, cleanBallparkSettings, defaultBallparkSettings, type BallparkSettings } from "./ballpark-settings.ts";
import { shuffled } from "./race.ts";
import type { GameRules, Seat } from "./types.ts";

export { ballparkPoints, cleanBallparkSettings, defaultBallparkSettings, type BallparkSettings } from "./ballpark-settings.ts";

/** Time to bet in a bonus round. */
export const ballparkBetMs = 20_000;
/** A reveal moves on by itself after this, if the host doesn’t. */
export const ballparkRevealMs = 45_000;
/** Bets need at least this many guesses to pick from. */
export const ballparkMinBetGuesses = 3;

export type BallparkPhase = "guess" | "bet" | "reveal" | "over";

interface Player {
  id: string;
  score: number;
  /** Times closest. */
  firsts: number;
  /** Spot-on guesses. */
  exact: number;
  /** Right bets. */
  bets: number;
  left: boolean;
}

export interface BallparkRow {
  id: string;
  guess: number;
  off: number;
  /** 1 is closest; ties share a place. */
  place: number;
  points: number;
}

export interface BallparkBet {
  by: string;
  on: string;
  points: number;
}

export interface BallparkResult {
  answer: number;
  /** Closest first. */
  rows: BallparkRow[];
  bets: BallparkBet[];
}

export interface BallparkState {
  settings: BallparkSettings;
  phase: BallparkPhase;
  players: Player[];
  questions: BallparkQuestion[];
  index: number;
  guesses: Record<string, number>;
  bets: Record<string, string>;
  /** This question has a betting round (decided when the guessing ends). */
  betting: boolean;
  endsAt: number;
  result: BallparkResult | null;
}

export interface BallparkPlayerView {
  id: string;
  score: number;
  firsts: number;
  exact: number;
  bets: number;
  left: boolean;
}

export interface BallparkView {
  phase: BallparkPhase;
  settings: BallparkSettings;
  players: BallparkPlayerView[];
  endsAt: number;
  question: { key: string; index: number; total: number; text: string; year: boolean; bonus: boolean } | null;
  myGuess: number | null;
  /** Who has guessed (guess phase) or bet (bet phase), never what. */
  done: string[];
  /** Bet and reveal: everyone’s guesses. Never during the guessing. */
  guesses: { id: string; guess: number }[] | null;
  myBet: string | null;
  /** Bet phase: you have someone to bet on. */
  canBet: boolean;
  /** Reveal only: the answer and the points. */
  result: BallparkResult | null;
}

export type BallparkMove = { t: "guess"; n: number } | { t: "bet"; on: string } | { t: "next" };

const here = (state: BallparkState, ctx: { present: string[] }) => state.players.filter((p) => ctx.present.includes(p.id));

/** Bonus questions have bets, if enough people guessed. */
export function isBonus(settings: BallparkSettings, index: number, total: number): boolean {
  return settings.bets === "all" || (settings.bets === "late" && index >= total - ballparkLateBets);
}

/** Who may bet on whom: anyone with a guess that isn’t theirs. */
const betOptions = (state: BallparkState, id: string) => Object.keys(state.guesses).filter((g) => g !== id);

/** Places by closeness, ties sharing; points for the top three and a spot-on guess. */
export function rank(guesses: Record<string, number>, answer: number): BallparkRow[] {
  const rows = Object.entries(guesses).map(([id, guess]) => ({ id, guess, off: Math.abs(guess - answer), place: 0, points: 0 }));
  rows.sort((a, b) => a.off - b.off);
  for (const r of rows) {
    r.place = rows.filter((x) => x.off < r.off).length + 1;
    r.points = (ballparkPoints.places[r.place - 1] ?? 0) + (r.off === 0 ? ballparkPoints.exact : 0);
  }
  return rows;
}

function ask(state: BallparkState, ctx: { now: number }) {
  state.guesses = {};
  state.bets = {};
  state.betting = false;
  state.result = null;
  if (state.index >= state.questions.length) {
    state.phase = "over";
    return;
  }
  state.phase = "guess";
  state.endsAt = ctx.now + state.settings.guessTime * 1000;
}

function endGuessing(state: BallparkState, ctx: { now: number }) {
  const bonus = isBonus(state.settings, state.index, state.questions.length);
  if (bonus && Object.keys(state.guesses).length >= ballparkMinBetGuesses) {
    state.betting = true;
    state.phase = "bet";
    state.endsAt = ctx.now + ballparkBetMs;
  } else settle(state, ctx);
}

function settle(state: BallparkState, ctx: { now: number }) {
  const answer = state.questions[state.index].answer;
  const rows = rank(state.guesses, answer);
  const closest = new Set(rows.filter((r) => r.place === 1).map((r) => r.id));
  const bets = Object.entries(state.bets).map(([by, on]) => ({ by, on, points: closest.has(on) ? ballparkPoints.bet : 0 }));
  for (const p of state.players) {
    const row = rows.find((r) => r.id === p.id);
    if (row) {
      p.score += row.points;
      if (row.place === 1) p.firsts++;
      if (row.off === 0) p.exact++;
    }
    const bet = bets.find((b) => b.by === p.id);
    if (bet?.points) {
      p.score += bet.points;
      p.bets++;
    }
  }
  state.result = { answer, rows, bets };
  state.phase = "reveal";
  state.endsAt = ctx.now + ballparkRevealMs;
}

/** A guess from a browser: a whole number from 0 up to twelve digits. */
export function cleanGuess(raw: unknown): number | null {
  const n = typeof raw === "string" && /^\d{1,12}$/.test(raw.trim()) ? Number(raw.trim()) : raw;
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0 && n <= ballparkMaxGuess ? n : null;
}

export const ballparkRules: GameRules<BallparkState, BallparkSettings, BallparkView> = {
  id: "ballpark",
  ready: true,
  minPlayers: 2,
  maxPlayers: 10,
  defaultSettings: defaultBallparkSettings,
  cleanSettings: cleanBallparkSettings,
  settingsProblem: () => null,

  start(settings, seats: Seat[], ctx) {
    const s = cleanBallparkSettings(settings);
    const state: BallparkState = {
      settings: s,
      phase: "guess",
      players: seats.map((x) => ({ id: x.id, score: 0, firsts: 0, exact: 0, bets: 0, left: false })),
      questions: shuffled(ballparkQuestions, ctx.rand).slice(0, s.questions),
      index: 0,
      guesses: {},
      bets: {},
      betting: false,
      endsAt: 0,
      result: null,
    };
    ask(state, ctx);
    return state;
  },

  move(state, playerId, raw, ctx) {
    if (!raw || typeof raw !== "object") return "That move isn’t right";
    const move = raw as Record<string, unknown>;

    if (move.t === "next") {
      if (!ctx.byHost) return "Only the host moves on";
      if (state.phase === "guess") endGuessing(state, ctx);
      else if (state.phase === "bet") settle(state, ctx);
      else if (state.phase === "reveal") {
        state.index++;
        ask(state, ctx);
      } else return false;
      return true;
    }

    if (playerId === null || !state.players.some((p) => p.id === playerId)) return false;

    if (move.t === "guess") {
      if (state.phase !== "guess") return "Guessing is over";
      if (playerId in state.guesses) return false;
      const n = cleanGuess(move.n);
      if (n === null) return "A whole number, please";
      state.guesses[playerId] = n;
      return true;
    }

    if (move.t === "bet") {
      if (state.phase !== "bet") return "Betting is over";
      if (state.bets[playerId]) return false;
      if (move.on === playerId) return "Bet on someone else";
      if (typeof move.on !== "string" || !(move.on in state.guesses)) return "Pick someone who guessed";
      state.bets[playerId] = move.on;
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
    if (now.length < ballparkRules.minPlayers) {
      state.phase = "over";
      return true;
    }

    if (state.phase === "guess") {
      if (ctx.now >= state.endsAt || now.every((p) => p.id in state.guesses)) {
        endGuessing(state, ctx);
        return true;
      }
      return changed;
    }

    if (state.phase === "bet") {
      const waiting = now.filter((p) => !state.bets[p.id] && betOptions(state, p.id).length > 0);
      if (ctx.now >= state.endsAt || waiting.length === 0) {
        settle(state, ctx);
        return true;
      }
      return changed;
    }

    if (ctx.now >= state.endsAt) {
      state.index++;
      ask(state, ctx);
      return true;
    }
    return changed;
  },

  view(state, viewerId) {
    const q = state.questions[state.index];
    const asking = state.phase !== "over" && q;
    const seated = viewerId !== null && state.players.some((p) => p.id === viewerId);
    return {
      phase: state.phase,
      settings: state.settings,
      players: state.players.map(({ id, score, firsts, exact, bets, left }) => ({ id, score, firsts, exact, bets, left })),
      endsAt: state.endsAt,
      question: asking
        ? {
            key: q.id,
            index: state.index + 1,
            total: state.questions.length,
            text: q.text,
            year: !!q.year,
            bonus: state.phase === "guess" ? isBonus(state.settings, state.index, state.questions.length) : state.betting,
          }
        : null,
      myGuess: viewerId !== null && viewerId in state.guesses ? state.guesses[viewerId] : null,
      done: state.phase === "guess" ? Object.keys(state.guesses) : state.phase === "bet" ? Object.keys(state.bets) : [],
      guesses: state.phase === "bet" || state.phase === "reveal" ? Object.entries(state.guesses).map(([id, guess]) => ({ id, guess })) : null,
      myBet: viewerId ? (state.bets[viewerId] ?? null) : null,
      canBet: state.phase === "bet" && seated && betOptions(state, viewerId).length > 0,
      result: state.phase === "reveal" ? state.result : null,
    };
  },
};
