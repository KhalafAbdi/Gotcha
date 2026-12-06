import type { Ctx, GameRules, MoveCtx, Seat } from "./types.ts";

/** Saltmarsh, a fishing village. Raiders come off the water at night; a lookout watches, a healer tends. */
export type NightRole = "raider" | "lookout" | "healer" | "villager";
export type Side = "village" | "raiders";
export type NightPhase = "roles" | "night" | "dawn" | "day" | "vote" | "verdict" | "over";
export type NightAct = "raid" | "look" | "heal" | "sleep";

export interface NightfallSettings {
  /** Seconds of talk before the vote. */
  discussion: number;
  lookout: boolean;
  healer: boolean;
  /** Show a player’s role to everyone when they’re taken or banished. */
  revealRoles: boolean;
}

export const nightfallChoices = { discussion: [60, 90, 120, 180, 240, 300] };

export const defaultNightfallSettings: NightfallSettings = { discussion: 120, lookout: true, healer: true, revealRoles: true };

export const nightfallTimes = {
  roles: 30_000,
  night: 75_000,
  /** Once everyone has acted, a moment to change a pick before the night ends. */
  settle: 2_500,
  dawn: 10_000,
  vote: 60_000,
  voteSettle: 1_500,
  verdict: 12_000,
};

export function raidersFor(players: number): number {
  return players >= 10 ? 3 : players >= 7 ? 2 : 1;
}

export const sideOf = (role: NightRole): Side => (role === "raider" ? "raiders" : "village");

interface Player {
  id: string;
  name: string;
  role: NightRole;
  alive: boolean;
  out?: { how: "taken" | "banished"; round: number };
}

export interface Check {
  round: number;
  target: string;
  side: Side;
}

export interface NightRecord {
  round: number;
  raiders: Record<string, string>;
  lookout?: string;
  healer?: string;
  taken: string | null;
  saved: boolean;
}

export interface NightfallState {
  settings: NightfallSettings;
  players: Player[];
  phase: NightPhase;
  round: number;
  endsAt?: number;
  ready: string[];
  /** Tonight’s picks by player: a target, or "sleep" for a villager’s tap. */
  acts: Record<string, string>;
  settleAt?: number;
  /** The healer’s last guarded player: never twice in a row. */
  lastProtected?: string;
  checks: Check[];
  dawn?: { taken: string | null; saved: boolean };
  votes: Record<string, string>;
  voteSettleAt?: number;
  verdict?: { banished: string | null; votes: Record<string, string> };
  winner?: Side;
  history: NightRecord[];
}

export interface NightfallPlayerView {
  id: string;
  alive: boolean;
  /** Only when this viewer may know it. */
  role?: NightRole;
  out?: { how: "taken" | "banished"; round: number };
  /** Ready (roles, day) or voted (vote): never whom. */
  done: boolean;
}

export interface NightfallView {
  phase: NightPhase;
  round: number;
  endsAt?: number;
  settings: NightfallSettings;
  counts: Record<NightRole, number>;
  players: NightfallPlayerView[];
  you: { role: NightRole; alive: boolean } | null;
  /** Out of the game (or the game is over): sees everything. */
  spectator: boolean;
  /** Every raider, if you’re one. */
  team: string[];
  night: {
    act: NightAct | null;
    options: string[];
    /** Your pick, or "sleep". */
    mine: string | null;
    /** Raiders see each other’s picks; spectators see every pick. */
    picks: Record<string, string>;
    lookoutPick?: string;
    healerPick?: string;
    /** Living players still to act. */
    waiting: number;
    /** The healer can’t guard this one tonight. */
    blocked?: string;
    settling: boolean;
  } | null;
  /** The lookout’s findings, to the lookout and spectators. */
  checks: Check[];
  dawn: { taken: string | null; saved: boolean } | null;
  vote: { mine: string | null; voted: number; voters: number; votes?: Record<string, string> } | null;
  verdict: { banished: string | null; votes: Record<string, string> } | null;
  winner: Side | null;
  history: NightRecord[];
}

type State = NightfallState;

const has = (list: string[], id: string) => list.includes(id);

