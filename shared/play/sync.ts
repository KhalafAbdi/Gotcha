import { shuffled } from "./race.ts";
import { syncPrompts } from "./sync-prompts.ts";
import { cleanSyncSettings, defaultSyncSettings, syncMaxAnswer, type SyncSettings } from "./sync-settings.ts";
import type { Ctx, GameRules, Seat } from "./types.ts";

export { cleanSyncSettings, defaultSyncSettings, type SyncSettings } from "./sync-settings.ts";

/** A reveal moves on by itself after this, if the host doesn’t. */
export const syncRevealMs = 90_000;
/** The last prompt scores double when everyone writes the same thing. */
export const syncBonus = 2;

export type SyncPhase = "answer" | "reveal" | "over";

interface Player {
  id: string;
  score: number;
  /** Other people who wrote what you wrote, over the game. */
  matched: number;
  /** Answers nobody else wrote. */
  lone: number;
  left: boolean;
}

export interface SyncState {
  settings: SyncSettings;
  phase: SyncPhase;
  players: Player[];
  prompts: string[];
  index: number;
  answers: Record<string, string>;
  /** Groups the host said are the same, by group id, in order. */
  merges: [string, string][];
  endsAt: number;
}

export interface SyncGroup {
  id: string;
  /** The answer as most of the group wrote it. */
  text: string;
  /** Other spellings in the group. */
  also: string[];
  members: string[];
  /** Each member scores this. */
  points: number;
}

export interface SyncPlayerView {
  id: string;
  score: number;
  matched: number;
  lone: number;
  left: boolean;
  answered: boolean;
}

export interface SyncView {
  phase: SyncPhase;
  settings: SyncSettings;
  players: SyncPlayerView[];
  endsAt: number;
  round: { key: string; index: number; total: number; prompt: string; bonus: boolean } | null;
  /** Your own answer this round: nobody else’s ever shows before the reveal. */
  mine: string | null;
  answered: number;
  answering: number;
  /** Reveal only: biggest first. */
  groups: SyncGroup[] | null;
  /** Reveal only: everyone wrote the same on the bonus round. */
  double: boolean;
  merges: number;
}

export type SyncMove = { t: "answer"; text: string } | { t: "merge"; a: string; b: string } | { t: "unmerge" } | { t: "next" };

// ——— Matching ———

/** Lower case, no accents or punctuation, no leading “a”, “an” or “the”, no spaces. */
export function foldAnswer(text: string): string {
  const words = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[’']/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  if (words.length > 1 && ["a", "an", "the"].includes(words[0])) words.shift();
  return words.join("");
}

/** The answer and the singulars it might be a plural of: apples, apple; cherries, cherry; boxes, box. */
export function answerForms(text: string): string[] {
  const w = foldAnswer(text);
  if (!w) return [];
  const forms = new Set([w]);
  const add = (f: string) => f.length >= 3 && forms.add(f);
  if (w.endsWith("ies")) add(w.slice(0, -3) + "y");
  if (w.endsWith("es")) add(w.slice(0, -2));
  if (w.endsWith("s") && !w.endsWith("ss")) add(w.slice(0, -1));
  return [...forms];
}

/** Answers in groups: two answers share a group when one could be the other, or the host merged them. */
export function groupAnswers(answers: Record<string, string>, merges: [string, string][] = []): { id: string; members: string[] }[] {
  const ids = Object.keys(answers).filter((id) => foldAnswer(answers[id]));
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    while (parent.get(x) !== x) x = parent.get(x)!;
    return x;
  };
  const union = (a: string, b: string) => {
    const [ra, rb] = [find(a), find(b)];
    if (ra !== rb) parent.set(ra < rb ? rb : ra, ra < rb ? ra : rb);
  };
  // Join the players who share a form, through the form itself.
  for (const id of ids) {
    const node = `p:${id}`;
    parent.set(node, node);
    for (const f of answerForms(answers[id])) {
      const key = `f:${f}`;
      if (!parent.has(key)) parent.set(key, key);
      union(node, key);
    }
  }
  const base = new Map<string, string[]>();
  for (const id of ids) {
    const root = find(`p:${id}`);
    base.set(root, [...(base.get(root) ?? []), id]);
  }
  // A group’s id: the smallest plain answer in it, the same however the players were ordered.
  const groups = new Map<string, string[]>();
  for (const members of base.values()) {
    const id = members.map((m) => foldAnswer(answers[m])).sort()[0];
    groups.set(id, members);
  }
  const top = new Map([...groups.keys()].map((k) => [k, k]));
  const findTop = (x: string): string => {
    while (top.get(x) !== x) x = top.get(x)!;
    return x;
  };
  for (const [a, b] of merges) {
    if (!top.has(a) || !top.has(b)) continue;
    const [ra, rb] = [findTop(a), findTop(b)];
    if (ra !== rb) top.set(ra < rb ? rb : ra, ra < rb ? ra : rb);
  }
  const out = new Map<string, string[]>();
  for (const [id, members] of groups) {
    const root = findTop(id);
    out.set(root, [...(out.get(root) ?? []), ...members]);
  }
  return [...out].map(([id, members]) => ({ id, members: members.sort() }));
}

const presentIds = (state: SyncState, ctx: { present: string[] }) => state.players.filter((p) => ctx.present.includes(p.id)).map((p) => p.id);
const isBonus = (state: SyncState) => state.index === state.prompts.length - 1;

