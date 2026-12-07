import { oddPairs, type OddPair } from "./odd-questions.ts";
import { cleanOddSettings, defaultOddSettings, oddMaxAnswer, oddPoints, oddRevealMs, oddVoteMs, type OddSettings } from "./odd-settings.ts";
import { shuffled } from "./race.ts";
import type { Ctx, GameRules, Seat } from "./types.ts";

export { cleanOddSettings, defaultOddSettings, type OddSettings } from "./odd-settings.ts";

export type OddPhase = "answer" | "discuss" | "vote" | "reveal" | "over";

interface Player {
  id: string;
  score: number;
  /** Votes for the odd one. */
  spotted: number;
  /** Rounds as the odd one without being caught. */
  escaped: number;
  left: boolean;
}

interface Question {
  text: string;
  number: boolean;
}

interface Round {
  main: Question;
  cousin: Question;
  odd: string;
  /** Who plays this round, in the order their answers show. */
  ids: string[];
  answers: Record<string, string>;
  votes: Record<string, string>;
}

export interface OddResult {
  odd: string;
  /** The question the odd one had. */
  cousin: string;
  caught: boolean;
  votes: { by: string; pick: string }[];
  points: Record<string, number>;
}

export interface OddState {
  settings: OddSettings;
  phase: OddPhase;
  players: Player[];
  deck: OddPair[];
  round: number;
  current: Round | null;
  lastOdd: string | null;
  endsAt: number;
  result: OddResult | null;
}

export interface OddPlayerView {
  id: string;
  score: number;
  spotted: number;
  escaped: number;
  left: boolean;
  /** In this round: answered, and voted. */
  answered: boolean;
  voted: boolean;
}

export interface OddView {
  phase: OddPhase;
  settings: OddSettings;
  round: number;
  rounds: number;
  players: OddPlayerView[];
  endsAt: number;
  /** Answer phase: your question and answer, or null on a screen without a seat. Could be either question. */
  mine: { text: string; number: boolean; answer: string | null } | null;
  /** From the talk on: everyone’s question, never the odd one’s. */
  question: { text: string; number: boolean } | null;
  /** From the talk on: each player’s answer, or null if they gave none. */
  answers: { id: string; answer: string | null }[] | null;
  myVote: string | null;
  voted: number;
  voters: number;
  result: OddResult | null;
}

export type OddMove = { t: "answer"; text: string } | { t: "vote"; pick: string } | { t: "next" };

/** A clean answer, or a string saying what’s wrong. */
export function cleanOddAnswer(raw: unknown, number: boolean): string | { problem: string } {
  if (typeof raw !== "string") return { problem: "Type an answer" };
  const text = raw.normalize("NFC").replace(/\s+/g, " ").trim().slice(0, oddMaxAnswer);
  if (!text) return { problem: "Type an answer" };
  if (number && !/^\d{1,7}$/.test(text)) return { problem: "A whole number, please" };
  return text;
}

/** Caught when the odd one has more votes than anyone else. */
export function settleVotes(odd: string, ids: string[], votes: Record<string, string>): { caught: boolean; points: Record<string, number> } {
  const count = new Map<string, number>();
  for (const pick of Object.values(votes)) count.set(pick, (count.get(pick) ?? 0) + 1);
  const oddVotes = count.get(odd) ?? 0;
  const caught = oddVotes > 0 && [...count].every(([id, n]) => id === odd || n < oddVotes);
  const points: Record<string, number> = {};
  for (const id of ids) points[id] = 0;
  if (caught) {
    for (const [by, pick] of Object.entries(votes)) if (pick === odd) points[by] = oddPoints.spot;
  } else points[odd] = oddPoints.escape;
  return { caught, points };
}

const here = (state: OddState, present: string[]) => state.players.filter((p) => present.includes(p.id)).map((p) => p.id);

function startRound(state: OddState, ctx: Ctx) {
  const pair = state.deck.shift();
  if (state.round >= state.settings.rounds || !pair) {
    state.phase = "over";
    state.current = null;
    return;
  }
  state.round++;
  const ids = here(state, ctx.present);
  const choices = ids.length > 1 ? ids.filter((id) => id !== state.lastOdd) : ids;
  const odd = choices[Math.floor(ctx.rand() * choices.length)];
  const [main, cousin] = ctx.rand() < 0.5 ? [pair.a, pair.b] : [pair.b, pair.a];
  const number = !!pair.number;
  state.current = { main: { text: main, number }, cousin: { text: cousin, number }, odd, ids: shuffled(ids, ctx.rand), answers: {}, votes: {} };
  state.lastOdd = odd;
  state.result = null;
  state.phase = "answer";
  state.endsAt = ctx.now + state.settings.answerTime * 1000;
}

function startTalk(state: OddState, now: number) {
  state.phase = "discuss";
  state.endsAt = now + state.settings.discussTime * 1000;
}

function startVote(state: OddState, now: number) {
  state.phase = "vote";
  state.endsAt = now + oddVoteMs;
}