function shuffle<T>(items: T[], rand: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function cleanNightfallSettings(raw: unknown): NightfallSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = defaultNightfallSettings;
  return {
    discussion: nightfallChoices.discussion.includes(r.discussion as number) ? (r.discussion as number) : d.discussion,
    lookout: typeof r.lookout === "boolean" ? r.lookout : d.lookout,
    healer: typeof r.healer === "boolean" ? r.healer : d.healer,
    revealRoles: typeof r.revealRoles === "boolean" ? r.revealRoles : d.revealRoles,
  };
}

function start(settings: NightfallSettings, seats: Seat[], ctx: Ctx): State {
  const order = shuffle(seats, ctx.rand);
  const roles: NightRole[] = [];
  for (let i = 0; i < raidersFor(seats.length); i++) roles.push("raider");
  if (settings.lookout) roles.push("lookout");
  if (settings.healer) roles.push("healer");
  while (roles.length < seats.length) roles.push("villager");
  const byId = new Map(order.map((s, i) => [s.id, roles[i]]));
  return {
    settings,
    players: seats.map((s) => ({ id: s.id, name: s.name, role: byId.get(s.id)!, alive: true })),
    phase: "roles",
    round: 0,
    endsAt: ctx.now + nightfallTimes.roles,
    ready: [],
    acts: {},
    checks: [],
    votes: {},
    history: [],
  };
}

const living = (s: State) => s.players.filter((p) => p.alive);
const find = (s: State, id: string | null | undefined) => (id ? s.players.find((p) => p.id === id) : undefined);

export function winnerOf(s: State): Side | null {
  const alive = living(s);
  const raiders = alive.filter((p) => p.role === "raider").length;
  if (raiders === 0) return "village";
  if (raiders >= alive.length - raiders) return "raiders";
  return null;
}

const actFor = (p: Player): NightAct => (p.role === "raider" ? "raid" : p.role === "lookout" ? "look" : p.role === "healer" ? "heal" : "sleep");

function optionsFor(s: State, p: Player): string[] {
  const alive = living(s);
  switch (actFor(p)) {
    case "raid":
      return alive.filter((o) => o.role !== "raider").map((o) => o.id);
    case "look":
      return alive.filter((o) => o.id !== p.id).map((o) => o.id);
    case "heal":
      return alive.filter((o) => o.id !== s.lastProtected).map((o) => o.id);
    default:
      return [];
  }
}

function toNight(s: State, now: number) {
  s.phase = "night";
  s.round += 1;
  s.acts = {};
  s.settleAt = undefined;
  s.ready = [];
  s.endsAt = now + nightfallTimes.night;
}

/** End the game if a side has won, else go on. */
function endOr(s: State, next: () => void) {
  const w = winnerOf(s);
  if (w) {
    s.winner = w;
    s.phase = "over";
    s.endsAt = undefined;
  } else next();
}

function mostPicked(picks: string[]): string[] {
  const tally = new Map<string, number>();
  for (const t of picks) tally.set(t, (tally.get(t) ?? 0) + 1);
  const top = Math.max(0, ...tally.values());
  return [...tally.entries()].filter(([, n]) => n === top && top > 0).map(([id]) => id);
}

function resolveNight(s: State, now: number, rand: () => number) {
  const alive = living(s);
  const raidPicks: Record<string, string> = {};
  for (const r of alive.filter((p) => p.role === "raider")) {
    const pick = s.acts[r.id];
    if (pick && find(s, pick)?.alive) raidPicks[r.id] = pick;
  }
  // The raiders’ most-picked door; a split is settled by chance.
  const tied = mostPicked(Object.values(raidPicks));
  const target = tied.length ? tied[Math.floor(rand() * tied.length)] : null;

  const lookout = alive.find((p) => p.role === "lookout");
  const healer = alive.find((p) => p.role === "healer");
  const look = lookout ? s.acts[lookout.id] : undefined;
  const heal = healer ? s.acts[healer.id] : undefined;
  const seen = find(s, look);
  if (seen) s.checks.push({ round: s.round, target: seen.id, side: sideOf(seen.role) });
  s.lastProtected = healer ? heal : undefined;

  const saved = target !== null && heal === target;
  const taken = target !== null && !saved ? target : null;
  const victim = find(s, taken);
  if (victim) {
    victim.alive = false;
    victim.out = { how: "taken", round: s.round };
  }
  s.history.push({ round: s.round, raiders: raidPicks, lookout: look, healer: heal, taken, saved });
  s.dawn = { taken, saved };
  s.settleAt = undefined;
  s.phase = "dawn";
  s.endsAt = now + nightfallTimes.dawn;
}

