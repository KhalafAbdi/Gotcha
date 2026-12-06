import type { GameRules, Seat } from "./types.ts";
import { molePlaces } from "./mole-places.ts";

export interface MoleSettings {
  rounds: number;
  /** Seconds on the round clock. */
  roundTime: number;
}

export const moleChoices = {
  rounds: [1, 2, 3, 4, 5, 6, 8, 10],
  roundTime: [240, 300, 360, 420, 480, 540, 600],
};

export const defaultMoleSettings: MoleSettings = { rounds: 5, roundTime: 480 };

/** Seconds to vote on an accusation, to vote when time runs out, for the caught mole to guess, before the next round starts by itself. */
export const moleTimes = { accuse: 30, final: 60, lastGuess: 45, result: 90 };

/** Points by how the round ended. */
export const molePoints = { moleEscapes: 2, moleFramed: 4, moleGuessed: 4, moleCaughtGuessed: 2, caught: 1, accuserBonus: 1, missed: 1 };

export type MolePhase = "asking" | "accuse" | "final" | "lastGuess" | "result" | "over";

/** How a round ended. */
export type MoleOutcome =
  | "caught" // the mole was voted out and missed the place
  | "caughtGuessed" // the mole was voted out but named the place
  | "framed" // everyone agreed on someone who wasn’t the mole
  | "escaped" // time ran out and the vote didn’t land on the mole
  | "guessed" // the mole stopped the round and named the place
  | "missed" // the mole stopped the round and named the wrong place
  | "moleLeft"; // the mole left the game

interface Accusation {
  accuserId: string;
  suspectId: string;
  votes: Record<string, boolean>;
}

interface RoundResult {
  outcome: MoleOutcome;
  place: number;
  moleId: string;
  roles: Record<string, number>;
  suspectId: string | null;
  accuserId: string | null;
  guess: number | null;
  gained: Record<string, number>;
  finalVotes: Record<string, string> | null;
}

export interface MoleState {
  settings: MoleSettings;
  seats: Seat[];
  /** Seats here at the last move or tick. */
  present: string[];
  scores: Record<string, number>;
  round: number;
  phase: MolePhase;
  deck: number[];
  place: number;
  moleId: string;
  /** Role index at the place, per player (the mole has none). */
  roles: Record<string, number>;
  askerId: string;
  /** Who asked the asker: they can’t be asked straight back. */
  askedById: string | null;
  questions: number;
  endsAt: number;
  /** Round time left (ms) while a vote stops the clock. */
  pausedLeft: number;
  accusers: string[];
  accusation: Accusation | null;
  lastAccusation: { suspectId: string; accuserId: string; yes: number; of: number } | null;
  finalVotes: Record<string, string>;
  /** Voted out and was the mole: now guessing. */
  caughtBy: { accuserId: string | null; finalVotes: Record<string, string> | null } | null;
  result: RoundResult | null;
}

export type MoleCard = { mole: true } | { mole: false; place: string; role: string };

export interface MoleView {
  phase: MolePhase;
  round: number;
  rounds: number;
  places: string[];
  seats: string[];
  scores: Record<string, number>;
  /** Your secret card; null on a host screen without a seat. */
  card: MoleCard | null;
  askerId: string;
  askedById: string | null;
  questions: number;
  endsAt?: number;
  /** Round seconds left while the clock is stopped for a vote. */
  pausedLeft?: number;
  /** Players who already called their one accusation this round. */
  accusers: string[];
  accusation: { accuserId: string; suspectId: string; voted: string[]; voters: string[]; mine: boolean | null } | null;
  lastAccusation: { suspectId: string; accuserId: string; yes: number; of: number } | null;
  final: { voted: string[]; voters: string[]; mine: string | null } | null;
  /** The player voted out, who was the mole, now guessing the place. */
  guessing: { moleId: string; accuserId: string | null } | null;
  result: {
    outcome: MoleOutcome;
    place: string;
    moleId: string;
    roles: Record<string, string>;
    suspectId: string | null;
    accuserId: string | null;
    guess: string | null;
    gained: Record<string, number>;
    finalVotes: Record<string, string> | null;
  } | null;
}

export type MoleMove =
  | { type: "asked"; targetId: string }
  | { type: "accuse"; suspectId: string }
  | { type: "vote"; yes: boolean }
  | { type: "finalVote"; suspectId: string }
  | { type: "guess"; place: number }
  | { type: "next" };

function pick<T>(list: T[], rand: () => number): T | undefined {
  return list.length ? list[Math.min(list.length - 1, Math.floor(rand() * list.length))] : undefined;
}

function shuffled(n: number, rand: () => number): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rand() * (i + 1)));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const isSeat = (s: MoleState, id: unknown): id is string => typeof id === "string" && s.seats.some((p) => p.id === id);
const here = (s: MoleState, present: string[]) => s.seats.map((p) => p.id).filter((id) => present.includes(id));

