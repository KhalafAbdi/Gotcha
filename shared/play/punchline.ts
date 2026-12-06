import { punchlineFillers, punchlinePrompts } from "./punchline-prompts.ts";
import type { Ctx, GameRules, MoveCtx, Seat } from "./types.ts";

export type LastRound = "double" | "final";

export interface PunchlineSettings {
  rounds: number;
  answerTime: number;
  lastRound: LastRound;
  customPrompts: string;
  customOnly: boolean;
}

export const defaultPunchlineSettings: PunchlineSettings = {
  rounds: 3,
  answerTime: 75,
  lastRound: "double",
  customPrompts: "",
  customOnly: false,
};

export const punchlineChoices = {
  rounds: [1, 2, 3, 4, 5],
  answerTime: [45, 60, 75, 90, 120, 150],
};

export const maxAnswerLength = 80;
export const maxPromptLength = 140;
export const maxCustomPromptsLength = 20000;
export const voteSeconds = 20;
export const finalVoteSeconds = 30;
export const resultSeconds = 8;
export const tallySeconds = 12;
/** Points shared by the two answers of a matchup, by their share of the votes. */
export const matchupPoints = 1000;
/** Every voter picked the same answer (with two voters or more). */
export const sweepBonus = 250;
/** Each vote in the final round. */
export const finalVotePoints = 500;
/** Fewer people than this left and the game ends. */
export const minPresent = 3;

export type Phase = "write" | "vote" | "result" | "tally" | "over";

interface Answer {
  text: string;
  /** Nobody answered in time: a stand-in, worth no points. */
  filler: boolean;
}

interface Matchup {
  prompt: string;
  authors: string[];
  /** Author ids in the order the answers are shown. */
  order: string[];
  answers: Record<string, Answer>;
  /** Voter id → author id. */
  votes: Record<string, string>;
  points: Record<string, number>;
  sweep: string | null;
}

export interface PunchlineState {
  settings: PunchlineSettings;
  seats: Seat[];
  scores: Record<string, number>;
  roundPoints: Record<string, number>;
  round: number;
  phase: Phase;
  endsAt: number;
  deck: string[];
  matchups: Matchup[];
  current: number;
}

export interface PunchlineAnswerView {
  key: number;
  text: string;
  mine: boolean;
  /** The rest only once the votes are in. */
  authorId?: string;
  filler?: boolean;
  votes?: number;
  voters?: string[];
  share?: number;
  points?: number;
  sweep?: boolean;
}

export interface PunchlineView {
  phase: Phase;
  round: number;
  rounds: number;
  /** This round is everyone answering one prompt. */
  final: boolean;
  /** This round’s points count double. */
  double: boolean;
  lastRound: LastRound;
  endsAt: number;
  players: { id: string; name: string; score: number; roundPoints: number; done: boolean }[];
  /** Your prompts to answer, while writing. */
  myPrompts: { key: number; prompt: string; answer: string | null }[];
  matchup: {
    index: number;
    count: number;
    prompt: string;
    answers: PunchlineAnswerView[];
    /** You may vote on this one (you have a seat and didn’t write it). */
    canVote: boolean;
    myVote: number | null;
    voted: number;
    voters: number;
  } | null;
}

/** Custom prompts, one per line. */
export function parseCustomPrompts(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.slice(0, maxCustomPromptsLength).split(/\r?\n/)) {
    const prompt = raw.trim().replace(/\s+/g, " ");
    if (prompt.length < 3 || prompt.length > maxPromptLength || seen.has(prompt.toLowerCase())) continue;
    seen.add(prompt.toLowerCase());
    out.push(prompt);
  }
  return out;
}

/** Prompts a whole game uses with this many players. */
export function promptsNeeded(settings: PunchlineSettings, players: number): number {
  return settings.lastRound === "final" ? (settings.rounds - 1) * players + 1 : settings.rounds * players;
}

function pickFrom<T>(list: readonly T[], value: unknown, fallback: T): T {
  return list.includes(value as T) ? (value as T) : fallback;
}

