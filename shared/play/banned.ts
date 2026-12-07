import { bannedCards, type BannedCard } from "./banned-cards.ts";
import { cleanBannedSettings, defaultBannedSettings, type BannedSettings } from "./banned-settings.ts";
import { shuffled } from "./race.ts";
import type { Ctx, GameRules, MoveCtx, Seat } from "./types.ts";

export { cleanBannedSettings, defaultBannedSettings, type BannedSettings };

/** Seconds the turn summary stays up before the next talker gets ready. */
export const bannedAfterSeconds = 15;

export type BannedPhase = "teams" | "ready" | "talk" | "after" | "over";
export type BannedOutcome = "got" | "skip" | "buzz";

interface Team {
  members: string[];
  score: number;
  /** Index into members of the next talker. */
  next: number;
  /** Turns this team has had. */
  turns: number;
}

export interface BannedDone {
  word: string;
  outcome: BannedOutcome;
  /** Who buzzed, for a buzz. */
  by: string | null;
}

export interface BannedState {
  settings: BannedSettings;
  teams: Team[];
  phase: BannedPhase;
  active: number;
  talkerId: string | null;
  /** Bumps with every card, so a late tap can’t land on the next one. */
  key: number;
  card: BannedCard | null;
  done: BannedDone[];
  skipsUsed: number;
  endsAt: number | null;
  turn: number;
  /** Turns each team gets. */
  turnsEach: number;
  deck: number[];
  /** Per player: cards got and cards buzzed while they talked. */
  talked: Record<string, { got: number; buzzed: number; turns: number }>;
  last: { outcome: BannedOutcome; by: string | null; key: number } | null;
  notice: string | null;
  names: Record<string, string>;
}

export interface BannedView {
  phase: BannedPhase;
  teams: { members: string[]; score: number }[];
  myTeam: number | null;
  active: number;
  talkerId: string | null;
  /** The card, only for the talker and the other team while the turn runs. */
  card: { key: number; word: string; banned: string[] } | null;
  /** The key of the card in play, for everyone, so buzzes and taps match. */
  key: number;
  /** This turn’s cards: words only once the turn is over. */
  done: { word: string | null; outcome: BannedOutcome; by: string | null }[];
  /** Skips the talker has left; null is no limit. */
  skipsLeft: number | null;
  endsAt: number | null;
  turn: number;
  turns: number;
  turnTime: number;
  talked: Record<string, { got: number; buzzed: number; turns: number }>;
  last: { outcome: BannedOutcome; by: string | null; key: number } | null;
  notice: string | null;
}

function split(ids: string[], rand: () => number): Team[] {
  const mixed = shuffled(ids, rand);
  const half = Math.ceil(mixed.length / 2);
  return [
    { members: mixed.slice(0, half), score: 0, next: 0, turns: 0 },
    { members: mixed.slice(half), score: 0, next: 0, turns: 0 },
  ];
}

const presentIn = (team: Team, present: string[]) => team.members.filter((id) => present.includes(id));

function draw(s: BannedState, rand: () => number) {
  if (s.deck.length === 0) s.deck = shuffled(bannedCards.map((_, i) => i), rand);
  s.card = bannedCards[s.deck.pop()!];
  s.key += 1;
}

function over(s: BannedState) {
  s.phase = "over";
  s.endsAt = null;
  s.card = null;
}

/** Gets the next talker of `team` ready, or ends the game when the turns are done or a team is too small. */
function readyTurn(s: BannedState, team: number, ctx: Ctx) {
  if (s.teams.every((t) => t.turns >= s.turnsEach) || s.teams.some((t) => presentIn(t, ctx.present).length < 2)) {
    over(s);
    return;
  }
  const t = s.teams[team];
  let talker = t.members[0];
  for (let i = 0; i < t.members.length; i++) {
    const at = (t.next + i) % t.members.length;
    if (ctx.present.includes(t.members[at])) {
      talker = t.members[at];
      t.next = (at + 1) % t.members.length;
      break;
    }
  }
  s.active = team;
  s.talkerId = talker;
  s.phase = "ready";
  s.card = null;
  s.done = [];
  s.skipsUsed = 0;
  s.endsAt = null;
  s.last = null;
}

function startTalking(s: BannedState, ctx: Ctx) {
  s.phase = "talk";
  s.turn += 1;
  s.teams[s.active].turns += 1;
  s.endsAt = ctx.now + s.settings.turnTime * 1000;
  s.notice = null;
  const stats = (s.talked[s.talkerId!] ??= { got: 0, buzzed: 0, turns: 0 });
  stats.turns += 1;
  draw(s, ctx.rand);
}

function endTurn(s: BannedState, ctx: Ctx, notice: string | null = null) {
  s.phase = "after";
  s.card = null;
  s.notice = notice;
  s.endsAt = ctx.now + bannedAfterSeconds * 1000;
}

function nextTurn(s: BannedState, ctx: Ctx) {
  s.notice = null;
  readyTurn(s, 1 - s.active, ctx);
}

function settle(s: BannedState, outcome: BannedOutcome, by: string | null, ctx: Ctx) {
  const card = s.card!;
  s.done.push({ word: card.word, outcome, by });
  const stats = s.talked[s.talkerId!];
  if (outcome === "got") {
    s.teams[s.active].score += 1;
    stats.got += 1;
  } else if (outcome === "buzz") {
    s.teams[s.active].score -= 1;
    stats.buzzed += 1;
  } else s.skipsUsed += 1;
  s.last = { outcome, by, key: s.key };
  draw(s, ctx.rand);
}

