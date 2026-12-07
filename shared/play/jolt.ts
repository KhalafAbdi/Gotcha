import { addClaim, hasClaimed, oneOf, openRace, rankClaims, type Race } from "./race.ts";
import type { Ctx, GameRules, Seat } from "./types.ts";

export interface JoltSettings {
  rounds: number;
  /** Lookalike flashes before “Now”. */
  fakes: boolean;
}

export const joltChoices = { rounds: [5, 7, 10] };
export const defaultJoltSettings: JoltSettings = { rounds: 7, fakes: true };

export const joltCountdownMs = 3000;
/** “Wait” lasts this long, plus up to `joltWaitSpreadMs`. */
export const joltWaitMinMs = 2000;
export const joltWaitSpreadMs = 4000;
export const joltFakeMs = 500;
/** How long “Now” stays up for slow tappers. */
export const joltNowMs = 2000;
export const joltResultMs = 3200;
/** Points by place: first, second, third, fourth. */
export const joltPoints = [5, 3, 2, 1];
/** From this round (0-based) fakes come more often, and sometimes twice. */
export const joltTrickyFrom = 3;

export type JoltPhase = "ready" | "wait" | "now" | "result" | "over";
/** “pink”: a pink screen that says Now. “lime”: a lime screen that says Not yet. */
export type JoltFake = "pink" | "lime";

interface Player {
  id: string;
  score: number;
  best: number | null;
  left: boolean;
}

interface Flash {
  at: number;
  kind: JoltFake;
}

export interface JoltTime {
  id: string;
  /** null: tapped too soon, or never. */
  ms: number | null;
  early: boolean;
  points: number;
}

export interface JoltState {
  settings: JoltSettings;
  phase: JoltPhase;
  players: Player[];
  round: number;
  /** Server time “Now” shows: never sent. */
  cueAt: number;
  /** Fakes still to come this round: never sent. */
  flashes: Flash[];
  /** The fake showing now, and when it goes. */
  showing: { kind: JoltFake; until: number } | null;
  early: string[];
  race: Race;
  phaseEndsAt: number;
  times: JoltTime[];
}

export interface JoltPlayerView {
  id: string;
  score: number;
  best: number | null;
  left: boolean;
}

export interface JoltView {
  phase: JoltPhase;
  settings: JoltSettings;
  /** 1-based. */
  round: number;
  /** Changes with each round. */
  roundKey: string;
  fake: JoltFake | null;
  players: JoltPlayerView[];
  /** You: tapped too soon this round, or your time is in. */
  early: boolean;
  tapped: boolean;
  /** How many have tapped on “Now”. */
  tappedCount: number;
  times: JoltTime[];
  phaseEndsAt: number;
}

/** `ms` is the phone’s own time since it showed “Now”, or null when it tapped on “Wait” or a fake. */
export type JoltMove = { t: "tap"; round: string; ms: number | null };

export function cleanJoltSettings(raw: unknown): JoltSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    rounds: oneOf(joltChoices.rounds, r.rounds, defaultJoltSettings.rounds),
    fakes: typeof r.fakes === "boolean" ? r.fakes : defaultJoltSettings.fakes,
  };
}

const roundKey = (state: JoltState) => `${state.round}`;

function startRound(state: JoltState, ctx: Ctx) {
  const wait = joltWaitMinMs + Math.floor(ctx.rand() * joltWaitSpreadMs);
  state.phase = "wait";
  state.cueAt = ctx.now + wait;
  state.flashes = [];
  state.showing = null;
  state.early = [];
  state.times = [];
  state.race = openRace(state.cueAt);
  if (state.settings.fakes && state.round > 0) {
    const tricky = state.round >= joltTrickyFrom;
    const count = ctx.rand() < (tricky ? 0.8 : 0.5) ? (tricky && ctx.rand() < 0.4 ? 2 : 1) : 0;
    // Fakes fall between 0.8 s in and 0.7 s before “Now”, apart from each other.
    const room = wait - 1500 - joltFakeMs;
    for (let i = 0; i < count && room > 0; i++) {
      const slot = room / count;
      const at = ctx.now + 800 + Math.floor(slot * i + ctx.rand() * Math.max(0, slot - joltFakeMs - 200));
      state.flashes.push({ at, kind: ctx.rand() < 0.5 ? "pink" : "lime" });
    }
  }
}

