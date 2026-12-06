import { dialScales, type Scale } from "./dial-scales.ts";
import type { Ctx, GameRules, MoveCtx, Seat } from "./types.ts";

export interface DialSettings {
  /** Points a team needs to win. */
  goal: number;
  /** Seconds the reader has to give a clue; 0 is no limit. */
  clueTime: number;
  /** Seconds the team has to lock the dial; 0 is no limit. */
  dialTime: number;
}

export const dialChoices = {
  goal: [5, 7, 10, 15, 20],
  clueTime: [0, 30, 60, 90, 120],
  dialTime: [0, 60, 90, 120, 180],
};

export const defaultDialSettings: DialSettings = { goal: 10, clueTime: 60, dialTime: 0 };

/** Half widths of the bands around the target, on a 0–100 dial. */
export const bands = { bullseye: 2.5, near: 6.5, edge: 10.5 };
export const revealSeconds = 20;
export const maxClueLength = 60;
export const rerollsPerTurn = 2;
/** Up to this many players play as one team. */
export const soloMax = 3;

export type DialPhase = "teams" | "clue" | "dial" | "call" | "reveal" | "over";
export type Side = "left" | "right";

export interface DialResult {
  points: number;
  /** The other team’s call was right (null: nobody called, or one team). */
  callRight: boolean | null;
  /** The reader’s team plays again: it hit the bullseye and is still behind. */
  catchUp: boolean;
  /** Points each player got this turn (their team’s). */
  gained: Record<string, number>;
}

interface Team {
  members: string[];
  score: number;
  /** Index into members of the next reader. */
  next: number;
}

export interface DialState {
  settings: DialSettings;
  solo: boolean;
  teams: Team[];
  phase: DialPhase;
  active: number;
  readerId: string | null;
  scale: Scale;
  target: number;
  clue: string;
  needle: number;
  movedBy: string | null;
  lockedBy: string | null;
  call: { side: Side; by: string } | null;
  endsAt: number | null;
  result: DialResult | null;
  rerolls: number;
  turn: number;
  deck: number[];
  notice: string | null;
  names: Record<string, string>;
}

export interface DialView {
  phase: DialPhase;
  solo: boolean;
  goal: number;
  turn: number;
  teams: { members: string[]; score: number }[];
  myTeam: number | null;
  active: number;
  readerId: string | null;
  scale: Scale | null;
  /** Only the reader sees it before the reveal. */
  target: number | null;
  clue: string | null;
  needle: number;
  movedBy: string | null;
  lockedBy: string | null;
  call: { side: Side; by: string } | null;
  endsAt: number | null;
  result: DialResult | null;
  rerollsLeft: number;
  notice: string | null;
  clueTime: number;
  dialTime: number;
}

export function pointsFor(needle: number, target: number): number {
  const d = Math.abs(needle - target);
  return d <= bands.bullseye ? 4 : d <= bands.near ? 3 : d <= bands.edge ? 2 : 0;
}