function cleanSettings(raw: unknown): PunchlineSettings {
  const s = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const d = defaultPunchlineSettings;
  return {
    rounds: pickFrom(punchlineChoices.rounds, s.rounds, d.rounds),
    answerTime: pickFrom(punchlineChoices.answerTime, s.answerTime, d.answerTime),
    lastRound: pickFrom(["double", "final"] as const, s.lastRound, d.lastRound),
    customPrompts: typeof s.customPrompts === "string" ? s.customPrompts.slice(0, maxCustomPromptsLength) : "",
    customOnly: s.customOnly === true,
  };
}

export function punchlineSettingsProblem(settings: PunchlineSettings, players: number): string | null {
  if (!settings.customOnly) return null;
  const need = promptsNeeded(settings, Math.max(players, 3));
  const short = need - parseCustomPrompts(settings.customPrompts).length;
  return short > 0 ? `Add ${short} more custom ${short === 1 ? "prompt" : "prompts"}, or untick custom prompts only` : null;
}

function shuffle<T>(list: T[], rand: () => number): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function promptPool(settings: PunchlineSettings): string[] {
  const custom = parseCustomPrompts(settings.customPrompts);
  if (settings.customOnly && custom.length > 0) return custom;
  return [...new Set([...custom, ...punchlinePrompts])];
}

function drawPrompt(state: PunchlineState, rand: () => number): string {
  if (state.deck.length === 0) state.deck = shuffle(promptPool(state.settings), rand);
  return state.deck.pop() ?? punchlinePrompts[0];
}

const isFinal = (s: PunchlineState) => s.settings.lastRound === "final" && s.round === s.settings.rounds;
const isDouble = (s: PunchlineState) => s.settings.lastRound === "double" && s.round === s.settings.rounds && s.settings.rounds > 1;

/**
 * A round’s pairs: the players in a ring, prompt i to players i and i + 1, so every prompt goes to two people and
 * everyone gets two prompts with two different partners (with three players or more).
 */
export function ringPairs<T>(ids: T[]): [T, T][] {
  return ids.map((id, i) => [id, ids[(i + 1) % ids.length]] as [T, T]);
}

function startRound(state: PunchlineState, ctx: Ctx): void {
  const present = state.seats.map((s) => s.id).filter((id) => ctx.present.includes(id));
  const ids = shuffle(present.length >= minPresent ? present : state.seats.map((s) => s.id), ctx.rand);
  state.roundPoints = Object.fromEntries(state.seats.map((s) => [s.id, 0]));
  state.phase = "write";
  state.current = 0;
  state.endsAt = ctx.now + state.settings.answerTime * 1000;
  const make = (authors: string[]): Matchup => ({ prompt: drawPrompt(state, ctx.rand), authors, order: shuffle(authors, ctx.rand), answers: {}, votes: {}, points: {}, sweep: null });
  state.matchups = isFinal(state) ? [make(ids)] : ringPairs(ids).map((pair) => make(pair));
  // Shown in a different order from the ring, so nobody’s two prompts come back to back.
  if (!isFinal(state)) state.matchups = shuffle(state.matchups, ctx.rand);
}

function start(settings: PunchlineSettings, players: Seat[], ctx: Ctx): PunchlineState {
  const state: PunchlineState = {
    settings,
    seats: players.map((p) => ({ id: p.id, name: p.name })),
    scores: Object.fromEntries(players.map((p) => [p.id, 0])),
    roundPoints: {},
    round: 1,
    phase: "write",
    endsAt: 0,
    deck: shuffle(promptPool(settings), ctx.rand),
    matchups: [],
    current: 0,
  };
  startRound(state, ctx);
  return state;
}

function fillMissing(state: PunchlineState, rand: () => number): void {
  for (const m of state.matchups) {
    for (const a of m.authors) {
      if (!m.answers[a]) m.answers[a] = { text: punchlineFillers[Math.floor(rand() * punchlineFillers.length)], filler: true };
    }
  }
}