function toDay(s: State, now: number) {
  s.phase = "day";
  s.ready = [];
  s.endsAt = now + s.settings.discussion * 1000;
}

function toVote(s: State, now: number) {
  s.phase = "vote";
  s.votes = {};
  s.voteSettleAt = undefined;
  s.endsAt = now + nightfallTimes.vote;
}

function resolveVote(s: State, now: number) {
  const tied = mostPicked(Object.values(s.votes));
  const banished = tied.length === 1 && tied[0] !== "skip" ? tied[0] : null;
  const p = find(s, banished);
  if (p) {
    p.alive = false;
    p.out = { how: "banished", round: s.round };
  }
  s.verdict = { banished, votes: { ...s.votes } };
  s.phase = "verdict";
  s.voteSettleAt = undefined;
  s.endsAt = now + nightfallTimes.verdict;
}

/** Who must act now: living and in the room. */
const due = (s: State, present: string[]) => living(s).filter((p) => has(present, p.id));

function advance(s: State, ctx: Ctx): boolean {
  const { now } = ctx;
  const timeUp = s.endsAt !== undefined && now >= s.endsAt;
  switch (s.phase) {
    case "roles":
      if (timeUp || due(s, ctx.present).every((p) => has(s.ready, p.id))) {
        toNight(s, now);
        return true;
      }
      return false;
    case "night": {
      const everyone = due(s, ctx.present).every((p) => s.acts[p.id] !== undefined);
      if (timeUp || (s.settleAt !== undefined && now >= s.settleAt)) {
        resolveNight(s, now, ctx.rand);
        return true;
      }
      if (everyone && s.settleAt === undefined) {
        s.settleAt = now + nightfallTimes.settle;
        return true;
      }
      if (!everyone && s.settleAt !== undefined) {
        s.settleAt = undefined;
        return true;
      }
      return false;
    }
    case "dawn":
      if (timeUp) {
        endOr(s, () => toDay(s, now));
        return true;
      }
      return false;
    case "day": {
      const here = due(s, ctx.present);
      if (timeUp || (here.length > 0 && here.every((p) => has(s.ready, p.id)))) {
        toVote(s, now);
        return true;
      }
      return false;
    }
    case "vote": {
      const everyone = due(s, ctx.present).every((p) => s.votes[p.id] !== undefined);
      if (timeUp || (s.voteSettleAt !== undefined && now >= s.voteSettleAt)) {
        resolveVote(s, now);
        return true;
      }
      if (everyone && s.voteSettleAt === undefined) {
        s.voteSettleAt = now + nightfallTimes.voteSettle;
        return true;
      }
      if (!everyone && s.voteSettleAt !== undefined) {
        s.voteSettleAt = undefined;
        return true;
      }
      return false;
    }
    case "verdict":
      if (timeUp) {
        endOr(s, () => toNight(s, now));
        return true;
      }
      return false;
    default:
      return false;
  }
}

function move(s: State, playerId: string | null, raw: unknown, ctx: MoveCtx): boolean | string {
  const m = (raw && typeof raw === "object" ? raw : {}) as { type?: unknown; target?: unknown };
  const { now } = ctx;

  if (m.type === "next") {
    if (!ctx.byHost) return "Only the host can move on";
    switch (s.phase) {
      case "roles":
        toNight(s, now);
        return true;
      case "dawn":
        endOr(s, () => toDay(s, now));
        return true;
      case "day":
        toVote(s, now);
        return true;
      case "verdict":
        endOr(s, () => toNight(s, now));
        return true;
      default:
        return "Not now";
    }
  }

  const me = find(s, playerId);
  if (!me) return "You’re watching this one";
  if (s.phase === "over") return "The game is over";
  if (!me.alive) return "You’re out: you can watch";

  switch (m.type) {
    case "ready": {
      if (s.phase !== "roles" && s.phase !== "day") return "Not now";
      s.ready = has(s.ready, me.id) ? s.ready.filter((id) => id !== me.id) : [...s.ready, me.id];
      advance(s, ctx);
      return true;
    }
    case "act": {
      if (s.phase !== "night") return "It isn’t night";
      if (actFor(me) === "sleep") s.acts[me.id] = "sleep";
      else {
        if (typeof m.target !== "string" || !optionsFor(s, me).includes(m.target)) {
          return actFor(me) === "heal" && m.target === s.lastProtected ? "You can’t guard the same person two nights running" : "You can’t pick them";
        }
        s.acts[me.id] = m.target;
      }
      advance(s, ctx);
      return true;
    }
    case "vote": {
      if (s.phase !== "vote") return "It isn’t time to vote";
      const target = m.target === null || m.target === "skip" ? "skip" : m.target;
      if (target !== "skip") {
        const t = typeof target === "string" ? find(s, target) : undefined;
        if (!t || !t.alive || t.id === me.id) return "You can’t vote for them";
      }
      s.votes[me.id] = target as string;
      advance(s, ctx);
      return true;
    }
    default:
      return "Unknown move";
  }
}