function shuffle<T>(list: T[], rand: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function drawScale(s: DialState, rand: () => number) {
  const list = dialScales;
  if (s.deck.length === 0) s.deck = shuffle(list.map((_, i) => i), rand);
  s.scale = list[s.deck.pop()!];
  // Whole and half steps between 4 and 96, so the bands mostly fit on the dial.
  s.target = Math.round((4 + rand() * 92) * 2) / 2;
}

function presentIn(team: Team, present: string[]): string[] {
  return team.members.filter((id) => present.includes(id));
}

const otherTeam = (s: DialState) => (s.solo ? null : 1 - s.active);

function guessers(s: DialState, present: string[]): string[] {
  return presentIn(s.teams[s.active], present).filter((id) => id !== s.readerId);
}

/** Starts a turn for `prefer` (or the other team if it can’t play); ends the game when nobody can. */
function startTurn(s: DialState, prefer: number, ctx: Ctx) {
  const order = s.solo ? [0] : [prefer, 1 - prefer];
  const team = order.find((t) => presentIn(s.teams[t], ctx.present).length >= 2);
  if (team === undefined) {
    s.phase = "over";
    s.endsAt = null;
    return;
  }
  const t = s.teams[team];
  let reader = t.members[0];
  for (let i = 0; i < t.members.length; i++) {
    const at = (t.next + i) % t.members.length;
    if (ctx.present.includes(t.members[at])) {
      reader = t.members[at];
      t.next = (at + 1) % t.members.length;
      break;
    }
  }
  s.active = team;
  s.readerId = reader;
  s.phase = "clue";
  s.clue = "";
  s.needle = 50;
  s.movedBy = null;
  s.lockedBy = null;
  s.call = null;
  s.result = null;
  s.rerolls = 0;
  s.turn += 1;
  s.endsAt = s.settings.clueTime ? ctx.now + s.settings.clueTime * 1000 : null;
  drawScale(s, ctx.rand);
}

function lock(s: DialState, by: string | null, ctx: Ctx) {
  s.lockedBy = by;
  if (s.solo || !presentIn(s.teams[otherTeam(s)!], ctx.present).length) reveal(s, ctx);
  else {
    s.phase = "call";
    s.endsAt = null;
  }
}

function reveal(s: DialState, ctx: Ctx) {
  const points = pointsFor(s.needle, s.target);
  const other = otherTeam(s);
  const callRight = other === null || !s.call ? null : s.call.side === "left" ? s.target < s.needle : s.target > s.needle;
  s.teams[s.active].score += points;
  if (other !== null && callRight) s.teams[other].score += 1;
  const gained: Record<string, number> = {};
  s.teams.forEach((team, i) => {
    for (const id of team.members) gained[id] = i === s.active ? points : callRight ? 1 : 0;
  });
  const catchUp = other !== null && points === 4 && s.teams[s.active].score < s.teams[other].score && s.teams[other].score < s.settings.goal;
  s.result = { points, callRight, catchUp, gained };
  s.phase = "reveal";
  s.endsAt = ctx.now + revealSeconds * 1000;
}

function next(s: DialState, ctx: Ctx) {
  s.notice = null;
  if (s.teams.some((t) => t.score >= s.settings.goal)) {
    s.phase = "over";
    s.endsAt = null;
    return;
  }
  const again = s.result?.catchUp ?? false;
  startTurn(s, s.solo || again ? s.active : 1 - s.active, ctx);
}

function split(ids: string[], rand: () => number): Team[] {
  const mixed = shuffle(ids, rand);
  const half = Math.ceil(mixed.length / 2);
  return [
    { members: mixed.slice(0, half), score: 0, next: 0 },
    { members: mixed.slice(half), score: 0, next: 0 },
  ];
}

export const dialRules: GameRules<DialState, DialSettings, DialView> = {
  id: "dial",
  ready: true,
  minPlayers: 2,
  maxPlayers: 10,
  defaultSettings: defaultDialSettings,

  cleanSettings(raw) {
    const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const pick = (value: unknown, options: number[], fallback: number) => (typeof value === "number" && options.includes(value) ? value : fallback);
    return {
      goal: pick(r.goal, dialChoices.goal, defaultDialSettings.goal),
      clueTime: pick(r.clueTime, dialChoices.clueTime, defaultDialSettings.clueTime),
      dialTime: pick(r.dialTime, dialChoices.dialTime, defaultDialSettings.dialTime),
    };
  },

  settingsProblem(_settings, players) {
    return players < 2 ? "Needs at least 2 players" : null;
  },

  start(settings, players: Seat[], ctx) {
    const ids = players.map((p) => p.id);
    const solo = ids.length <= soloMax;
    const s: DialState = {
      settings,
      solo,
      teams: solo ? [{ members: shuffle(ids, ctx.rand), score: 0, next: 0 }] : split(ids, ctx.rand),
      phase: "teams",
      active: 0,
      readerId: null,
      scale: ["", ""],
      target: 50,
      clue: "",
      needle: 50,
      movedBy: null,
      lockedBy: null,
      call: null,
      endsAt: null,
      result: null,
      rerolls: 0,
      turn: 0,
      deck: [],
      notice: null,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
    };
    if (solo) startTurn(s, 0, ctx);
    return s;
  },

  move(s, playerId, raw, ctx: MoveCtx) {
    if (!raw || typeof raw !== "object") return "That move makes no sense";
    const m = raw as Record<string, unknown>;
    const teamOf = (id: string | null) => (id === null ? -1 : s.teams.findIndex((t) => t.members.includes(id)));

    switch (m.t) {
      case "swap": {
        if (s.phase !== "teams") return "Teams are set";
        const id = m.id;
        if (typeof id !== "string") return "Who?";
        const from = teamOf(id);
        if (from < 0) return "They’re not playing";
        if (!ctx.byHost && playerId !== id) return "Only the host can move other people";
        s.teams[from].members = s.teams[from].members.filter((x) => x !== id);
        s.teams[1 - from].members.push(id);
        return true;
      }
      case "shuffle": {
        if (s.phase !== "teams") return "Teams are set";
        if (!ctx.byHost) return "Only the host can shuffle";
        s.teams = split(
          s.teams.flatMap((t) => t.members),
          ctx.rand,
        );
        return true;
      }
      case "go": {
        if (s.phase !== "teams") return false;
        if (!ctx.byHost) return "Only the host can start";
        if (s.teams.some((t) => t.members.length < 2)) return "Each team needs at least 2 players";
        startTurn(s, ctx.rand() < 0.5 ? 0 : 1, ctx);
        return true;
      }
      case "clue": {
        if (s.phase !== "clue") return "Not now";
        if (playerId !== s.readerId) return "Only the reader gives the clue";
        const text = typeof m.text === "string" ? m.text.trim().replace(/\s+/g, " ").slice(0, maxClueLength) : "";
        if (!text) return "Type a clue";
        s.clue = text;
        s.notice = null;
        s.phase = "dial";
        s.endsAt = s.settings.dialTime ? ctx.now + s.settings.dialTime * 1000 : null;
        return true;
      }
      case "reroll": {
        if (s.phase !== "clue") return "Not now";
        if (playerId !== s.readerId) return "Only the reader can change the scale";
        if (s.rerolls >= rerollsPerTurn) return "No new scales left this turn";
        s.rerolls += 1;
        drawScale(s, ctx.rand);
        return true;
      }
      case "turn": {
        if (s.phase !== "dial") return "Not now";
        if (playerId === null || playerId === s.readerId || teamOf(playerId) !== s.active) return "Only the reader’s team turns the dial";
        const value = m.value;
        if (typeof value !== "number" || !Number.isFinite(value)) return "Bad value";
        const v = Math.round(Math.max(0, Math.min(100, value)) * 10) / 10;
        if (v === s.needle && s.movedBy === playerId) return false;
        s.needle = v;
        s.movedBy = playerId;
        return true;
      }
      case "lock": {
        if (s.phase !== "dial") return "Not now";
        if (playerId === null || playerId === s.readerId || teamOf(playerId) !== s.active) return "Only the reader’s team locks the dial";
        lock(s, playerId, ctx);
        return true;
      }
      case "call": {
        if (s.phase !== "call") return "Not now";
        const other = otherTeam(s);
        if (playerId === null || other === null || teamOf(playerId) !== other) return "Only the other team calls";
        if (m.side !== "left" && m.side !== "right") return "Left or right?";
        s.call = { side: m.side, by: playerId };
        reveal(s, ctx);
        return true;
      }
      case "next": {
        if (s.phase !== "reveal") return false;
        if (!ctx.byHost) return "The host moves on";
        next(s, ctx);
        return true;
      }
      default:
        return "Unknown move";
    }
  },

  tick(s, ctx) {
    const expired = s.endsAt !== null && ctx.now >= s.endsAt;
    switch (s.phase) {
      case "clue": {
        const reader = s.readerId;
        if (reader && !ctx.present.includes(reader)) {
          s.notice = `${s.names[reader] ?? "The reader"} left, so the turn passed on`;
          startTurn(s, s.active, ctx);
          return true;
        }
        if (expired) {
          s.notice = `${s.names[reader ?? ""] ?? "The reader"} ran out of time`;
          startTurn(s, s.solo ? 0 : 1 - s.active, ctx);
          return true;
        }
        return false;
      }
      case "dial":
        if (expired || guessers(s, ctx.present).length === 0) {
          lock(s, null, ctx);
          return true;
        }
        return false;
      case "call":
        if (!presentIn(s.teams[otherTeam(s)!], ctx.present).length) {
          reveal(s, ctx);
          return true;
        }
        return false;
      case "reveal":
        if (expired) {
          next(s, ctx);
          return true;
        }
        return false;
      default:
        return false;
    }
  },

  view(s, viewerId) {
    const myTeam = viewerId === null ? -1 : s.teams.findIndex((t) => t.members.includes(viewerId));
    const shown = s.phase === "reveal" || s.phase === "over";
    const reader = viewerId !== null && viewerId === s.readerId;
    const playing = s.turn > 0;
    return {
      phase: s.phase,
      solo: s.solo,
      goal: s.settings.goal,
      turn: s.turn,
      teams: s.teams.map((t) => ({ members: [...t.members], score: t.score })),
      myTeam: myTeam < 0 ? null : myTeam,
      active: s.active,
      readerId: playing ? s.readerId : null,
      scale: playing ? s.scale : null,
      target: playing && (shown || reader) ? s.target : null,
      clue: s.phase === "clue" || !playing ? null : s.clue || null,
      needle: s.needle,
      movedBy: s.movedBy,
      lockedBy: s.lockedBy,
      call: s.call,
      endsAt: s.endsAt,
      result: s.result,
      rerollsLeft: reader && s.phase === "clue" ? rerollsPerTurn - s.rerolls : 0,
      notice: s.notice,
      clueTime: s.settings.clueTime,
      dialTime: s.settings.dialTime,
    };
  },
};
