import { shuffled } from "./race.ts";
import { cleanFakerSettings, defaultFakerSettings, fakerGrid, fakerMaxChunk, fakerMaxGuess, fakerMaxLine, fakerPoints, fakerTimes, type FakerSettings } from "./faker-settings.ts";
import { fakerCategories } from "./faker-words.ts";
import type { Ctx, GameRules, Seat } from "./types.ts";

export { cleanFakerSettings, defaultFakerSettings, type FakerSettings } from "./faker-settings.ts";

/** Ink still arriving just after a line’s time is up (a slow phone) is kept for this long. */
export const fakerGraceMs = 600;

export type FakerPhase = "look" | "draw" | "vote" | "guess" | "result" | "over";

/** How a round ended. */
export type FakerOutcome =
  | "caught" // most votes on the faker, and they missed the word
  | "guessed" // caught, but named the word
  | "escaped" // the votes tied, or went to someone else
  | "fakerLeft"; // the faker left: nobody scores

export interface FakerLine {
  by: string;
  /** x, y pairs on a 0–1000 grid. */
  points: number[];
}

export interface FakerResult {
  outcome: FakerOutcome;
  faker: string;
  category: string;
  word: string;
  /** Voter → who they picked. */
  votes: Record<string, string>;
  /** Most votes, if one player had them. */
  accused: string | null;
  guess: string | null;
  gained: Record<string, number>;
}

export interface FakerState {
  settings: FakerSettings;
  seats: string[];
  /** Seats gone at the last tick. */
  away: string[];
  scores: Record<string, number>;
  round: number;
  phase: FakerPhase;
  /** Category indexes still to come, and who’s still to be faker, so nobody fakes twice before everyone has once. */
  categoryBag: number[];
  fakerBag: string[];
  category: number;
  word: string;
  faker: string;
  order: string[];
  turn: number;
  lines: FakerLine[];
  live: FakerLine | null;
  endsAt: number;
  votes: Record<string, string>;
  result: FakerResult | null;
}

export interface FakerPlayerView {
  id: string;
  score: number;
  left: boolean;
}

/** Your secret card. Null on a screen without a seat, which the faker can see too. */
export type FakerCard = { faker: true } | { faker: false; word: string };

export interface FakerView {
  phase: FakerPhase;
  round: number;
  rounds: number;
  perPlayer: number;
  lineTime: number;
  players: FakerPlayerView[];
  endsAt: number;
  category: string;
  card: FakerCard | null;
  /** Turn order this round. */
  order: string[];
  turn: number;
  turns: number;
  /** Who draws now, in the draw phase. */
  drawer: string | null;
  lines: FakerLine[];
  live: FakerLine | null;
  /** Who has voted (never whom). */
  voted: string[];
  myVote: string | null;
  /** The faker, once the vote has caught them and they’re guessing. */
  caught: string | null;
  result: FakerResult | null;
}

export type FakerMove =
  | { t: "ink"; turn: number; points: number[] }
  | { t: "lift"; turn: number }
  | { t: "vote"; pick: string }
  | { t: "guess"; text: string }
  | { t: "next" };

/** Lower case, no accents, no spaces or dashes, no “a”, “an” or “the” in front. */
export function normalizeWord(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/^(a|an|the)\s+/, "")
    .replace(/[^a-z0-9]/g, "");
}

