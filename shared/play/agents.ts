import { agentsWords } from "./agents-words.ts";
import type { Ctx, GameRules, MoveCtx, Seat } from "./types.ts";

export type AgentsTeam = "a" | "b";
export type AgentsKind = AgentsTeam | "none" | "trap";

export interface AgentsSettings {
  /** Grids to play. */
  rounds: number;
  /** Seconds the spymaster has for a clue; 0 is no timer. */
  clueTime: number;
  /** Seconds the team has to guess; 0 is no timer. */
  guessTime: number;
}

export const agentsChoices = {
  rounds: [1, 2, 3, 4, 5],
  clueTime: [0, 60, 90, 120, 180],
  guessTime: [0, 60, 120, 180, 240],
};

export const defaultAgentsSettings: AgentsSettings = { rounds: 1, clueTime: 0, guessTime: 0 };

export const agentsSize = 25;
export const maxClueNumber = 9;
export const maxClueLength = 24;

export interface AgentsClue {
  team: AgentsTeam;
  word: string;
  number: number;
  /** The words opened on this clue, in order. */
  opened: { word: string; kind: AgentsKind }[];
  /** The spymaster ran out of time before giving one. */
  timedOut?: boolean;
}

export type AgentsPhase = "teams" | "clue" | "guess" | "roundOver" | "over";

export interface AgentsState {
  settings: AgentsSettings;
  phase: AgentsPhase;
  round: number;
  seats: Seat[];
  teams: Record<AgentsTeam, string[]>;
  spymasters: Record<AgentsTeam, string | null>;
  words: string[];
  key: AgentsKind[];
  revealed: boolean[];
  /** The team that starts this grid (it gets 9 words). */
  startTeam: AgentsTeam;
  turn: AgentsTeam;
  clue: AgentsClue | null;
  guessesLeft: number;
  guessesMade: number;
  /** Each guesser’s picked card, before someone opens it. */
  proposals: Record<string, number>;
  log: AgentsClue[];
  endsAt?: number;
  winner: AgentsTeam | null;
  why: string;
  /** Rounds each team has won. */
  scores: Record<AgentsTeam, number>;
  /** Points each player got this round (1 on the winning team). */
  gained: Record<string, number>;
  usedWords: string[];
}

export interface AgentsCard {
  word: string;
  /** The colour, if this viewer may see it: opened, a spymaster, or the round is over. */
  kind: AgentsKind | null;
  revealed: boolean;
  /** Players who picked this card. */
  picks: string[];
}

export interface AgentsView {
  phase: AgentsPhase;
  round: number;
  rounds: number;
  teams: Record<AgentsTeam, string[]>;
  spymasters: Record<AgentsTeam, string | null>;
  cards: AgentsCard[];
  turn: AgentsTeam;
  startTeam: AgentsTeam;
  clue: AgentsClue | null;
  guessesLeft: number;
  guessesMade: number;
  left: Record<AgentsTeam, number>;
  log: AgentsClue[];
  endsAt?: number;
  winner: AgentsTeam | null;
  why: string;
  scores: Record<AgentsTeam, number>;
  gained: Record<string, number>;
  you: { team: AgentsTeam | null; spymaster: boolean };
}

export const agentsTeamNames: Record<AgentsTeam, string> = { a: "Pink", b: "Blue" };
export const otherTeam = (t: AgentsTeam): AgentsTeam => (t === "a" ? "b" : "a");
const both = ["a", "b"] as const;