function reveal(state: OddState, now: number) {
  const r = state.current!;
  const { caught, points } = settleVotes(r.odd, r.ids, r.votes);
  for (const p of state.players) {
    p.score += points[p.id] ?? 0;
    if (r.votes[p.id] === r.odd) p.spotted++;
  }
  const odd = state.players.find((p) => p.id === r.odd);
  if (odd && !caught) odd.escaped++;
  state.result = { odd: r.odd, cousin: r.cousin.text, caught, votes: Object.entries(r.votes).map(([by, pick]) => ({ by, pick })), points };
  state.phase = "reveal";
  state.endsAt = now + oddRevealMs;
}

export const oddRules: GameRules<OddState, OddSettings, OddView> = {
  id: "odd",
  ready: true,
  minPlayers: 4,
  maxPlayers: 10,
  defaultSettings: defaultOddSettings,
  cleanSettings: cleanOddSettings,
  settingsProblem: () => null,

  start(settings, seats: Seat[], ctx) {
    const s = cleanOddSettings(settings);
    const state: OddState = {
      settings: s,
      phase: "answer",
      players: seats.map((x) => ({ id: x.id, score: 0, spotted: 0, escaped: 0, left: false })),
      deck: shuffled(
        oddPairs.filter((x) => s.pack === "everyday" || !x.personal),
        ctx.rand,
      ),
      round: 0,
      current: null,
      lastOdd: null,
      endsAt: ctx.now,
      result: null,
    };
    startRound(state, { ...ctx, present: ctx.present.length ? ctx.present : seats.map((x) => x.id) });
    return state;
  },

  move(state, playerId, raw, ctx) {
    if (!raw || typeof raw !== "object") return "That move isn’t right";
    const move = raw as Record<string, unknown>;
    const r = state.current;

    if (move.t === "next") {
      if (!ctx.byHost) return "Only the host moves on";
      if (state.phase === "answer") startTalk(state, ctx.now);
      else if (state.phase === "discuss") startVote(state, ctx.now);
      else if (state.phase === "vote") reveal(state, ctx.now);
      else if (state.phase === "reveal") startRound(state, ctx);
      else return false;
      return true;
    }

    if (playerId === null || !r || !r.ids.includes(playerId)) return false;

    if (move.t === "answer") {
      if (state.phase !== "answer") return "Answering is over";
      const q = playerId === r.odd ? r.cousin : r.main;
      const answer = cleanOddAnswer(move.text, q.number);
      if (typeof answer !== "string") return answer.problem;
      r.answers[playerId] = answer;
      return true;
    }

    if (move.t === "vote") {
      if (state.phase !== "vote") return "Voting isn’t open";
      if (r.votes[playerId]) return false;
      if (typeof move.pick !== "string" || move.pick === playerId || !r.ids.includes(move.pick)) return "Pick someone else";
      r.votes[playerId] = move.pick;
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
    const live = here(state, ctx.present);
    if (live.length < 3) {
      state.phase = "over";
      return true;
    }
    const r = state.current!;
    const playing = live.filter((id) => r.ids.includes(id));

    if (state.phase === "answer") {
      if (ctx.now >= state.endsAt || playing.every((id) => r.answers[id] !== undefined)) {
        startTalk(state, ctx.now);
        return true;
      }
    } else if (state.phase === "discuss") {
      if (ctx.now >= state.endsAt) {
        startVote(state, ctx.now);
        return true;
      }
    } else if (state.phase === "vote") {
      if (ctx.now >= state.endsAt || playing.every((id) => r.votes[id] !== undefined)) {
        reveal(state, ctx.now);
        return true;
      }
    } else if (ctx.now >= state.endsAt) {
      startRound(state, ctx);
      return true;
    }
    return changed;
  },

  view(state, viewerId) {
    const r = state.current;
    const seated = !!viewerId && !!r && r.ids.includes(viewerId);
    const talk = !!r && (state.phase === "discuss" || state.phase === "vote" || state.phase === "reveal");
    const own = seated && r ? (viewerId === r.odd ? r.cousin : r.main) : null;
    return {
      phase: state.phase,
      settings: state.settings,
      round: state.round,
      rounds: state.settings.rounds,
      players: state.players.map((p) => ({
        id: p.id,
        score: p.score,
        spotted: p.spotted,
        escaped: p.escaped,
        left: p.left,
        answered: !!r && r.answers[p.id] !== undefined,
        voted: !!r && r.votes[p.id] !== undefined,
      })),
      endsAt: state.endsAt,
      mine: state.phase === "answer" && own && r && viewerId ? { text: own.text, number: own.number, answer: r.answers[viewerId] ?? null } : null,
      question: talk && r ? { ...r.main } : null,
      answers: talk && r ? r.ids.map((id) => ({ id, answer: r.answers[id] ?? null })) : null,
      myVote: viewerId && r ? (r.votes[viewerId] ?? null) : null,
      voted: state.phase === "vote" && r ? Object.keys(r.votes).length : 0,
      voters: r ? r.ids.filter((id) => !state.players.find((p) => p.id === id)?.left).length : 0,
      result: state.phase === "reveal" ? state.result : null,
    };
  },
};
