import { bluffQuestions, bluffTopicNames, type BluffQuestion } from "./bluff-questions.ts";
import type { Ctx, GameRules, MoveCtx, Seat } from "./types.ts";

import { bluffChoices, defaultBluffSettings, findPoints, foolPoints, maxFakeLength, pickSeconds, pointsSeconds, revealFirstMs, revealStepMs, truthHoldMs, type BluffSettings } from "./bluff-settings.ts";
export { bluffChoices, defaultBluffSettings, findPoints, foolPoints, maxFakeLength, pickSeconds, pointsSeconds, revealFirstMs, revealStepMs, truthHoldMs, type BluffSettings } from "./bluff-settings.ts";

export type BluffPhase = "write" | "pick" | "reveal" | "points" | "over";

interface Answer {
  id: string;
  text: string;
  /** Who wrote it; null is the truth. */
  by: string | null;
}

export interface BluffResult {
  found: boolean;
  /** Who your fake fooled. */
  fooled: string[];
  points: number;
}

export interface BluffState {
  settings: BluffSettings;
  players: Seat[];
  questions: BluffQuestion[];
  index: number;
  phase: BluffPhase;
  endsAt: number;
  fakes: Record<string, string>;
  answers: Answer[];
  picks: Record<string, string>;
  /** Answer ids uncovered together, in order; the truth is the last step. */
  steps: string[][];
  step: number;
  nextStepAt: number;
  results: Record<string, BluffResult>;
  scores: Record<string, number>;
}

export interface BluffAnswerView {
  id: string;
  text: string;
  /** Uncovered: who wrote it (null for the truth). Not yet: undefined. */
  by?: string | null;
  truth?: boolean;
  fooled?: string[];
  /** Uncovered in the latest step. */
  fresh?: boolean;
}

export interface BluffView {
  phase: BluffPhase;
  /** 1-based question number. */
  number: number;
  total: number;
  endsAt: number | null;
  writeTime: number;
  question: { kind: BluffQuestion["kind"]; topic: string; text: string };
  /** Everyone playing, in seat order. */
  players: string[];
  scores: Record<string, number>;
  /** Who has written (write) or picked (pick). */
  done: string[];
  /** Your fake answer. */
  mine: string | null;
  /** Pick: the answers you can choose from (never your own). Reveal on: every answer. */
  answers: BluffAnswerView[] | null;
  myPick: string | null;
  /** The real answer, once uncovered. */
  truth: string | null;
  /** Points this question, once the reveal is done. */
  results: Record<string, BluffResult> | null;
}

// ---------------------------------------------------------------- too close to the truth

const stopWords = new Set(
  "a an the of to in on at by for with and or is are was were be it its that this from as your you their his her them they who which what when than then into out up very so not no some any one ones"
    .split(" "),
);

export function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/(\d)[,. ](?=\d{3}\b)/g, "$1")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function contentWords(text: string): string[] {
  return normalise(text)
    .split(" ")
    .filter((w) => w && !stopWords.has(w) && (w.length > 1 || /\d/.test(w)));
}

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const keep = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = keep;
    }
  }
  return row[b.length];
}

/** Same word, give or take an ending or a typo: rabbit / rabbits, colour / color. */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const da = a.replace(/\D/g, "");
  const db = b.replace(/\D/g, "");
  if (da || db) return da !== "" && da === db;
  if (a.length < 4 || b.length < 4) return false;
  if (a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5)) return true;
  return editDistance(a, b) <= (Math.min(a.length, b.length) >= 7 ? 2 : 1);
}

/** True when a fake gives the real answer away. */
export function tooClose(fake: string, truth: string): boolean {
  const f = normalise(fake);
  const t = normalise(truth);
  if (!f || !t) return false;
  if (f === t || ` ${f} `.includes(` ${t} `)) return true;
  const fw = contentWords(fake);
  const tw = contentWords(truth);
  if (tw.length === 0) return false;
  // The answer’s number gives it away on its own: “38 mins” for “38 minutes”.
  if (tw.some((w) => /^\d+$/.test(w) && fw.includes(w))) return true;
  const matched = tw.filter((w) => fw.some((x) => sameWord(w, x))).length;
  if (tw.length <= 2) {
    // A short answer: every key word is there, or the fake is nothing but answer words.
    return matched === tw.length || (fw.length > 0 && fw.every((x) => tw.some((w) => sameWord(w, x))));
  }
  return matched / tw.length >= 0.6;
}

// ---------------------------------------------------------------- rules

function pickFrom<T>(list: readonly T[], value: unknown, fallback: T): T {
  return list.includes(value as T) ? (value as T) : fallback;
}

