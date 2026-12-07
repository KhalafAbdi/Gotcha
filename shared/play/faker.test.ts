import { describe, expect, it } from "vitest";
import { cleanInk, cleanFakerSettings, defaultFakerSettings, fakerGraceMs, fakerRules, guessMatches, type FakerSettings, type FakerState } from "./faker.ts";
import { fakerMaxChunk, fakerMaxLine, fakerPoints, fakerTimes } from "./faker-settings.ts";
import { fakerCategories } from "./faker-words.ts";
import { seeded } from "./race.ts";

const seats = ["a", "b", "c", "d", "e"].map((id) => ({ id, name: id.toUpperCase() }));
const ids = seats.map((s) => s.id);

function begin(settings: Partial<FakerSettings> = {}, seed = 5) {
  return fakerRules.start({ ...defaultFakerSettings, ...settings }, seats, { now: 0, present: ids, rand: seeded(seed) });
}

const move = (s: FakerState, by: string | null, m: unknown, now = 1000, present = ids, byHost = false) =>
  fakerRules.move(s, by, m, { now, present, rand: seeded(9), byHost });
const tick = (s: FakerState, now: number, present = ids) => fakerRules.tick(s, { now, present, rand: seeded(3) });
const view = (s: FakerState, id: string | null) => fakerRules.view(s, id, { now: 0 });
const drawer = (s: FakerState) => s.order[s.turn % s.order.length];

/** Past the card, into the first line. */
function toDrawing(s: FakerState) {
  expect(tick(s, fakerTimes.look * 1000)).toBe(true);
  expect(s.phase).toBe("draw");
}

/** Every turn draws a short line and lifts. */
function drawAll(s: FakerState, now = 10_000) {
  while (s.phase === "draw") {
    const turn = s.turn;
    expect(move(s, drawer(s), { t: "ink", turn, points: [100, 100, 200, 220] }, now)).toBe(true);
    expect(move(s, drawer(s), { t: "lift", turn }, now)).toBe(true);
  }
}

function voteFor(s: FakerState, pick: (voter: string) => string, now = 20_000) {
  for (const id of ids) move(s, id, { t: "vote", pick: pick(id) }, now);
}