function eligibleVoters(state: PunchlineState, m: Matchup, present: string[]): string[] {
  const final = isFinal(state);
  return state.seats.map((s) => s.id).filter((id) => present.includes(id) && (final || !m.authors.includes(id)));
}

function score(state: PunchlineState, m: Matchup): void {
  const counts: Record<string, number> = Object.fromEntries(m.authors.map((a) => [a, 0]));
  for (const to of Object.values(m.votes)) if (to in counts) counts[to]++;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const points: Record<string, number> = {};
  if (isFinal(state)) {
    for (const a of m.authors) points[a] = m.answers[a]?.filler ? 0 : counts[a] * finalVotePoints;
  } else {
    const mult = isDouble(state) ? 2 : 1;
    for (const a of m.authors) {
      const sweep = total >= 2 && counts[a] === total;
      if (sweep) m.sweep = a;
      points[a] = m.answers[a]?.filler || total === 0 ? 0 : Math.round(((matchupPoints * counts[a]) / total + (sweep ? sweepBonus : 0)) * mult);
    }
  }
  m.points = points;
  for (const [id, p] of Object.entries(points)) {
    state.scores[id] = (state.scores[id] ?? 0) + p;
    state.roundPoints[id] = (state.roundPoints[id] ?? 0) + p;
  }
}

function toVote(state: PunchlineState, index: number, ctx: Ctx): void {
  state.phase = "vote";
  state.current = index;
  state.endsAt = ctx.now + (isFinal(state) ? finalVoteSeconds : voteSeconds) * 1000;
  if (eligibleVoters(state, state.matchups[index], ctx.present).length === 0) toResult(state, ctx);
}

function toResult(state: PunchlineState, ctx: Ctx): void {
  score(state, state.matchups[state.current]);
  state.phase = "result";
  state.endsAt = ctx.now + resultSeconds * 1000;
}

function advance(state: PunchlineState, ctx: Ctx): void {
  if (state.phase === "write") {
    fillMissing(state, ctx.rand);
    toVote(state, 0, ctx);
  } else if (state.phase === "vote") {
    toResult(state, ctx);
  } else if (state.phase === "result") {
    if (state.current + 1 < state.matchups.length) toVote(state, state.current + 1, ctx);
    else {
      state.phase = "tally";
      state.endsAt = ctx.now + tallySeconds * 1000;
    }
  } else if (state.phase === "tally") {
    if (state.round >= state.settings.rounds) {
      state.phase = "over";
      state.endsAt = 0;
    } else {
      state.round++;
      startRound(state, ctx);
    }
  }
}

function writeDone(state: PunchlineState, present: string[]): boolean {
  return state.matchups.every((m) => m.authors.every((a) => !present.includes(a) || !!m.answers[a]));
}

function voteDone(state: PunchlineState, present: string[]): boolean {
  const m = state.matchups[state.current];
  return eligibleVoters(state, m, present).every((id) => id in m.votes);
}

function move(state: PunchlineState, playerId: string | null, raw: unknown, ctx: MoveCtx): boolean | string {
  const mv = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  if (mv.type === "next") {
    if (!ctx.byHost) return "Only the host moves on";
    if (state.phase !== "result" && state.phase !== "tally") return "Not yet";
    advance(state, ctx);
    return true;
  }
  if (!playerId || !state.seats.some((s) => s.id === playerId)) return "You’re watching this one";
  if (mv.type === "answer") {
    if (state.phase !== "write") return "Answers are in";
    const key = mv.key;
    const m = typeof key === "number" && Number.isInteger(key) ? state.matchups[key] : undefined;
    if (!m || !m.authors.includes(playerId)) return "That isn’t your prompt";
    const text = typeof mv.text === "string" ? mv.text.trim().replace(/\s+/g, " ") : "";
    if (!text) return "Write something first";
    if (text.length > maxAnswerLength) return `Keep it under ${maxAnswerLength} characters`;
    m.answers[playerId] = { text, filler: false };
    if (writeDone(state, ctx.present)) advance(state, ctx);
    return true;
  }
  if (mv.type === "vote") {
    if (state.phase !== "vote") return "Voting is closed";
    const m = state.matchups[state.current];
    if (!isFinal(state) && m.authors.includes(playerId)) return "You can’t vote on your own answer";
    if (playerId in m.votes) return "You’ve voted";
    const key = mv.key;
    const to = typeof key === "number" && Number.isInteger(key) ? m.order[key] : undefined;
    if (!to) return "Pick an answer";
    if (to === playerId) return "You can’t vote for yourself";
    m.votes[playerId] = to;
    if (voteDone(state, ctx.present)) advance(state, ctx);
    return true;
  }
  return "Unknown move";
}