export function nightfallView(s: State, viewerId: string | null): NightfallView {
  const me = find(s, viewerId);
  const over = s.phase === "over";
  const spectator = over || (me !== undefined && !me.alive);
  const raider = me?.role === "raider";
  const knows = (p: Player) => spectator || p.id === me?.id || (raider && p.role === "raider") || (!p.alive && s.settings.revealRoles);
  const counts: Record<NightRole, number> = { raider: 0, lookout: 0, healer: 0, villager: 0 };
  for (const p of s.players) counts[p.role]++;
  const done = (p: Player) =>
    s.phase === "roles" || s.phase === "day" ? has(s.ready, p.id) : s.phase === "vote" ? s.votes[p.id] !== undefined : false;

  let night: NightfallView["night"] = null;
  if (s.phase === "night") {
    const picks: Record<string, string> = {};
    let lookoutPick: string | undefined;
    let healerPick: string | undefined;
    for (const p of living(s)) {
      const a = s.acts[p.id];
      if (a === undefined) continue;
      if (p.role === "raider" && (spectator || raider)) picks[p.id] = a;
      if (spectator && p.role === "lookout") lookoutPick = a;
      if (spectator && p.role === "healer") healerPick = a;
    }
    const active = me?.alive ? me : undefined;
    night = {
      act: active ? actFor(active) : null,
      options: active ? optionsFor(s, active) : [],
      mine: active ? (s.acts[active.id] ?? null) : null,
      picks,
      lookoutPick,
      healerPick,
      waiting: living(s).filter((p) => s.acts[p.id] === undefined).length,
      blocked: active?.role === "healer" ? s.lastProtected : undefined,
      settling: s.settleAt !== undefined,
    };
  }

  let vote: NightfallView["vote"] = null;
  if (s.phase === "vote") {
    const alive = living(s);
    vote = {
      mine: me?.alive ? (s.votes[me.id] ?? null) : null,
      voted: alive.filter((p) => s.votes[p.id] !== undefined).length,
      voters: alive.length,
      votes: spectator ? { ...s.votes } : undefined,
    };
  }

  const settleAt = s.phase === "night" ? s.settleAt : s.phase === "vote" ? s.voteSettleAt : undefined;
  return {
    phase: s.phase,
    round: s.round,
    endsAt: settleAt !== undefined && s.endsAt !== undefined ? Math.min(settleAt, s.endsAt) : s.endsAt,
    settings: s.settings,
    counts,
    players: s.players.map((p) => ({ id: p.id, alive: p.alive, role: knows(p) ? p.role : undefined, out: p.out, done: done(p) })),
    you: me ? { role: me.role, alive: me.alive } : null,
    spectator,
    team: raider ? s.players.filter((p) => p.role === "raider").map((p) => p.id) : [],
    night,
    checks: spectator || me?.role === "lookout" ? s.checks : [],
    dawn: (s.phase === "dawn" || s.phase === "day") && s.dawn ? s.dawn : null,
    vote,
    verdict: s.phase === "verdict" && s.verdict ? s.verdict : null,
    winner: s.winner ?? null,
    history: spectator ? s.history : [],
  };
}

export const nightfallRules: GameRules<State, NightfallSettings, NightfallView> = {
  id: "nightfall",
  ready: true,
  minPlayers: 5,
  maxPlayers: 10,
  defaultSettings: defaultNightfallSettings,
  cleanSettings: cleanNightfallSettings,
  settingsProblem: () => null,
  start,
  move,
  tick: (s, ctx) => advance(s, ctx),
  view: (s, viewerId) => nightfallView(s, viewerId),
};