export const bannedRules: GameRules<BannedState, BannedSettings, BannedView> = {
  id: "banned",
  ready: true,
  minPlayers: 4,
  maxPlayers: 10,
  defaultSettings: defaultBannedSettings,
  cleanSettings: cleanBannedSettings,

  settingsProblem(_settings, players) {
    return players < 4 ? "Needs at least 4 players" : null;
  },

  start(settings, players: Seat[], ctx) {
    return {
      settings,
      teams: split(
        players.map((p) => p.id),
        ctx.rand,
      ),
      phase: "teams",
      active: 0,
      talkerId: null,
      key: 0,
      card: null,
      done: [],
      skipsUsed: 0,
      endsAt: null,
      turn: 0,
      turnsEach: 0,
      deck: [],
      talked: {},
      last: null,
      notice: null,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
    };
  },

  move(s, playerId, raw, ctx: MoveCtx) {
    if (!raw || typeof raw !== "object") return "That move makes no sense";
    const m = raw as Record<string, unknown>;
    const teamOf = (id: string | null) => (id === null ? -1 : s.teams.findIndex((t) => t.members.includes(id)));
    const isTalker = playerId !== null && playerId === s.talkerId;
    const fresh = m.key === s.key;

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
        // Both teams get the same number of turns: enough for everyone on the bigger team to talk.
        s.turnsEach = s.settings.rounds * Math.max(...s.teams.map((t) => t.members.length));
        readyTurn(s, ctx.rand() < 0.5 ? 0 : 1, ctx);
        return true;
      }
      case "begin": {
        if (s.phase !== "ready") return false;
        if (!isTalker && !ctx.byHost) return "The talker starts the turn";
        startTalking(s, ctx);
        return true;
      }
      case "got":
      case "skip": {
        if (s.phase !== "talk" || !fresh) return false;
        if (!isTalker) return "Only the talker can do that";
        if (m.t === "skip" && s.settings.skips && s.skipsUsed >= s.settings.skips) return "No skips left";
        settle(s, m.t, null, ctx);
        return true;
      }
      case "buzz": {
        if (s.phase !== "talk" || !fresh) return false;
        if (playerId === null || teamOf(playerId) !== 1 - s.active) return "Only the other team can buzz";
        settle(s, "buzz", playerId, ctx);
        return true;
      }
      case "next": {
        if (s.phase !== "after") return false;
        if (!ctx.byHost) return "The host moves on";
        nextTurn(s, ctx);
        return true;
      }
      default:
        return "Unknown move";
    }
  },

  tick(s, ctx) {
    const expired = s.endsAt !== null && ctx.now >= s.endsAt;
    switch (s.phase) {
      case "teams": {
        const here = s.teams.map((t) => presentIn(t, ctx.present));
        if (here.every((h, i) => h.length === s.teams[i].members.length)) return false;
        s.teams.forEach((t, i) => (t.members = here[i]));
        if (here[0].length + here[1].length < bannedRules.minPlayers) over(s);
        return true;
      }
      case "ready": {
        if (s.teams.some((t) => presentIn(t, ctx.present).length < 2)) {
          over(s);
          return true;
        }
        const talker = s.talkerId;
        if (talker && !ctx.present.includes(talker)) {
          s.notice = `${s.names[talker] ?? "The talker"} left, so someone else talks`;
          readyTurn(s, s.active, ctx);
          return true;
        }
        return false;
      }
      case "talk": {
        const talker = s.talkerId!;
        if (!ctx.present.includes(talker)) {
          endTurn(s, ctx, `${s.names[talker] ?? "The talker"} left, so the turn ended`);
          return true;
        }
        if (presentIn(s.teams[s.active], ctx.present).length < 2) {
          endTurn(s, ctx, "Nobody was left to guess");
          return true;
        }
        if (expired) {
          endTurn(s, ctx);
          return true;
        }
        return false;
      }
      case "after":
        if (expired) {
          nextTurn(s, ctx);
          return true;
        }
        return false;
      default:
        return false;
    }
  },

  view(s, viewerId) {
    const myTeam = viewerId === null ? -1 : s.teams.findIndex((t) => t.members.includes(viewerId));
    const talking = s.phase === "talk";
    // The talker and the other team see the card; the talker’s team and a big screen never do.
    const seesCard = talking && s.card !== null && viewerId !== null && (viewerId === s.talkerId || (myTeam >= 0 && myTeam !== s.active));
    const wordsOut = !talking || seesCard;
    return {
      phase: s.phase,
      teams: s.teams.map((t) => ({ members: [...t.members], score: t.score })),
      myTeam: myTeam < 0 ? null : myTeam,
      active: s.active,
      talkerId: s.talkerId,
      card: seesCard ? { key: s.key, word: s.card!.word, banned: [...s.card!.banned] } : null,
      key: s.key,
      done: s.done.map((d) => ({ word: wordsOut ? d.word : null, outcome: d.outcome, by: d.by })),
      skipsLeft: s.settings.skips ? Math.max(0, s.settings.skips - s.skipsUsed) : null,
      endsAt: s.endsAt,
      turn: s.turn,
      turns: s.turnsEach * 2,
      turnTime: s.settings.turnTime,
      talked: s.talked,
      last: s.last,
      notice: s.notice,
    };
  },
};