function shuffle<T>(list: T[], rand: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function teamOf(state: AgentsState, id: string | null): AgentsTeam | null {
  if (!id) return null;
  return state.teams.a.includes(id) ? "a" : state.teams.b.includes(id) ? "b" : null;
}

function deal(state: AgentsState, ctx: Ctx) {
  const pool = agentsWords;
  let fresh = pool.filter((w) => !state.usedWords.includes(w));
  if (fresh.length < agentsSize) {
    state.usedWords = [];
    fresh = pool;
  }
  state.words = shuffle(fresh, ctx.rand).slice(0, agentsSize);
  state.usedWords.push(...state.words);
  const s = state.startTeam;
  const kinds: AgentsKind[] = [...Array<AgentsKind>(9).fill(s), ...Array<AgentsKind>(8).fill(otherTeam(s)), ...Array<AgentsKind>(7).fill("none"), "trap"];
  state.key = shuffle(kinds, ctx.rand);
  state.revealed = Array<boolean>(agentsSize).fill(false);
  state.log = [];
  state.proposals = {};
  state.winner = null;
  state.why = "";
  state.gained = {};
}

function wordsLeft(state: AgentsState, team: AgentsTeam): number {
  return state.key.filter((k, i) => k === team && !state.revealed[i]).length;
}

function beginTurn(state: AgentsState, team: AgentsTeam, ctx: Ctx) {
  state.phase = "clue";
  state.turn = team;
  state.clue = null;
  state.guessesLeft = 0;
  state.guessesMade = 0;
  state.proposals = {};
  state.endsAt = state.settings.clueTime ? ctx.now + state.settings.clueTime * 1000 : undefined;
}

function endRound(state: AgentsState, winner: AgentsTeam | null, why: string) {
  state.phase = "roundOver";
  state.winner = winner;
  state.why = why;
  state.endsAt = undefined;
  state.proposals = {};
  state.gained = {};
  for (const t of both) for (const id of state.teams[t]) state.gained[id] = t === winner ? 1 : 0;
  if (winner) state.scores[winner] += 1;
}

/** Keeps spymasters to people who are here; on the team screen, also drops who left and seats who came back. */
function settleTeams(state: AgentsState, present: string[]): boolean {
  let changed = false;
  if (state.phase === "teams") {
    for (const t of both) {
      const kept = state.teams[t].filter((id) => present.includes(id));
      if (kept.length !== state.teams[t].length) {
        state.teams[t] = kept;
        changed = true;
      }
    }
    for (const seat of state.seats) {
      if (present.includes(seat.id) && !teamOf(state, seat.id)) {
        state.teams[state.teams.a.length <= state.teams.b.length ? "a" : "b"].push(seat.id);
        changed = true;
      }
    }
  }
  for (const t of both) {
    const spy = state.spymasters[t];
    if (spy && state.teams[t].includes(spy) && present.includes(spy)) continue;
    const next = state.teams[t].find((id) => present.includes(id)) ?? null;
    if (next !== spy) {
      state.spymasters[t] = next;
      changed = true;
    }
  }
  return changed;
}

function reveal(state: AgentsState, index: number, ctx: Ctx) {
  const team = state.turn;
  const kind = state.key[index];
  state.revealed[index] = true;
  state.proposals = {};
  state.guessesMade += 1;
  state.clue?.opened.push({ word: state.words[index], kind });
  if (kind === "trap") return endRound(state, otherTeam(team), `${agentsTeamNames[team]} opened the trap`);
  for (const t of both) {
    if (wordsLeft(state, t) === 0) {
      return endRound(state, t, t === team ? `${agentsTeamNames[t]} found every agent` : `${agentsTeamNames[team]} opened ${agentsTeamNames[t]}’s last agent`);
    }
  }
  if (kind !== team) return beginTurn(state, otherTeam(team), ctx);
  state.guessesLeft -= 1;
  if (state.guessesLeft <= 0) beginTurn(state, otherTeam(team), ctx);
}

const fold = (word: string) => word.toLocaleLowerCase().normalize("NFC");

/** Why this clue can’t be given, or null. */
export function clueProblem(clue: string, words: string[], revealed: boolean[]): string | null {
  if (!clue) return "Type a clue";
  if (/\s/.test(clue)) return "One word only";
  if (clue.length > maxClueLength) return "That clue is too long";
  if (!/^[\p{L}\p{N}'’-]+$/u.test(clue)) return "Letters only";
  const c = fold(clue);
  for (let i = 0; i < words.length; i++) {
    if (revealed[i]) continue;
    const w = fold(words[i]);
    if (c === w) return "That word is on the grid";
    if (c.length >= 3 && w.length >= 3 && (c.includes(w) || w.includes(c))) return `Too close to “${words[i]}” on the grid`;
  }
  return null;
}

type Move =
  | { t: "team"; player: string; team: AgentsTeam }
  | { t: "spymaster"; player: string }
  | { t: "shuffle" }
  | { t: "start" }
  | { t: "clue"; word: string; number: number }
  | { t: "pick"; index: number }
  | { t: "open"; index: number }
  | { t: "unpick" }
  | { t: "pass" }
  | { t: "next" };

const isTeam = (v: unknown): v is AgentsTeam => v === "a" || v === "b";

function randomTeams(state: AgentsState, ids: string[], ctx: Ctx) {
  const order = shuffle(ids, ctx.rand);
  const half = Math.ceil(order.length / 2);
  const first: AgentsTeam = ctx.rand() < 0.5 ? "a" : "b";
  state.teams[first] = order.slice(0, half);
  state.teams[otherTeam(first)] = order.slice(half);
  state.spymasters = { a: state.teams.a[0] ?? null, b: state.teams.b[0] ?? null };
}

export const agentsRules: GameRules<AgentsState, AgentsSettings, AgentsView> = {
  id: "agents",
  ready: true,
  minPlayers: 4,
  maxPlayers: 10,
  defaultSettings: defaultAgentsSettings,

  cleanSettings(raw) {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof AgentsSettings, unknown>>;
    const pick = (value: unknown, options: number[], fallback: number) => (typeof value === "number" && options.includes(value) ? value : fallback);
    return {
      rounds: pick(r.rounds, agentsChoices.rounds, defaultAgentsSettings.rounds),
      clueTime: pick(r.clueTime, agentsChoices.clueTime, defaultAgentsSettings.clueTime),
      guessTime: pick(r.guessTime, agentsChoices.guessTime, defaultAgentsSettings.guessTime),
    };
  },

  settingsProblem(_settings, players) {
    return players < 4 ? "Agents needs at least 4 players: two teams of two" : null;
  },

  start(settings, players, ctx) {
    const state: AgentsState = {
      settings,
      phase: "teams",
      round: 1,
      seats: players,
      teams: { a: [], b: [] },
      spymasters: { a: null, b: null },
      words: [],
      key: [],
      revealed: [],
      startTeam: ctx.rand() < 0.5 ? "a" : "b",
      turn: "a",
      clue: null,
      guessesLeft: 0,
      guessesMade: 0,
      proposals: {},
      log: [],
      winner: null,
      why: "",
      scores: { a: 0, b: 0 },
      gained: {},
      usedWords: [],
    };
    const here = players.map((p) => p.id).filter((id) => ctx.present.includes(id));
    randomTeams(state, here.length ? here : players.map((p) => p.id), ctx);
    state.turn = state.startTeam;
    return state;
  },

  move(state, playerId, raw, ctx: MoveCtx) {
    if (!raw || typeof raw !== "object") return "Unknown move";
    const move = raw as Move;
    const myTeam = teamOf(state, playerId);

    switch (move.t) {
      case "team": {
        if (state.phase !== "teams") return "Teams are set for this round";
        if (typeof move.player !== "string" || !isTeam(move.team)) return "Unknown move";
        if (!ctx.byHost && move.player !== playerId) return "Only the host moves other people";
        const from = teamOf(state, move.player);
        if (!from) return "They aren’t in this game";
        if (from === move.team) return false;
        state.teams[from] = state.teams[from].filter((id) => id !== move.player);
        state.teams[move.team].push(move.player);
        settleTeams(state, ctx.present);
        return true;
      }
      case "spymaster": {
        if (state.phase !== "teams") return "Spymasters are set for this round";
        if (typeof move.player !== "string") return "Unknown move";
        if (!ctx.byHost && move.player !== playerId) return "Only the host picks other spymasters";
        const team = teamOf(state, move.player);
        if (!team) return "They aren’t in this game";
        if (state.spymasters[team] === move.player) return false;
        state.spymasters[team] = move.player;
        return true;
      }
      case "shuffle": {
        if (state.phase !== "teams") return "Teams are set for this round";
        if (!ctx.byHost) return "Only the host shuffles the teams";
        randomTeams(state, state.seats.map((s) => s.id).filter((id) => ctx.present.includes(id)), ctx);
        return true;
      }
      case "start": {
        if (state.phase !== "teams") return "The round has started";
        if (!ctx.byHost) return "Only the host starts the round";
        settleTeams(state, ctx.present);
        for (const t of both) {
          if (state.teams[t].length < 2) return `${agentsTeamNames[t]} needs at least 2 players`;
          if (!state.spymasters[t]) return `${agentsTeamNames[t]} needs a spymaster`;
        }
        deal(state, ctx);
        beginTurn(state, state.startTeam, ctx);
        return true;
      }
      case "clue": {
        if (state.phase !== "clue") return "It isn’t time for a clue";
        if (!playerId || state.spymasters[state.turn] !== playerId) return "Only this team’s spymaster gives the clue";
        if (typeof move.word !== "string" || typeof move.number !== "number" || !Number.isInteger(move.number)) return "Unknown move";
        const word = move.word.trim();
        const problem = clueProblem(word, state.words, state.revealed);
        if (problem) return problem;
        if (move.number < 1 || move.number > maxClueNumber) return `Pick a number from 1 to ${maxClueNumber}`;
        state.clue = { team: state.turn, word, number: move.number, opened: [] };
        state.log.push(state.clue);
        state.phase = "guess";
        state.guessesLeft = move.number + 1;
        state.guessesMade = 0;
        state.proposals = {};
        state.endsAt = state.settings.guessTime ? ctx.now + state.settings.guessTime * 1000 : undefined;
        return true;
      }
      case "pick":
      case "open":
      case "unpick":
      case "pass": {
        if (state.phase !== "guess") return "It isn’t time to guess";
        if (!playerId || myTeam !== state.turn) return "It’s the other team’s turn";
        if (state.spymasters[state.turn] === playerId) return "The spymaster can’t guess";
        if (move.t === "pass") {
          if (state.guessesMade === 0) return "Open at least one word first";
          beginTurn(state, otherTeam(state.turn), ctx);
          return true;
        }
        if (move.t === "unpick") {
          if (state.proposals[playerId] === undefined) return false;
          delete state.proposals[playerId];
          return true;
        }
        const index = move.index;
        if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= agentsSize) return "Unknown word";
        if (state.revealed[index]) return "That word is open";
        if (state.proposals[playerId] === index) {
          reveal(state, index, ctx);
          return true;
        }
        if (move.t === "open") return "Pick it first";
        state.proposals[playerId] = index;
        return true;
      }
      case "next": {
        if (!ctx.byHost) return "Only the host moves on";
        if (state.phase !== "roundOver") return false;
        if (state.round >= state.settings.rounds) {
          state.phase = "over";
          return true;
        }
        state.round += 1;
        state.startTeam = otherTeam(state.startTeam);
        state.turn = state.startTeam;
        for (const t of both) {
          const team = state.teams[t];
          const at = team.indexOf(state.spymasters[t] ?? "");
          state.spymasters[t] = team.length ? team[(at + 1) % team.length] : null;
        }
        state.phase = "teams";
        state.words = [];
        state.key = [];
        state.revealed = [];
        state.log = [];
        state.clue = null;
        state.winner = null;
        state.why = "";
        state.gained = {};
        settleTeams(state, ctx.present);
        return true;
      }
      default:
        return "Unknown move";
    }
  },

  tick(state, ctx) {
    if (state.phase === "over" || state.phase === "roundOver") return false;
    let changed = settleTeams(state, ctx.present);
    if (state.phase === "clue" || state.phase === "guess") {
      for (const id of Object.keys(state.proposals)) {
        if (!ctx.present.includes(id)) {
          delete state.proposals[id];
          changed = true;
        }
      }
      for (const t of both) {
        const here = state.teams[t].filter((id) => ctx.present.includes(id)).length;
        if (here === 0) {
          endRound(state, otherTeam(t), `Everyone on ${agentsTeamNames[t]} left`);
          return true;
        }
        if (here < 2) {
          endRound(state, null, `Too few players left on ${agentsTeamNames[t]}`);
          return true;
        }
      }
      if (state.endsAt !== undefined && ctx.now >= state.endsAt) {
        if (state.phase === "clue") state.log.push({ team: state.turn, word: "", number: 0, opened: [], timedOut: true });
        beginTurn(state, otherTeam(state.turn), ctx);
        return true;
      }
    }
    return changed;
  },

  view(state, viewerId) {
    const team = teamOf(state, viewerId);
    const spymaster = !!viewerId && team !== null && state.spymasters[team] === viewerId && state.phase !== "teams";
    const showAll = state.phase === "roundOver" || state.phase === "over";
    const picks = new Map<number, string[]>();
    for (const [id, index] of Object.entries(state.proposals)) picks.set(index, [...(picks.get(index) ?? []), id]);
    const dealt = state.words.length > 0;
    return {
      phase: state.phase,
      round: state.round,
      rounds: state.settings.rounds,
      teams: state.teams,
      spymasters: state.spymasters,
      cards: state.words.map((word, i) => ({
        word,
        kind: state.revealed[i] || spymaster || showAll ? state.key[i] : null,
        revealed: state.revealed[i],
        picks: picks.get(i) ?? [],
      })),
      turn: state.turn,
      startTeam: state.startTeam,
      clue: state.clue,
      guessesLeft: state.guessesLeft,
      guessesMade: state.guessesMade,
      left: { a: dealt ? wordsLeft(state, "a") : 0, b: dealt ? wordsLeft(state, "b") : 0 },
      log: state.log,
      endsAt: state.endsAt,
      winner: state.winner,
      why: state.why,
      scores: state.scores,
      gained: state.gained,
      you: { team, spymaster },
    };
  },
};