function startRound(s: MoleState, ctx: { now: number; rand: () => number }) {
  if (s.deck.length === 0) s.deck = shuffled(molePlaces.length, ctx.rand);
  s.place = s.deck.pop()!;
  const pool = s.present.length ? s.present : s.seats.map((p) => p.id);
  s.moleId = pick(pool, ctx.rand)!;
  const roleOrder = shuffled(molePlaces[s.place].roles.length, ctx.rand);
  s.roles = {};
  let i = 0;
  for (const p of s.seats) if (p.id !== s.moleId) s.roles[p.id] = roleOrder[i++ % roleOrder.length];
  s.askerId = pick(pool, ctx.rand)!;
  s.askedById = null;
  s.questions = 0;
  s.phase = "asking";
  s.endsAt = ctx.now + s.settings.roundTime * 1000;
  s.pausedLeft = 0;
  s.accusers = [];
  s.accusation = null;
  s.lastAccusation = null;
  s.finalVotes = {};
  s.caughtBy = null;
  s.result = null;
}

function finishRound(s: MoleState, outcome: MoleOutcome, now: number, extra: Partial<Pick<RoundResult, "suspectId" | "accuserId" | "guess" | "finalVotes">> = {}) {
  const gained: Record<string, number> = {};
  for (const p of s.seats) gained[p.id] = 0;
  const others = s.seats.map((p) => p.id).filter((id) => id !== s.moleId);
  if (outcome === "caught") {
    for (const id of others) gained[id] = molePoints.caught;
    if (extra.accuserId && extra.accuserId !== s.moleId) gained[extra.accuserId] += molePoints.accuserBonus;
  } else if (outcome === "missed") {
    for (const id of others) gained[id] = molePoints.missed;
  } else if (outcome === "caughtGuessed") gained[s.moleId] = molePoints.moleCaughtGuessed;
  else if (outcome === "framed") gained[s.moleId] = molePoints.moleFramed;
  else if (outcome === "escaped") gained[s.moleId] = molePoints.moleEscapes;
  else if (outcome === "guessed") gained[s.moleId] = molePoints.moleGuessed;
  for (const id of Object.keys(gained)) s.scores[id] = (s.scores[id] ?? 0) + gained[id];
  s.result = {
    outcome,
    place: s.place,
    moleId: s.moleId,
    roles: { ...s.roles },
    suspectId: extra.suspectId ?? null,
    accuserId: extra.accuserId ?? null,
    guess: extra.guess ?? null,
    gained,
    finalVotes: extra.finalVotes ?? null,
  };
  s.accusation = null;
  s.caughtBy = null;
  s.phase = "result";
  s.endsAt = now + moleTimes.result * 1000;
}

/** Someone was voted out: the mole gets one guess; anyone else means the mole got away. */
function voteOut(s: MoleState, suspectId: string, accuserId: string | null, finalVotes: Record<string, string> | null, now: number) {
  s.accusation = null;
  if (suspectId === s.moleId) {
    s.caughtBy = { accuserId, finalVotes };
    s.phase = "lastGuess";
    s.endsAt = now + moleTimes.lastGuess * 1000;
  } else {
    finishRound(s, accuserId ? "framed" : "escaped", now, { suspectId, accuserId, finalVotes });
  }
}

function backToAsking(s: MoleState, now: number) {
  s.accusation = null;
  s.phase = "asking";
  s.endsAt = now + s.pausedLeft;
  s.pausedLeft = 0;
}

/** Settle an accusation once every voter is in, at the first no, or when time is up (a missing vote is a no). */
function settleAccusation(s: MoleState, now: number, timeUp: boolean): boolean {
  const a = s.accusation!;
  const who = s.present.filter((id) => id !== a.suspectId);
  const yes = who.filter((id) => a.votes[id] === true).length;
  const anyNo = who.some((id) => a.votes[id] === false);
  const allIn = who.every((id) => a.votes[id] !== undefined);
  if (!anyNo && allIn && who.length > 0) {
    voteOut(s, a.suspectId, a.accuserId, null, now);
    return true;
  }
  if (anyNo || timeUp || who.length === 0) {
    s.lastAccusation = { suspectId: a.suspectId, accuserId: a.accuserId, yes, of: who.length };
    backToAsking(s, now);
    return true;
  }
  return false;
}