function editDistanceAtMostOne(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/** The faker’s guess is right if it’s the word give or take case, spaces, a plural or one slip in a longer word. */
export function guessMatches(guess: string, word: string): boolean {
  const g = normalizeWord(guess);
  const w = normalizeWord(word);
  if (!g) return false;
  const bare = (s: string) => s.replace(/(es|s)$/, "");
  if (g === w || bare(g) === bare(w) || bare(g) === w || g === bare(w)) return true;
  return w.length >= 5 && editDistanceAtMostOne(g, w);
}

/** Ink from a browser, made safe: whole numbers on the grid, in pairs. Null when it isn’t that. */
export function cleanInk(raw: unknown): number[] | null {
  if (!Array.isArray(raw) || raw.length < 2 || raw.length % 2 !== 0 || raw.length > fakerMaxChunk) return null;
  if (!raw.every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  return (raw as number[]).map((n) => Math.round(Math.min(fakerGrid, Math.max(0, n))));
}

const present = (s: FakerState, ctx: { present: string[] }) => s.seats.filter((id) => ctx.present.includes(id));
const turns = (s: FakerState) => s.order.length * s.settings.perPlayer;
const drawerOf = (s: FakerState) => s.order[s.turn % s.order.length];

function startRound(s: FakerState, ctx: Ctx) {
  const here = present(s, ctx);
  const pool = here.length ? here : s.seats;
  if (!s.fakerBag.some((id) => pool.includes(id))) {
    s.fakerBag = shuffled(s.seats, ctx.rand);
    // A fresh bag never starts with whoever faked last.
    const first = s.fakerBag.findIndex((id) => pool.includes(id));
    const other = s.fakerBag.findIndex((id, i) => i > first && pool.includes(id));
    if (s.fakerBag[first] === s.faker && other >= 0) [s.fakerBag[first], s.fakerBag[other]] = [s.fakerBag[other], s.fakerBag[first]];
  }
  const at = s.fakerBag.findIndex((id) => pool.includes(id));
  s.faker = s.fakerBag.splice(at, 1)[0];
  if (s.categoryBag.length === 0) s.categoryBag = shuffled(fakerCategories.map((_, i) => i), ctx.rand);
  s.category = s.categoryBag.pop()!;
  const words = fakerCategories[s.category].words;
  s.word = words[Math.min(words.length - 1, Math.floor(ctx.rand() * words.length))];
  s.order = shuffled(s.seats, ctx.rand);
  s.turn = 0;
  s.lines = [];
  s.live = null;
  s.votes = {};
  s.result = null;
  s.phase = "look";
  s.endsAt = ctx.now + fakerTimes.look * 1000;
}

/** The next turn of someone who’s here, or the vote when the lines are done. */
function nextTurn(s: FakerState, ctx: Ctx, from: number) {
  s.live = null;
  const here = present(s, ctx);
  for (let t = from; t < turns(s); t++) {
    if (here.includes(s.order[t % s.order.length])) {
      s.turn = t;
      s.phase = "draw";
      s.endsAt = ctx.now + s.settings.lineTime * 1000;
      return;
    }
  }
  s.turn = turns(s);
  s.phase = "vote";
  s.endsAt = ctx.now + fakerTimes.vote * 1000;
}

function endLine(s: FakerState, ctx: Ctx) {
  if (s.live && s.live.points.length >= 2) s.lines.push(s.live);
  nextTurn(s, ctx, s.turn + 1);
}

function finish(s: FakerState, outcome: FakerOutcome, now: number, accused: string | null, guess: string | null) {
  const gained: Record<string, number> = Object.fromEntries(s.seats.map((id) => [id, 0]));
  if (outcome === "escaped") gained[s.faker] = fakerPoints.escape;
  else if (outcome === "guessed") gained[s.faker] = fakerPoints.guess;
  else if (outcome === "caught") {
    for (const id of s.seats) if (id !== s.faker) gained[id] = fakerPoints.caught + (s.votes[id] === s.faker ? fakerPoints.rightVote : 0);
  }
  for (const id of s.seats) s.scores[id] += gained[id];
  s.result = { outcome, faker: s.faker, category: fakerCategories[s.category].name, word: s.word, votes: { ...s.votes }, accused, guess, gained };
  s.phase = "result";
  s.endsAt = now + fakerTimes.result * 1000;
}

/** Count the votes: one clear top pick is accused. The faker accused gets a guess; anyone else, or a tie, and the faker got away. */
function settleVote(s: FakerState, ctx: Ctx) {
  const counts = new Map<string, number>();
  for (const pick of Object.values(s.votes)) counts.set(pick, (counts.get(pick) ?? 0) + 1);
  const top = Math.max(0, ...counts.values());
  const leaders = [...counts].filter(([, n]) => n === top).map(([id]) => id);
  const accused = top > 0 && leaders.length === 1 ? leaders[0] : null;
  if (accused === s.faker) {
    s.phase = "guess";
    s.endsAt = ctx.now + fakerTimes.guess * 1000;
  } else finish(s, "escaped", ctx.now, accused, null);
}

function nextRound(s: FakerState, ctx: Ctx) {
  if (s.round >= s.settings.rounds) {
    s.phase = "over";
    s.endsAt = 0;
    return;
  }
  s.round++;
  startRound(s, ctx);
}

export const fakerRules: GameRules<FakerState, FakerSettings, FakerView> = {
  id: "faker",
  ready: true,
  minPlayers: 4,
  maxPlayers: 10,
  defaultSettings: defaultFakerSettings,
  cleanSettings: cleanFakerSettings,
  settingsProblem: () => null,

  start(settings, seats: Seat[], ctx) {
    const ids = seats.map((p) => p.id);
    const s: FakerState = {
      settings: cleanFakerSettings(settings),
      seats: ids,
      away: [],
      scores: Object.fromEntries(ids.map((id) => [id, 0])),
      round: 1,
      phase: "look",
      categoryBag: [],
      fakerBag: [],
      category: 0,
      word: "",
      faker: "",
      order: [],
      turn: 0,
      lines: [],
      live: null,
      endsAt: 0,
      votes: {},
      result: null,
    };
    // Carry on last game’s bag, so whoever has just faked doesn’t fake again straight away.
    const last = ctx.last as Partial<FakerState> | undefined;
    if (Array.isArray(last?.fakerBag)) s.fakerBag = last.fakerBag.filter((id) => ids.includes(id));
    if (typeof last?.faker === "string") s.faker = last.faker;
    startRound(s, ctx);
    return s;
  },

  move(s, playerId, raw, ctx) {
    if (!raw || typeof raw !== "object") return "That move makes no sense";
    const m = raw as Record<string, unknown>;

    if (m.t === "next") {
      if (!ctx.byHost) return "The host moves on";
      if (s.phase === "look") nextTurn(s, ctx, 0);
      else if (s.phase === "result") nextRound(s, ctx);
      else return false;
      return true;
    }

    if (!playerId || !s.seats.includes(playerId)) return "You’re not in this game";

    if (m.t === "ink" || m.t === "lift") {
      // A line from a turn that’s over is dropped quietly: the phone hasn’t caught up yet.
      if (s.phase !== "draw" || m.turn !== s.turn || drawerOf(s) !== playerId) return false;
      if (ctx.now > s.endsAt + fakerGraceMs) return false;
      if (m.t === "lift") {
        if (!s.live) return false;
        endLine(s, ctx);
        return true;
      }
      const ink = cleanInk(m.points);
      if (!ink) return "That line didn’t come through";
      s.live ??= { by: playerId, points: [] };
      const room = fakerMaxLine - s.live.points.length;
      if (room <= 0) return false;
      s.live.points.push(...ink.slice(0, room));
      return true;
    }

    if (m.t === "vote") {
      if (s.phase !== "vote") return "There’s no vote now";
      if (s.votes[playerId]) return "You’ve voted";
      if (typeof m.pick !== "string" || m.pick === playerId || !s.seats.includes(m.pick)) return "Pick someone else";
      s.votes[playerId] = m.pick;
      if (present(s, ctx).every((id) => s.votes[id])) settleVote(s, ctx);
      return true;
    }

    if (m.t === "guess") {
      if (s.phase !== "guess") return "Not now";
      if (playerId !== s.faker) return "Only the faker guesses";
      if (typeof m.text !== "string") return "Type a word";
      const text = m.text.normalize("NFC").replace(/\s+/g, " ").trim().slice(0, fakerMaxGuess);
      if (!text) return "Type a word";
      finish(s, guessMatches(text, s.word) ? "guessed" : "caught", ctx.now, s.faker, text);
      return true;
    }

    return "That move makes no sense";
  },

  tick(s, ctx) {
    if (s.phase === "over") return false;
    const here = present(s, ctx);
    const away = s.seats.filter((id) => !here.includes(id));
    const changed = away.join() !== s.away.join();
    s.away = away;
    if (here.length < 3) {
      s.phase = "over";
      s.endsAt = 0;
      return true;
    }
    if (s.phase === "result") {
      if (ctx.now >= s.endsAt) {
        nextRound(s, ctx);
        return true;
      }
      return changed;
    }
    if (!here.includes(s.faker)) {
      if (s.phase === "guess") finish(s, "caught", ctx.now, s.faker, null);
      else finish(s, "fakerLeft", ctx.now, null, null);
      return true;
    }
    switch (s.phase) {
      case "look":
        if (ctx.now >= s.endsAt) {
          nextTurn(s, ctx, 0);
          return true;
        }
        return changed;
      case "draw":
        if (ctx.now >= s.endsAt + fakerGraceMs || !here.includes(drawerOf(s))) {
          endLine(s, ctx);
          return true;
        }
        return changed;
      case "vote":
        if (ctx.now >= s.endsAt || here.every((id) => s.votes[id])) {
          settleVote(s, ctx);
          return true;
        }
        return changed;
      case "guess":
        if (ctx.now >= s.endsAt) {
          finish(s, "caught", ctx.now, s.faker, null);
          return true;
        }
        return changed;
    }
    return changed;
  },

  view(s, viewerId) {
    const seated = viewerId !== null && s.seats.includes(viewerId);
    const showing = s.phase !== "over";
    return {
      phase: s.phase,
      round: s.round,
      rounds: s.settings.rounds,
      perPlayer: s.settings.perPlayer,
      lineTime: s.settings.lineTime,
      players: s.seats.map((id) => ({ id, score: s.scores[id], left: s.away.includes(id) })),
      endsAt: s.endsAt,
      category: fakerCategories[s.category].name,
      card: seated && showing && s.phase !== "result" ? (viewerId === s.faker ? { faker: true } : { faker: false, word: s.word }) : null,
      order: [...s.order],
      turn: s.turn,
      turns: turns(s),
      drawer: s.phase === "draw" ? drawerOf(s) : null,
      lines: s.lines,
      live: s.live,
      voted: s.phase === "vote" ? Object.keys(s.votes) : [],
      myVote: viewerId ? (s.votes[viewerId] ?? null) : null,
      caught: s.phase === "guess" ? s.faker : null,
      result: s.phase === "result" ? s.result : null,
    };
  },
};