describe("faker", () => {
  it("cleans settings from a browser", () => {
    expect(cleanFakerSettings({ rounds: 7, perPlayer: 3, lineTime: "20" })).toEqual(defaultFakerSettings);
    expect(cleanFakerSettings({ rounds: 5, perPlayer: 1, lineTime: 10 })).toEqual({ rounds: 5, perPlayer: 1, lineTime: 10 });
    expect(cleanFakerSettings(null)).toEqual(defaultFakerSettings);
  });

  it("has plenty to draw", () => {
    const words = fakerCategories.flatMap((c) => c.words);
    expect(fakerCategories.length).toBeGreaterThanOrEqual(20);
    expect(words.length).toBeGreaterThanOrEqual(200);
    for (const c of fakerCategories) expect(new Set(c.words).size).toBe(c.words.length);
  });

  it("lets everyone fake once before anyone fakes twice, across games in a room", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const fakers: string[] = [];
      let last: FakerState | undefined;
      // Five one-round games, then five more: the same bag runs on from game to game.
      for (let game = 0; game < 10; game++) {
        const s = fakerRules.start({ ...defaultFakerSettings, rounds: 1 }, seats, { now: 0, present: ids, rand: seeded(seed * 100 + game), last });
        fakers.push(s.faker);
        last = s;
      }
      expect(new Set(fakers.slice(0, 5)).size).toBe(5);
      expect(new Set(fakers.slice(5)).size).toBe(5);
      for (let i = 1; i < fakers.length; i++) expect(fakers[i]).not.toBe(fakers[i - 1]);
    }
  });

  it("ignores a last game it can’t read", () => {
    const s = fakerRules.start(defaultFakerSettings, seats, { now: 0, present: ids, rand: seeded(1), last: { fakerBag: "nope", faker: 3 } });
    expect(ids).toContain(s.faker);
  });

  it("deals one faker a round and shows the word to everyone else", () => {
    const s = begin();
    expect(s.phase).toBe("look");
    expect(ids).toContain(s.faker);
    expect(fakerCategories[s.category].words).toContain(s.word);
    for (const id of ids) {
      const v = view(s, id);
      expect(v.category).toBe(fakerCategories[s.category].name);
      expect(v.card).toEqual(id === s.faker ? { faker: true } : { faker: false, word: s.word });
    }
  });

  it("never sends the word to the faker or the screen, or says who the faker is, before the reveal", () => {
    const s = begin();
    const others = ids.filter((id) => id !== s.faker);
    const check = () => {
      for (const id of [s.faker, null]) expect(JSON.stringify(view(s, id)).toLowerCase()).not.toContain(s.word.toLowerCase());
      for (const id of [...others, null]) {
        const v = view(s, id);
        expect(v.caught).toBeNull();
        expect(v.result).toBeNull();
        expect(v.card === null || v.card.faker === false).toBe(true);
      }
    };
    check();
    toDrawing(s);
    check();
    drawAll(s);
    expect(s.phase).toBe("vote");
    check();
    move(s, others[0], { t: "vote", pick: others[1] }, 20_000);
    check();
    expect(view(s, others[2]).voted).toEqual([others[0]]);
    expect(view(s, others[2]).myVote).toBeNull();
    expect(view(s, others[0]).myVote).toBe(others[1]);
  });

  it("takes turns twice round the table, one line each", () => {
    const s = begin({ perPlayer: 2 });
    toDrawing(s);
    expect(view(s, "a").turns).toBe(10);
    const by: string[] = [];
    while (s.phase === "draw") {
      by.push(drawer(s));
      expect(move(s, ids.find((id) => id !== drawer(s))!, { t: "ink", turn: s.turn, points: [1, 1, 2, 2] })).toBe(false);
      move(s, drawer(s), { t: "ink", turn: s.turn, points: [1, 1, 2, 2] });
      move(s, drawer(s), { t: "lift", turn: s.turn });
    }
    expect(by).toEqual([...s.order, ...s.order]);
    expect(s.lines).toHaveLength(10);
    expect(s.phase).toBe("vote");
  });

  it("shows the line as it’s drawn, and caps it", () => {
    const s = begin();
    toDrawing(s);
    const d = drawer(s);
    expect(move(s, d, { t: "ink", turn: s.turn, points: [10.4, -5, 2000, 500] })).toBe(true);
    expect(view(s, "a").live).toEqual({ by: d, points: [10, 0, 1000, 500] });
    expect(move(s, d, { t: "ink", turn: s.turn, points: [1, 2, 3] })).toBe("That line didn’t come through");
    expect(move(s, d, { t: "ink", turn: s.turn, points: ["1", 2] })).toBe("That line didn’t come through");
    expect(move(s, d, { t: "ink", turn: s.turn + 1, points: [1, 2] })).toBe(false);
    const chunk = Array.from({ length: fakerMaxChunk }, () => 5);
    expect(move(s, d, { t: "ink", turn: s.turn, points: [...chunk, 1, 1] })).toBe("That line didn’t come through");
    for (let i = 0; i < 10; i++) move(s, d, { t: "ink", turn: s.turn, points: chunk });
    expect(s.live!.points.length).toBe(fakerMaxLine);
    expect(move(s, d, { t: "ink", turn: s.turn, points: [1, 1] })).toBe(false);
    expect(cleanInk([0.4, 999.6])).toEqual([0, 1000]);
  });

  it("ends a line when time is up, keeping what was drawn, and skips a line with nothing", () => {
    const s = begin({ lineTime: 10 });
    toDrawing(s);
    const start = s.endsAt;
    move(s, drawer(s), { t: "ink", turn: 0, points: [1, 1, 5, 5] }, start - 100);
    expect(tick(s, start)).toBe(false);
    expect(move(s, drawer(s), { t: "ink", turn: 0, points: [6, 6] }, start + 100)).toBe(true);
    expect(tick(s, start + fakerGraceMs)).toBe(true);
    expect(s.lines).toEqual([{ by: s.order[0], points: [1, 1, 5, 5, 6, 6] }]);
    expect(s.turn).toBe(1);
    expect(tick(s, s.endsAt + fakerGraceMs)).toBe(true);
    expect(s.lines).toHaveLength(1);
    expect(s.turn).toBe(2);
  });

  it("the host can skip the card", () => {
    const s = begin();
    expect(move(s, "a", { t: "next" })).toBe("The host moves on");
    expect(move(s, null, { t: "next" }, 1000, ids, true)).toBe(true);
    expect(s.phase).toBe("draw");
  });

  it("skips someone who left and doesn’t wait for their vote", () => {
    const s = begin({ perPlayer: 1 });
    const gone = s.order.find((id) => id !== s.faker)!;
    const here = ids.filter((id) => id !== gone);
    tick(s, fakerTimes.look * 1000, here);
    const seen: string[] = [];
    while (s.phase === "draw") {
      seen.push(drawer(s));
      move(s, drawer(s), { t: "ink", turn: s.turn, points: [1, 1] }, 10_000, here);
      move(s, drawer(s), { t: "lift", turn: s.turn }, 10_000, here);
    }
    expect(seen).not.toContain(gone);
    expect(view(s, "a").players.find((p) => p.id === gone)!.left).toBe(true);
    for (const id of here) move(s, id, { t: "vote", pick: here.find((x) => x !== id && x !== s.faker)! }, 20_000, here);
    expect(s.phase).not.toBe("vote");
  });

  it("a caught faker who misses the word: everyone else scores, more for voting them", () => {
    const s = begin();
    toDrawing(s);
    drawAll(s);
    const others = ids.filter((id) => id !== s.faker);
    const [wrong, ...right] = others;
    expect(move(s, s.faker, { t: "vote", pick: s.faker })).toBe("Pick someone else");
    voteFor(s, (id) => (id === wrong ? right[0] : id === s.faker ? wrong : s.faker));
    expect(s.phase).toBe("guess");
    expect(view(s, wrong).caught).toBe(s.faker);
    expect(view(s, null).card).toBeNull();
    expect(move(s, wrong, { t: "guess", text: s.word })).toBe("Only the faker guesses");
    expect(move(s, s.faker, { t: "guess", text: "definitely not it" })).toBe(true);
    expect(s.phase).toBe("result");
    expect(s.result!.outcome).toBe("caught");
    expect(s.scores[s.faker]).toBe(0);
    expect(s.scores[wrong]).toBe(fakerPoints.caught);
    for (const id of right) expect(s.scores[id]).toBe(fakerPoints.caught + fakerPoints.rightVote);
    const v = view(s, wrong);
    expect(v.result?.word).toBe(s.word);
    expect(v.result?.faker).toBe(s.faker);
  });

  it("a caught faker who names the word scores", () => {
    const s = begin();
    toDrawing(s);
    drawAll(s);
    voteFor(s, (id) => (id === s.faker ? ids.find((x) => x !== id)! : s.faker));
    expect(move(s, s.faker, { t: "guess", text: `  The ${s.word.toUpperCase()}s ` })).toBe(true);
    expect(s.result!.outcome).toBe("guessed");
    expect(s.scores[s.faker]).toBe(fakerPoints.guess);
    expect(ids.filter((id) => id !== s.faker).every((id) => s.scores[id] === 0)).toBe(true);
  });

  it("the faker gets away on a tie or the wrong pick", () => {
    const s = begin();
    toDrawing(s);
    drawAll(s);
    const others = ids.filter((id) => id !== s.faker);
    voteFor(s, (id) => (id === others[0] ? others[1] : others[0]));
    expect(s.result!.outcome).toBe("escaped");
    expect(s.result!.accused).toBe(others[0]);
    expect(s.scores[s.faker]).toBe(fakerPoints.escape);

    const t = begin({}, 11);
    toDrawing(t);
    drawAll(t);
    const [x, y] = ids.filter((id) => id !== t.faker);
    // Two for the faker, two for x, one for y: a tie at the top.
    const picks: Record<string, string> = {};
    const rest = ids.filter((id) => id !== t.faker && id !== x && id !== y);
    picks[x] = t.faker;
    picks[y] = t.faker;
    picks[rest[0]] = x;
    picks[t.faker] = x;
    picks[rest[1]] = y;
    voteFor(t, (id) => picks[id]);
    expect(t.result!.outcome).toBe("escaped");
    expect(t.result!.accused).toBeNull();
  });

  it("counts what’s in when the vote time runs out, and a guess that never comes is a miss", () => {
    const s = begin();
    toDrawing(s);
    drawAll(s);
    const voteEnds = s.endsAt;
    const others = ids.filter((id) => id !== s.faker);
    move(s, others[0], { t: "vote", pick: s.faker }, 20_000);
    expect(tick(s, voteEnds - 1)).toBe(false);
    expect(tick(s, voteEnds)).toBe(true);
    expect(s.phase).toBe("guess");
    expect(tick(s, voteEnds + fakerTimes.guess * 1000)).toBe(true);
    expect(s.result!.outcome).toBe("caught");
    expect(s.result!.guess).toBeNull();
  });

  it("fuzzy matches the word", () => {
    expect(guessMatches("Hot Dog", "hot dog")).toBe(true);
    expect(guessMatches("hotdog", "hot dog")).toBe(true);
    expect(guessMatches("a giraffe", "giraffe")).toBe(true);
    expect(guessMatches("girafe", "giraffe")).toBe(true);
    expect(guessMatches("Flip flops", "flip-flops")).toBe(true);
    expect(guessMatches("pinata", "piñata")).toBe(true);
    expect(guessMatches("cat", "car")).toBe(false);
    expect(guessMatches("", "car")).toBe(false);
    expect(guessMatches("elephant seal", "elephant")).toBe(false);
  });

  it("a faker who leaves ends the round with no points", () => {
    const s = begin();
    toDrawing(s);
    expect(tick(s, 9000, ids.filter((id) => id !== s.faker))).toBe(true);
    expect(s.phase).toBe("result");
    expect(s.result!.outcome).toBe("fakerLeft");
    expect(Object.values(s.scores).every((n) => n === 0)).toBe(true);
  });

  it("plays every round, a new faker each time, then ends", () => {
    const s = begin({ rounds: 3 });
    const fakers: string[] = [];
    let now = 0;
    for (let r = 1; r <= 3; r++) {
      expect(s.round).toBe(r);
      fakers.push(s.faker);
      now += fakerTimes.look * 1000;
      tick(s, now);
      drawAll(s, now);
      voteFor(s, (id) => (id === s.faker ? ids.find((x) => x !== id)! : s.faker), now);
      move(s, s.faker, { t: "guess", text: "nope" }, now);
      expect(s.phase).toBe("result");
      if (r < 3) {
        expect(move(s, null, { t: "next" }, now, ids, true)).toBe(true);
      } else {
        now += fakerTimes.result * 1000;
        expect(tick(s, now)).toBe(true);
      }
    }
    expect(s.phase).toBe("over");
    expect(new Set(fakers).size).toBe(3);
  });

  it("ends when fewer than three are left", () => {
    const s = begin();
    expect(tick(s, 1000, ["a", "b"])).toBe(true);
    expect(s.phase).toBe("over");
  });
});