/** When time runs out everyone names one player; a clear top pick is voted out, a tie lets the mole go. */
function settleFinal(s: MoleState, now: number, timeUp: boolean): boolean {
  const who = s.present;
  if (!timeUp && !who.every((id) => s.finalVotes[id] !== undefined)) return false;
  const counts = new Map<string, number>();
  for (const id of who) {
    const v = s.finalVotes[id];
    if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  const top = Math.max(0, ...counts.values());
  const leaders = [...counts].filter(([, n]) => n === top).map(([id]) => id);
  const votes = { ...s.finalVotes };
  if (top > 0 && leaders.length === 1) voteOut(s, leaders[0], null, votes, now);
  else finishRound(s, "escaped", now, { finalVotes: votes });
  return true;
}

function nextRound(s: MoleState, ctx: { now: number; rand: () => number }) {
  if (s.round >= s.settings.rounds) {
    s.phase = "over";
    s.endsAt = 0;
    return;
  }
  s.round += 1;
  startRound(s, ctx);
}

export const moleRules: GameRules<MoleState, MoleSettings, MoleView> = {
  id: "mole",
  ready: true,
  minPlayers: 3,
  maxPlayers: 10,
  defaultSettings: defaultMoleSettings,

  cleanSettings(raw) {
    const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const num = (v: unknown, options: number[], fallback: number) => (typeof v === "number" && options.includes(v) ? v : fallback);
    return {
      rounds: num(o.rounds, moleChoices.rounds, defaultMoleSettings.rounds),
      roundTime: num(o.roundTime, moleChoices.roundTime, defaultMoleSettings.roundTime),
    };
  },

  settingsProblem(_settings, players) {
    return players < 3 ? "Needs at least 3 players" : null;
  },

  start(settings, players, ctx) {
    const s: MoleState = {
      settings,
      seats: players.map((p) => ({ id: p.id, name: p.name })),
      present: [],
      scores: Object.fromEntries(players.map((p) => [p.id, 0])),
      round: 1,
      phase: "asking",
      deck: shuffled(molePlaces.length, ctx.rand),
      place: 0,
      moleId: "",
      roles: {},
      askerId: "",
      askedById: null,
      questions: 0,
      endsAt: 0,
      pausedLeft: 0,
      accusers: [],
      accusation: null,
      lastAccusation: null,
      finalVotes: {},
      caughtBy: null,
      result: null,
    };
    s.present = here(s, ctx.present);
    startRound(s, ctx);
    return s;
  },

  move(s, playerId, raw, ctx) {
    if (!raw || typeof raw !== "object") return "That move makes no sense";
    const m = raw as Partial<MoleMove> & Record<string, unknown>;
    s.present = here(s, ctx.present);

    if (m.type === "next") {
      if (!ctx.byHost) return "The host moves on";
      if (s.phase !== "result") return false;
      nextRound(s, ctx);
      return true;
    }

    if (!playerId || !isSeat(s, playerId)) return "You’re not in this game";
    const live = (id: unknown): id is string => isSeat(s, id) && s.present.includes(id);

    switch (m.type) {
      case "asked": {
        if (s.phase !== "asking") return "Not now";
        if (playerId !== s.askerId) return "It’s not your turn to ask";
        if (!live(m.targetId) || m.targetId === playerId) return "Pick someone else";
        if (m.targetId === s.askedById && s.present.length > 2) return "You can’t ask straight back";
        s.askedById = playerId;
        s.askerId = m.targetId;
        s.questions += 1;
        return true;
      }
      case "accuse": {
        if (s.phase !== "asking") return "Not now";
        if (s.accusers.includes(playerId)) return "You’ve used your accusation this round";
        if (!live(m.suspectId) || m.suspectId === playerId) return "Pick someone else";
        s.accusers.push(playerId);
        s.pausedLeft = Math.max(0, s.endsAt - ctx.now);
        s.lastAccusation = null;
        s.accusation = { accuserId: playerId, suspectId: m.suspectId, votes: { [playerId]: true } };
        s.phase = "accuse";
        s.endsAt = ctx.now + moleTimes.accuse * 1000;
        settleAccusation(s, ctx.now, false);
        return true;
      }
      case "vote": {
        if (s.phase !== "accuse" || !s.accusation) return "There’s no vote now";
        if (playerId === s.accusation.suspectId) return "You can’t vote on yourself";
        if (s.accusation.votes[playerId] !== undefined) return "You’ve voted";
        if (typeof m.yes !== "boolean") return "Yes or no";
        s.accusation.votes[playerId] = m.yes;
        settleAccusation(s, ctx.now, false);
        return true;
      }
      case "finalVote": {
        if (s.phase !== "final") return "There’s no vote now";
        if (!isSeat(s, m.suspectId) || m.suspectId === playerId) return "Pick someone else";
        s.finalVotes[playerId] = m.suspectId;
        settleFinal(s, ctx.now, false);
        return true;
      }
      case "guess": {
        if (playerId !== s.moleId) return "Only the mole guesses";
        const place = m.place;
        if (typeof place !== "number" || !Number.isInteger(place) || place < 0 || place >= molePlaces.length) return "Pick a place";
        const right = place === s.place;
        if (s.phase === "asking") {
          finishRound(s, right ? "guessed" : "missed", ctx.now, { guess: place });
          return true;
        }
        if (s.phase === "lastGuess" && s.caughtBy) {
          const c = s.caughtBy;
          finishRound(s, right ? "caughtGuessed" : "caught", ctx.now, { guess: place, suspectId: s.moleId, accuserId: c.accuserId, finalVotes: c.finalVotes });
          return true;
        }
        return "Not now";
      }
      default:
        return "That move makes no sense";
    }
  },

  tick(s, ctx) {
    if (s.phase === "over") return false;
    const before = s.present.join();
    s.present = here(s, ctx.present);
    const changed = before !== s.present.join();

    if (s.phase === "result") {
      if (s.present.length < 3 || ctx.now >= s.endsAt) {
        if (s.present.length < 3) s.phase = "over";
        else nextRound(s, ctx);
        return true;
      }
      return changed;
    }

    if (!s.present.includes(s.moleId)) {
      if (s.phase === "lastGuess" && s.caughtBy) finishRound(s, "caught", ctx.now, { suspectId: s.moleId, accuserId: s.caughtBy.accuserId, finalVotes: s.caughtBy.finalVotes });
      else finishRound(s, "moleLeft", ctx.now);
      return true;
    }
    if (s.present.length < 3) {
      s.phase = "over";
      s.endsAt = 0;
      return true;
    }

    switch (s.phase) {
      case "asking":
        if (!s.present.includes(s.askerId)) {
          s.askerId = pick(s.present.filter((id) => id !== s.askedById), ctx.rand) ?? s.present[0];
          s.askedById = null;
          return true;
        }
        if (ctx.now >= s.endsAt) {
          s.phase = "final";
          s.finalVotes = {};
          s.endsAt = ctx.now + moleTimes.final * 1000;
          return true;
        }
        return changed;
      case "accuse":
        if (!s.accusation) return changed;
        if (!s.present.includes(s.accusation.suspectId)) {
          backToAsking(s, ctx.now);
          return true;
        }
        return settleAccusation(s, ctx.now, ctx.now >= s.endsAt) || changed;
      case "final":
        return settleFinal(s, ctx.now, ctx.now >= s.endsAt) || changed;
      case "lastGuess":
        if (ctx.now >= s.endsAt && s.caughtBy) {
          finishRound(s, "caught", ctx.now, { suspectId: s.moleId, accuserId: s.caughtBy.accuserId, finalVotes: s.caughtBy.finalVotes });
          return true;
        }
        return changed;
    }
    return changed;
  },

  view(s, viewerId) {
    const at = molePlaces[s.place];
    const seated = viewerId !== null && isSeat(s, viewerId);
    const card: MoleCard | null = !seated ? null : viewerId === s.moleId ? { mole: true } : { mole: false, place: at.name, role: at.roles[s.roles[viewerId] ?? 0] };
    const res = s.result;
    const a = s.accusation;
    return {
      phase: s.phase,
      round: s.round,
      rounds: s.settings.rounds,
      places: molePlaces.map((p) => p.name),
      seats: s.seats.map((p) => p.id),
      scores: { ...s.scores },
      card,
      askerId: s.askerId,
      askedById: s.askedById,
      questions: s.questions,
      endsAt: s.phase === "over" ? undefined : s.endsAt,
      pausedLeft: s.phase === "accuse" ? Math.ceil(s.pausedLeft / 1000) : undefined,
      accusers: [...s.accusers],
      accusation: a
        ? {
            accuserId: a.accuserId,
            suspectId: a.suspectId,
            voted: Object.keys(a.votes),
            voters: s.present.filter((id) => id !== a.suspectId),
            mine: viewerId !== null && a.votes[viewerId] !== undefined ? a.votes[viewerId] : null,
          }
        : null,
      lastAccusation: s.phase === "asking" ? s.lastAccusation : null,
      final: s.phase === "final" ? { voted: Object.keys(s.finalVotes), voters: [...s.present], mine: viewerId ? (s.finalVotes[viewerId] ?? null) : null } : null,
      guessing: s.phase === "lastGuess" && s.caughtBy ? { moleId: s.moleId, accuserId: s.caughtBy.accuserId } : null,
      result: res
        ? {
            outcome: res.outcome,
            place: molePlaces[res.place].name,
            moleId: res.moleId,
            roles: Object.fromEntries(Object.entries(res.roles).map(([id, i]) => [id, molePlaces[res.place].roles[i]])),
            suspectId: res.suspectId,
            accuserId: res.accuserId,
            guess: res.guess === null ? null : molePlaces[res.guess].name,
            gained: res.gained,
            finalVotes: res.finalVotes,
          }
        : null,
    };
  },
};