function settle(state: JoltState, now: number) {
  const ranked = rankClaims(state.race);
  state.times = [
    ...ranked.map((c, i) => ({ id: c.id, ms: c.ms, early: false, points: joltPoints[i] ?? 0 })),
    ...state.players
      .filter((p) => !hasClaimed(state.race, p.id))
      .map((p) => ({ id: p.id, ms: null, early: state.early.includes(p.id), points: 0 })),
  ];
  for (const t of state.times) {
    const p = state.players.find((q) => q.id === t.id);
    if (!p) continue;
    p.score += t.points;
    if (t.ms !== null && (p.best === null || t.ms < p.best)) p.best = t.ms;
  }
  state.phase = "result";
  state.phaseEndsAt = now + joltResultMs;
}

export const joltRules: GameRules<JoltState, JoltSettings, JoltView> = {
  id: "jolt",
  ready: true,
  minPlayers: 2,
  maxPlayers: 10,
  defaultSettings: defaultJoltSettings,
  cleanSettings: cleanJoltSettings,
  settingsProblem: () => null,

  start(settings, seats: Seat[], ctx) {
    return {
      settings: cleanJoltSettings(settings),
      phase: "ready",
      players: seats.map((s) => ({ id: s.id, score: 0, best: null, left: false })),
      round: 0,
      cueAt: 0,
      flashes: [],
      showing: null,
      early: [],
      race: openRace(ctx.now),
      phaseEndsAt: ctx.now + joltCountdownMs,
      times: [],
    };
  },

  move(state, playerId, raw, ctx) {
    if (!raw || typeof raw !== "object") return "That move isn’t right";
    const move = raw as Record<string, unknown>;
    if (move.t !== "tap") return "That move isn’t right";
    if (move.round !== roundKey(state)) return false;
    if (playerId === null || !state.players.some((p) => p.id === playerId)) return false;
    if (state.phase !== "wait" && state.phase !== "now") return false;
    if (state.early.includes(playerId) || hasClaimed(state.race, playerId)) return false;
    // A tap the phone made before it showed “Now” is early, even if “Now” is already on its way.
    if (state.phase === "wait" || typeof move.ms !== "number") {
      state.early.push(playerId);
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

    switch (state.phase) {
      case "ready":
        if (ctx.now < state.phaseEndsAt) return changed;
        startRound(state, ctx);
        return true;

      case "wait": {
        if (ctx.now >= state.cueAt) {
          state.phase = "now";
          state.showing = null;
          state.race = openRace(ctx.now);
          state.phaseEndsAt = ctx.now + joltNowMs;
          return true;
        }
        if (state.showing && ctx.now >= state.showing.until) {
          state.showing = null;
          changed = true;
        }
        const due = state.flashes.find((f) => ctx.now >= f.at);
        if (due && !state.showing) {
          state.flashes = state.flashes.filter((f) => f !== due);
          state.showing = { kind: due.kind, until: ctx.now + joltFakeMs };
          changed = true;
        }
        return changed;
      }

      case "now": {
        const waiting = state.players.filter((p) => !p.left && !state.early.includes(p.id) && !hasClaimed(state.race, p.id));
        if (waiting.length === 0 || ctx.now >= state.phaseEndsAt) {
          settle(state, ctx.now);
          return true;
        }
        return changed;
      }

      case "result":
        if (ctx.now < state.phaseEndsAt) return changed;
        state.round++;
        if (state.round >= state.settings.rounds) state.phase = "over";
        else startRound(state, ctx);
        return true;
    }
    return changed;
  },

  view(state, viewerId) {
    return {
      phase: state.phase,
      settings: state.settings,
      round: Math.min(state.round + 1, state.settings.rounds),
      roundKey: roundKey(state),
      fake: state.phase === "wait" ? (state.showing?.kind ?? null) : null,
      players: state.players.map((p) => ({ id: p.id, score: p.score, best: p.best, left: p.left })),
      early: viewerId ? state.early.includes(viewerId) : false,
      tapped: viewerId ? hasClaimed(state.race, viewerId) : false,
      tappedCount: state.phase === "now" ? state.race.claims.length : 0,
      times: state.phase === "result" || state.phase === "over" ? state.times : [],
      phaseEndsAt: state.phaseEndsAt,
    };
  },
};