/** This round’s groups with their points, biggest first. */
export function scoreRound(state: SyncState): { groups: SyncGroup[]; double: boolean } {
  const raw = groupAnswers(state.answers, state.merges);
  const here = state.players.filter((p) => !p.left);
  const double =
    isBonus(state) && raw.length === 1 && raw[0].members.length >= 2 && here.every((p) => raw[0].members.includes(p.id));
  const groups = raw.map(({ id, members }) => {
    const counts = new Map<string, number>();
    for (const m of members) {
      const text = state.answers[m];
      const key = [...counts.keys()].find((k) => k.toLowerCase() === text.toLowerCase()) ?? text;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    // Most common first; on a tie, the one without “a”, “an” or “the”.
    const article = (t: string) => (/^(a|an|the)\s/i.test(t) ? 1 : 0);
    const spellings = [...counts].sort((x, y) => y[1] - x[1] || article(x[0]) - article(y[0]) || x[0].localeCompare(y[0])).map(([t]) => t);
    return { id, text: spellings[0], also: spellings.slice(1), members, points: (members.length - 1) * (double ? syncBonus : 1) };
  });
  groups.sort((x, y) => y.members.length - x.members.length || x.id.localeCompare(y.id));
  return { groups, double };
}

/** A clean answer, or a string saying what’s wrong. */
export function cleanAnswer(raw: unknown): string | { problem: string } {
  if (typeof raw !== "string") return { problem: "Type an answer" };
  const text = raw.normalize("NFC").replace(/\s+/g, " ").trim().slice(0, syncMaxAnswer);
  if (!foldAnswer(text)) return { problem: "Type an answer" };
  return text;
}

function startRound(state: SyncState, ctx: Ctx) {
  state.index++;
  state.answers = {};
  state.merges = [];
  if (state.index >= state.prompts.length) {
    state.phase = "over";
    return;
  }
  state.phase = "answer";
  state.endsAt = ctx.now + state.settings.answerTime * 1000;
}

function reveal(state: SyncState, ctx: Ctx) {
  state.phase = "reveal";
  state.endsAt = ctx.now + syncRevealMs;
}

/** Adds this round’s points and moves on. */
function settle(state: SyncState, ctx: Ctx) {
  const { groups } = scoreRound(state);
  for (const g of groups) {
    for (const id of g.members) {
      const p = state.players.find((x) => x.id === id);
      if (!p) continue;
      p.score += g.points;
      p.matched += g.members.length - 1;
      if (g.members.length === 1) p.lone++;
    }
  }
  startRound(state, ctx);
}

export const syncRules: GameRules<SyncState, SyncSettings, SyncView> = {
  id: "sync",
  ready: true,
  minPlayers: 3,
  maxPlayers: 10,
  defaultSettings: defaultSyncSettings,
  cleanSettings: cleanSyncSettings,
  settingsProblem: () => null,

  start(settings, seats: Seat[], ctx) {
    const s = cleanSyncSettings(settings);
    const state: SyncState = {
      settings: s,
      phase: "answer",
      players: seats.map((x) => ({ id: x.id, score: 0, matched: 0, lone: 0, left: false })),
      prompts: shuffled(syncPrompts, ctx.rand).slice(0, s.prompts),
      index: -1,
      answers: {},
      merges: [],
      endsAt: 0,
    };
    startRound(state, ctx);
    return state;
  },

  move(state, playerId, raw, ctx) {
    if (!raw || typeof raw !== "object") return "That move isn’t right";
    const move = raw as Record<string, unknown>;

    if (move.t === "next") {
      if (!ctx.byHost) return "Only the host moves on";
      if (state.phase === "answer") reveal(state, ctx);
      else if (state.phase === "reveal") settle(state, ctx);
      else return false;
      return true;
    }

    if (move.t === "merge" || move.t === "unmerge") {
      if (!ctx.byHost) return "Only the host merges answers";
      if (state.phase !== "reveal") return false;
      if (move.t === "unmerge") return state.merges.pop() !== undefined;
      const groups = scoreRound(state).groups;
      const a = groups.find((g) => g.id === move.a);
      const b = groups.find((g) => g.id === move.b);
      if (!a || !b || a === b) return "Pick two different answers";
      state.merges.push([a.id, b.id]);
      return true;
    }

    if (move.t === "answer") {
      if (playerId === null || !state.players.some((p) => p.id === playerId)) return false;
      if (state.phase !== "answer") return "Time’s up";
      const answer = cleanAnswer(move.text);
      if (typeof answer !== "string") return answer.problem;
      state.answers[playerId] = answer;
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
    const here = presentIds(state, ctx);
    if (here.length < syncRules.minPlayers) {
      state.phase = "over";
      return true;
    }
    if (state.phase === "answer") {
      if (ctx.now >= state.endsAt || here.every((id) => state.answers[id] !== undefined)) {
        reveal(state, ctx);
        return true;
      }
      return changed;
    }
    if (ctx.now >= state.endsAt) {
      settle(state, ctx);
      return true;
    }
    return changed;
  },

  view(state, viewerId) {
    const showing = state.phase !== "over" && state.index < state.prompts.length;
    const here = state.players.filter((p) => !p.left);
    const scored = state.phase === "reveal" ? scoreRound(state) : null;
    return {
      phase: state.phase,
      settings: state.settings,
      players: state.players.map((p) => ({
        id: p.id,
        score: p.score,
        matched: p.matched,
        lone: p.lone,
        left: p.left,
        answered: state.phase === "answer" && state.answers[p.id] !== undefined,
      })),
      endsAt: state.endsAt,
      round: showing
        ? { key: `${state.index}`, index: state.index + 1, total: state.prompts.length, prompt: state.prompts[state.index], bonus: isBonus(state) }
        : null,
      mine: viewerId ? (state.answers[viewerId] ?? null) : null,
      answered: here.filter((p) => state.answers[p.id] !== undefined).length,
      answering: here.length,
      groups: scored ? scored.groups : null,
      double: scored ? scored.double : false,
      merges: state.phase === "reveal" ? state.merges.length : 0,
    };
  },
};