export function cleanBluffSettings(raw: unknown): BluffSettings {
  const s = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const d = defaultBluffSettings;
  return {
    questions: pickFrom(bluffChoices.questions, s.questions, d.questions),
    writeTime: pickFrom(bluffChoices.writeTime, s.writeTime, d.writeTime),
  };
}

function shuffle<T>(list: readonly T[], rand: () => number): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const seated = (state: BluffState, id: string | null): id is string => id !== null && state.players.some((p) => p.id === id);
const here = (state: BluffState, present: string[]) => state.players.filter((p) => present.includes(p.id)).map((p) => p.id);
const question = (state: BluffState) => state.questions[state.index];

export function startBluff(settings: BluffSettings, players: Seat[], ctx: Ctx): BluffState {
  const state: BluffState = {
    settings,
    players,
    questions: shuffle(bluffQuestions, ctx.rand).slice(0, settings.questions),
    index: 0,
    phase: "write",
    endsAt: 0,
    fakes: {},
    answers: [],
    picks: {},
    steps: [],
    step: 0,
    nextStepAt: 0,
    results: {},
    scores: Object.fromEntries(players.map((p) => [p.id, 0])),
  };
  beginQuestion(state, ctx.now);
  return state;
}

function beginQuestion(state: BluffState, now: number) {
  state.phase = "write";
  state.endsAt = now + state.settings.writeTime * 1000;
  state.fakes = {};
  state.answers = [];
  state.picks = {};
  state.steps = [];
  state.step = 0;
  state.results = {};
}

function endWriting(state: BluffState, ctx: Ctx) {
  const list = [{ text: question(state).answer, by: null as string | null }, ...Object.entries(state.fakes).map(([by, text]) => ({ text, by }))];
  state.answers = shuffle(list, ctx.rand).map((a, i) => ({ id: `a${i}`, ...a }));
  if (state.answers.length === 1) return endPicking(state, ctx.now);
  state.phase = "pick";
  state.endsAt = ctx.now + pickSeconds * 1000;
}

function endPicking(state: BluffState, now: number) {
  const truthId = state.answers.find((a) => a.by === null)!.id;
  const results: Record<string, BluffResult> = {};
  for (const p of state.players) {
    const found = state.picks[p.id] === truthId;
    const mine = state.answers.find((a) => a.by === p.id);
    const fooled = mine ? state.players.filter((q) => state.picks[q.id] === mine.id).map((q) => q.id) : [];
    results[p.id] = { found, fooled, points: (found ? findPoints : 0) + fooled.length * foolPoints };
    state.scores[p.id] = (state.scores[p.id] ?? 0) + results[p.id].points;
  }
  state.results = results;
  const fooledBy = (a: Answer) => (a.by ? (results[a.by]?.fooled.length ?? 0) : 0);
  const fakes = state.answers.filter((a) => a.by !== null);
  const flops = fakes.filter((a) => fooledBy(a) === 0).map((a) => a.id);
  const hits = fakes
    .filter((a) => fooledBy(a) > 0)
    .sort((a, b) => fooledBy(a) - fooledBy(b))
    .map((a) => [a.id]);
  // Fakes that fooled nobody all at once, then each one that worked (best last), then the truth.
  state.steps = [...(flops.length ? [flops] : []), ...hits, [truthId]];
  state.step = 0;
  state.nextStepAt = now + revealFirstMs;
  state.phase = "reveal";
  state.endsAt = 0;
}

function toPoints(state: BluffState, now: number) {
  state.step = state.steps.length;
  state.phase = "points";
  state.endsAt = now + pointsSeconds * 1000;
}

function nextQuestion(state: BluffState, now: number) {
  if (state.index + 1 >= state.questions.length) {
    state.phase = "over";
    state.endsAt = 0;
    return;
  }
  state.index++;
  beginQuestion(state, now);
}

/** Someone can pick when there’s an answer that isn’t theirs (the truth always is). */
const canPick = (state: BluffState, id: string) => state.answers.some((a) => a.by !== id);

function allWritten(state: BluffState, present: string[]) {
  return here(state, present).every((id) => state.fakes[id] !== undefined);
}

function allPicked(state: BluffState, present: string[]) {
  return here(state, present).every((id) => state.picks[id] !== undefined || !canPick(state, id));
}