function tick(state: PunchlineState, ctx: Ctx): boolean {
  if (state.phase === "over") return false;
  if (state.seats.filter((s) => ctx.present.includes(s.id)).length < minPresent) {
    state.phase = "over";
    state.endsAt = 0;
    return true;
  }
  if (ctx.now >= state.endsAt) {
    advance(state, ctx);
    return true;
  }
  if ((state.phase === "write" && writeDone(state, ctx.present)) || (state.phase === "vote" && voteDone(state, ctx.present))) {
    advance(state, ctx);
    return true;
  }
  return false;
}

function view(state: PunchlineState, viewerId: string | null): PunchlineView {
  const final = isFinal(state);
  const m = state.matchups[state.current];
  const done = (id: string): boolean => {
    if (state.phase === "write") return state.matchups.every((x) => !x.authors.includes(id) || !!x.answers[id]);
    if (state.phase === "vote" && m) return id in m.votes;
    return false;
  };
  const revealed = state.phase === "result";
  let matchup: PunchlineView["matchup"] = null;
  if ((state.phase === "vote" || revealed) && m) {
    const by: Record<string, string[]> = Object.fromEntries(m.order.map((a) => [a, []]));
    for (const [voter, to] of Object.entries(m.votes)) by[to]?.push(voter);
    const total = Object.keys(m.votes).length;
    const isSeat = !!viewerId && state.seats.some((s) => s.id === viewerId);
    const mine = viewerId ? m.votes[viewerId] : undefined;
    matchup = {
      index: state.current,
      count: state.matchups.length,
      prompt: m.prompt,
      answers: m.order.map((a, key) => {
        const base: PunchlineAnswerView = { key, text: m.answers[a]?.text ?? "", mine: a === viewerId };
        if (!revealed) return base;
        return {
          ...base,
          authorId: a,
          filler: !!m.answers[a]?.filler,
          votes: by[a].length,
          voters: by[a],
          share: total ? Math.round((by[a].length / total) * 100) : 0,
          points: m.points[a] ?? 0,
          sweep: m.sweep === a,
        };
      }),
      canVote: isSeat && (final || !m.authors.includes(viewerId)),
      myVote: mine ? m.order.indexOf(mine) : null,
      voted: total,
      voters: final ? state.seats.length : state.seats.length - m.authors.length,
    };
  }
  return {
    phase: state.phase,
    round: state.round,
    rounds: state.settings.rounds,
    final,
    double: isDouble(state),
    lastRound: state.settings.lastRound,
    endsAt: state.endsAt,
    players: state.seats.map((s) => ({ id: s.id, name: s.name, score: state.scores[s.id] ?? 0, roundPoints: state.roundPoints[s.id] ?? 0, done: done(s.id) })),
    myPrompts:
      state.phase === "write" && viewerId
        ? state.matchups.flatMap((x, key) => (x.authors.includes(viewerId) ? [{ key, prompt: x.prompt, answer: x.answers[viewerId]?.text ?? null }] : []))
        : [],
    matchup,
  };
}

export const punchlineRules: GameRules<PunchlineState, PunchlineSettings, PunchlineView> = {
  id: "punchline",
  ready: true,
  minPlayers: 3,
  maxPlayers: 10,
  defaultSettings: defaultPunchlineSettings,
  cleanSettings,
  settingsProblem: punchlineSettingsProblem,
  start,
  move,
  tick,
  view: (state, viewerId) => view(state, viewerId),
};
