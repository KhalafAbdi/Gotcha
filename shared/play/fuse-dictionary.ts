import * as lists from "./fuse-words.ts";

export type FuseDifficulty = "easy" | "normal" | "hard";

/** The letters you collect for a bonus life: the rare ones (q, x, z…) are left out. */
export const fuseAlphabet = "abcdefghijklmnoprstuvwy";

export const fuseLetterPattern = /^[a-z]+$/;

const split = (text: string) => text.split(/\s+/).filter(Boolean);
const vowels = "aeiouy";
const isVowel = (ch: string) => vowels.includes(ch);

/** stop → stopp, run → runn: one short vowel before a final consonant doubles it. */
function doubled(word: string): string {
  return /^[^aeiou]*[aeiou][bdgmnprt]$/.test(word) ? word + word[word.length - 1] : word;
}

function plural(w: string): string {
  if (/(s|x|z|sh)$/.test(w) || /[^m]ch$/.test(w)) return w + "es";
  if (/[^aeiou]y$/.test(w)) return w.slice(0, -1) + "ies";
  return w + "s";
}

function verbForms(w: string, past: boolean): string[] {
  const out = [w.endsWith("o") ? w + "es" : plural(w)];
  const d = doubled(w);
  if (w.endsWith("ie")) out.push(w.slice(0, -2) + "ying");
  else if (w.endsWith("e") && !/(ee|ye|oe)$/.test(w)) out.push(w.slice(0, -1) + "ing");
  else out.push(d + "ing");
  if (past) {
    if (w.endsWith("e")) out.push(w + "d");
    else if (/[^aeiou]y$/.test(w)) out.push(w.slice(0, -1) + "ied");
    else out.push(d + "ed");
    out.push(...out.slice(1, 2).map((ing) => ing.slice(0, -3) + "er"));
  }
  return out;
}

function adjectiveForms(w: string): string[] {
  const out: string[] = [];
  const stem = w.endsWith("y") && !isVowel(w[w.length - 2]) ? w.slice(0, -1) + "i" : w;
  if (w.length <= 6 || w.endsWith("y")) {
    if (w.endsWith("e")) out.push(w + "r", w + "st");
    else {
      const d = stem === w ? doubled(w) : stem;
      out.push(d + "er", d + "est");
    }
  }
  if (w.endsWith("le")) out.push(w.slice(0, -1) + "y");
  else if (stem !== w) out.push(stem + "ly");
  else if (!w.endsWith("ly")) out.push(w + "ly");
  out.push(w + "ness");
  return out;
}

export interface FuseDictionary {
  /** Every word that counts, inflected forms included. */
  words: Set<string>;
  /** Base forms only: chunks are picked from these, so there are always real words to find. */
  base: string[];
}

function build(): FuseDictionary {
  const words = new Set<string>();
  const base = new Set<string>();
  const add = (list: string[]) => list.forEach((w) => words.add(w));
  for (const w of split(lists.nouns)) add([w, plural(w)]), base.add(w);
  for (const w of split(lists.verbs)) add([w, ...verbForms(w, true)]), base.add(w);
  for (const w of split(lists.irregularVerbs)) add([w, ...verbForms(w, false)]), base.add(w);
  for (const w of split(lists.adjectives)) add([w, ...adjectiveForms(w)]), base.add(w);
  for (const w of split(lists.other)) add([w]), base.add(w);
  for (const w of words) if (!fuseLetterPattern.test(w) || w.length < 2) words.delete(w);
  return { words, base: [...base].filter((w) => fuseLetterPattern.test(w) && w.length >= 3) };
}

let dictionary: FuseDictionary | undefined;

export function fuseDictionary(): FuseDictionary {
  return (dictionary ??= build());
}

/** How many base words hold each 2- and 3-letter chunk. */
function chunkCounts(): Map<string, number> {
  const counts = new Map<string, number>();
  for (const w of fuseDictionary().base) {
    const seen = new Set<string>();
    for (let n = 2; n <= 3; n++) for (let i = 0; i + n <= w.length; i++) seen.add(w.slice(i, i + n));
    for (const c of seen) counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  return counts;
}

/** Fewest base words a chunk needs at each difficulty, and the most it may have (so hard ones stay hard), as shares of the base words. */
const bands: Record<FuseDifficulty, { min: number; max: number }> = {
  easy: { min: 0.018, max: 1 },
  normal: { min: 0.0075, max: 1 },
  hard: { min: 0.0035, max: 0.016 },
};

const chunkCache = new Map<FuseDifficulty, string[]>();

/** The chunks a game at this difficulty picks from, each held by enough words. */
export function fuseChunks(difficulty: FuseDifficulty): string[] {
  let list = chunkCache.get(difficulty);
  if (!list) {
    const size = fuseDictionary().base.length;
    const min = Math.max(6, Math.round(bands[difficulty].min * size));
    const max = Math.round(bands[difficulty].max * size);
    list = [...chunkCounts()].filter(([, n]) => n >= min && n <= max).map(([c]) => c).sort();
    chunkCache.set(difficulty, list);
  }
  return list;
}

/** Base words holding this chunk: for tests, and to show a word someone could have played. */
export function wordsWithChunk(chunk: string): string[] {
  return fuseDictionary().base.filter((w) => w.includes(chunk));
}