function move(state: BluffState, playerId: string | null, raw: unknown, ctx: MoveCtx): boolean | string {
  const m = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;

  if (m.type === "next") {
    if (!ctx.byHost) return "Only the host moves on";
    if (state.phase === "reveal") toPoints(state, ctx.now);
    else if (state.phase === "points") nextQuestion(state, ctx.now);
    else return false;
    return true;
  }

  if (m.type === "write") {
    if (!seated(state, playerId)) return "You’re watching this one";
    if (state.phase !== "write") return "Writing time is over";
    if (typeof m.text !== "string") return "Write an answer first";
    const text = m.text.replace(/\s+/g, " ").trim();
    if (!text) return "Write an answer first";
    if (text.length > maxFakeLength) return `Keep it under ${maxFakeLength} characters`;
    if (tooClose(text, question(state).answer)) return "Too close to the real answer, try another";
    const clash = Object.entries(state.fakes).some(([by, other]) => by !== playerId && normalise(other) === normalise(text));
    if (clash) return "Someone already wrote that, try another";
    state.fakes[playerId] = text;
    if (allWritten(state, ctx.present)) endWriting(state, ctx);
    return true;
  }

  if (m.type === "pick") {
    if (!seated(state, playerId)) return "You’re watching this one";
    if (state.phase !== "pick") return "Picking time is over";
    if (state.picks[playerId]) return "You’ve already picked";
    const answer = state.answers.find((a) => a.id === m.answer);
    if (!answer) return "No such answer";
    if (answer.by === playerId) return "That one’s yours";
    state.picks[playerId] = answer.id;
    if (allPicked(state, ctx.present)) endPicking(state, ctx.now);
    return true;
  }

  return "Unknown move";
}

function tick(state: BluffState, ctx: Ctx): boolean {
  if (state.phase === "over") return false;
  if (here(state, ctx.present).length < 2) {
    state.phase = "over";
    state.endsAt = 0;
    return true;
  }
  if (state.phase === "write") {
    if (ctx.now < state.endsAt && !allWritten(state, ctx.present)) return false;
    endWriting(state, ctx);
    return true;
  }
  if (state.phase === "pick") {
    if (ctx.now < state.endsAt && !allPicked(state, ctx.present)) return false;
    endPicking(state, ctx.now);
    return true;
  }
  if (state.phase === "reveal") {
    if (ctx.now < state.nextStepAt) return false;
    if (state.step >= state.steps.length) toPoints(state, ctx.now);
    else {
      state.step++;
      state.nextStepAt = ctx.now + (state.step >= state.steps.length ? truthHoldMs : revealStepMs);
    }
    return true;
  }
  if (ctx.now < state.endsAt) return false;
  nextQuestion(state, ctx.now);
  return true;
}

export function bluffView(state: BluffState, viewerId: string | null): BluffView {
  const q = question(state);
  const me = seated(state, viewerId) ? viewerId : null;
  const settled = state.phase === "points" || state.phase === "over";
  const shown = new Set(state.steps.slice(0, state.step).flat());
  const fresh = new Set(state.phase === "reveal" && state.step > 0 ? state.steps[state.step - 1] : []);
  const truthShown = settled || (state.phase === "reveal" && state.step >= state.steps.length);

  let answers: BluffAnswerView[] | null = null;
  if (state.phase === "pick") {
    answers = state.answers.filter((a) => me === null || a.by !== me).map((a) => ({ id: a.id, text: a.text }));
  } else if ((state.phase === "reveal" || settled) && state.answers.length) {
    answers = state.answers.map((a) => {
      if (!shown.has(a.id) && !settled) return { id: a.id, text: a.text };
      return {
        id: a.id,
        text: a.text,
        by: a.by,
        truth: a.by === null,
        fooled: state.players.filter((p) => state.picks[p.id] === a.id).map((p) => p.id),
        ...(fresh.has(a.id) ? { fresh: true } : {}),
      };
    });
  }

  return {
    phase: state.phase,
    number: state.index + 1,
    total: state.questions.length,
    endsAt: state.phase === "write" || state.phase === "pick" || state.phase === "points" ? state.endsAt : null,
    writeTime: state.settings.writeTime,
    question: { kind: q.kind, topic: bluffTopicNames[q.topic], text: q.text },
    players: state.players.map((p) => p.id),
    // Points land with the table after the reveal, so the scores can’t give it away.
    scores: Object.fromEntries(Object.entries(state.scores).map(([id, score]) => [id, state.phase === "reveal" ? score - (state.results[id]?.points ?? 0) : score])),
    done: state.phase === "write" ? Object.keys(state.fakes) : state.phase === "pick" ? Object.keys(state.picks) : [],
    mine: me ? (state.fakes[me] ?? null) : null,
    answers,
    myPick: me ? (state.picks[me] ?? null) : null,
    truth: truthShown ? q.answer : null,
    results: settled ? state.results : null,
  };
}

export const bluffRules: GameRules<BluffState, BluffSettings, BluffView> = {
  id: "bluff",
  ready: true,
  minPlayers: 3,
  maxPlayers: 10,
  defaultSettings: defaultBluffSettings,
  cleanSettings: cleanBluffSettings,
  settingsProblem: () => null,
  start: startBluff,
  move,
  tick,
  view: (state, viewerId) => bluffView(state, viewerId),
};
