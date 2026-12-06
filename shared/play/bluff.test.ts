import { describe, expect, it } from "vitest";
import { bluffQuestions } from "./bluff-questions.ts";
import {
  bluffRules,
  bluffView,
  cleanBluffSettings,
  defaultBluffSettings,
  findPoints,
  foolPoints,
  pickSeconds,
  pointsSeconds,
  revealFirstMs,
  revealStepMs,
  tooClose,
  truthHoldMs,
  type BluffSettings,
  type BluffState,
} from "./bluff.ts";

const seats = [
  { id: "ali", name: "Ali" },
  { id: "zoe", name: "Zoe" },
  { id: "sam", name: "Sam" },
];
const ids = seats.map((s) => s.id);
const rand = () => 0.42;
const ctx = (now = 0, present = ids) => ({ now, present, rand });
const mctx = (now = 0, present = ids, byHost = false) => ({ ...ctx(now, present), byHost });
const start = (patch: Partial<BluffSettings> = {}) => bluffRules.start({ ...defaultBluffSettings, ...patch }, seats, ctx());
const truthOf = (s: BluffState) => s.questions[s.index].answer;
const write = (s: BluffState, id: string, text: string, now = 0, present = ids) => bluffRules.move(s, id, { type: "write", text }, mctx(now, present));
const answerBy = (s: BluffState, by: string | null) => s.answers.find((a) => a.by === by)!.id;
const pick = (s: BluffState, id: string, answer: string, now = 0, present = ids) => bluffRules.move(s, id, { type: "pick", answer }, mctx(now, present));

/** Runs the reveal to the points table. */
function finishReveal(s: BluffState, from: number): number {
  let now = from;
  for (let i = 0; i < 40 && s.phase === "reveal"; i++) {
    now += Math.max(revealFirstMs, revealStepMs, truthHoldMs);
    bluffRules.tick(s, ctx(now));
  }
  return now;
}

describe("question bank", () => {
  it("has enough questions, none repeated", () => {
    expect(bluffQuestions.length).toBeGreaterThanOrEqual(120);
    expect(new Set(bluffQuestions.map((q) => q.text)).size).toBe(bluffQuestions.length);
    for (const q of bluffQuestions) {
      expect(q.answer.length).toBeGreaterThan(0);
      expect(q.answer.length).toBeLessThanOrEqual(80);
      if (q.kind === "blank") expect(q.text.split("___").length).toBe(2);
    }
  });
});

describe("too close", () => {
  it("catches the truth, small changes and its number", () => {
    expect(tooClose("rabbits", "Rabbits")).toBe(true);
    expect(tooClose("A rabbit", "Rabbits")).toBe(true);
    expect(tooClose("38 mins", "38 minutes")).toBe(true);
    expect(tooClose("1200", "1,200")).toBe(true);
    expect(tooClose("the letter Q", "Q")).toBe(true);
    expect(tooClose("The smell of the earth after it rains", "The smell of earth after rain")).toBe(true);
    expect(tooClose("Chocolatey", "Chocolate")).toBe(true);
  });
  it("lets real bluffs through", () => {
    expect(tooClose("Hamsters", "Rabbits")).toBe(false);
    expect(tooClose("40 minutes", "38 minutes")).toBe(false);
    expect(tooClose("Hold their breath", "Hold hands")).toBe(false);
    expect(tooClose("A ghost that steals snacks at night", "A shrewd, unprincipled person, especially a politician")).toBe(false);
    expect(tooClose("The sound of rain on a roof", "The smell of earth after rain")).toBe(false);
  });
});

describe("settings", () => {
  it("cleans what a client sends", () => {
    expect(cleanBluffSettings({ questions: 8, writeTime: 90 })).toEqual({ questions: 8, writeTime: 90 });
    expect(cleanBluffSettings({ questions: 999, writeTime: "x", theme: "dark" })).toEqual(defaultBluffSettings);
    expect(cleanBluffSettings(null)).toEqual(defaultBluffSettings);
  });
});

describe("a question", () => {
  it("starts with writing, a timer and different questions", () => {
    const s = start({ questions: 5, writeTime: 30 });
    expect(s.phase).toBe("write");
    expect(s.endsAt).toBe(30_000);
    expect(new Set(s.questions.map((q) => q.text)).size).toBe(5);
    expect(s.scores).toEqual({ ali: 0, zoe: 0, sam: 0 });
  });

  it("refuses bad writes", () => {
    const s = start();
    expect(write(s, "ali", truthOf(s))).toMatch(/Too close/);
    expect(write(s, "ali", "   ")).toMatch(/Write an answer/);
    expect(write(s, "ali", "x".repeat(81))).toMatch(/under 80/);
    expect(bluffRules.move(s, null, { type: "write", text: "hi" }, mctx())).toMatch(/watching/);
    expect(bluffRules.move(s, "ali", { type: "dance" }, mctx())).toMatch(/Unknown/);
    expect(bluffRules.move(s, "ali", "nonsense", mctx())).toMatch(/Unknown/);
    expect(write(s, "ali", "A small blue zebra")).toBe(true);
    expect(write(s, "zoe", "a small  BLUE zebra!")).toMatch(/already wrote/);
    expect(write(s, "ali", "A tiny blue zebra")).toBe(true);
    expect(s.fakes.ali).toBe("A tiny blue zebra");
    expect(pick(s, "ali", "a0")).toMatch(/over/);
  });

  it("goes to picking once everyone here has written, and scores the picks", () => {
    const s = start();
    write(s, "ali", "A small blue zebra");
    write(s, "zoe", "A sandwich with no bread");
    expect(s.phase).toBe("write");
    write(s, "sam", "Wet socks on a Monday");
    expect(s.phase).toBe("pick");
    expect(s.endsAt).toBe(pickSeconds * 1000);
    expect(s.answers).toHaveLength(4);

    const truth = answerBy(s, null);
    expect(pick(s, "ali", answerBy(s, "ali"))).toMatch(/yours/);
    expect(pick(s, "ali", "nope")).toMatch(/No such/);
    expect(pick(s, "ali", truth)).toBe(true);
    expect(pick(s, "ali", answerBy(s, "zoe"))).toMatch(/already/);
    expect(pick(s, "zoe", answerBy(s, "ali"))).toBe(true);
    expect(pick(s, "sam", answerBy(s, "ali"))).toBe(true);
    expect(s.phase).toBe("reveal");
    expect(s.results.ali).toEqual({ found: true, fooled: ["zoe", "sam"], points: findPoints + 2 * foolPoints });
    expect(s.results.zoe).toEqual({ found: false, fooled: [], points: 0 });
    expect(s.scores).toEqual({ ali: 4, zoe: 0, sam: 0 });
    // Flops together first, then Ali’s fake, then the truth.
    expect(s.steps).toEqual([[answerBy(s, "zoe"), answerBy(s, "sam")].sort((a, b) => s.answers.findIndex((x) => x.id === a) - s.answers.findIndex((x) => x.id === b)), [answerBy(s, "ali")], [truth]]);
  });

  it("uncovers the answers step by step, then the points, then the next question", () => {
    const s = start({ questions: 2 });
    write(s, "ali", "A small blue zebra");
    write(s, "zoe", "A sandwich with no bread");
    write(s, "sam", "Wet socks on a Monday");
    pick(s, "ali", answerBy(s, "zoe"));
    pick(s, "zoe", answerBy(s, null));
    pick(s, "sam", answerBy(s, null));
    expect(s.phase).toBe("reveal");
    expect(bluffView(s, "ali").truth).toBeNull();
    expect(bluffView(s, "ali").answers!.every((a) => a.by === undefined)).toBe(true);
    expect(bluffView(s, "ali").scores).toEqual({ ali: 0, zoe: 0, sam: 0 });

    expect(bluffRules.tick(s, ctx(revealFirstMs - 1))).toBe(false);
    expect(bluffRules.tick(s, ctx(revealFirstMs))).toBe(true);
    const first = bluffView(s, "ali");
    expect(first.answers!.filter((a) => a.by !== undefined).every((a) => a.fresh && a.truth === false)).toBe(true);
    expect(first.truth).toBeNull();

    const now = finishReveal(s, revealFirstMs);
    expect(s.phase).toBe("points");
    const v = bluffView(s, "sam");
    expect(v.truth).toBe(truthOf(s));
    expect(v.results!.zoe.points).toBe(findPoints + foolPoints);
    expect(v.endsAt).toBe(now + pointsSeconds * 1000);

    bluffRules.tick(s, ctx(now + pointsSeconds * 1000));
    expect(s.phase).toBe("write");
    expect(s.index).toBe(1);
    expect(s.fakes).toEqual({});
  });

  it("lets only the host skip ahead", () => {
    const s = start({ questions: 1 });
    write(s, "ali", "A small blue zebra");
    write(s, "zoe", "A sandwich with no bread");
    write(s, "sam", "Wet socks on a Monday");
    for (const id of ids) pick(s, id, answerBy(s, null));
    expect(bluffRules.move(s, "ali", { type: "next" }, mctx())).toMatch(/host/);
    expect(bluffRules.move(s, null, { type: "next" }, mctx(0, ids, true))).toBe(true);
    expect(s.phase).toBe("points");
    expect(bluffRules.move(s, "ali", { type: "next" }, mctx(0, ids, true))).toBe(true);
    expect(s.phase).toBe("over");
    expect(s.scores).toEqual({ ali: 2, zoe: 2, sam: 2 });
    expect(bluffRules.tick(s, ctx(10 ** 9))).toBe(false);
  });
});

describe("timers and leaving", () => {
  it("moves on when time runs out, with whatever was written", () => {
    const s = start({ writeTime: 30 });
    write(s, "ali", "A small blue zebra");
    expect(bluffRules.tick(s, ctx(29_999))).toBe(false);
    expect(bluffRules.tick(s, ctx(30_000))).toBe(true);
    expect(s.phase).toBe("pick");
    expect(s.answers).toHaveLength(2);
    bluffRules.tick(s, ctx(30_000 + pickSeconds * 1000));
    expect(s.phase).toBe("reveal");
    expect(s.scores).toEqual({ ali: 0, zoe: 0, sam: 0 });
  });

  it("skips picking when nobody wrote a fake", () => {
    const s = start({ writeTime: 30 });
    bluffRules.tick(s, ctx(30_000));
    expect(s.phase).toBe("reveal");
    expect(s.steps).toHaveLength(1);
  });

  it("doesn’t wait for someone who left", () => {
    const s = start();
    const two = ["ali", "zoe"];
    write(s, "ali", "A small blue zebra", 0, two);
    write(s, "zoe", "A sandwich with no bread", 0, two);
    expect(s.phase).toBe("pick");
    pick(s, "ali", answerBy(s, null), 0, two);
    expect(s.phase).toBe("pick");
    bluffRules.tick(s, ctx(1, two));
    expect(s.phase).toBe("pick");
    pick(s, "zoe", answerBy(s, "ali"), 0, two);
    expect(s.phase).toBe("reveal");
  });

  it("ends when fewer than two are left", () => {
    const s = start();
    expect(bluffRules.tick(s, ctx(1, ["ali"]))).toBe(true);
    expect(s.phase).toBe("over");
  });
});

describe("what each viewer sees", () => {
  it("keeps the truth and other fakes secret while writing", () => {
    const s = start();
    write(s, "ali", "A small blue zebra");
    const json = JSON.stringify([bluffView(s, "zoe"), bluffView(s, null), bluffView(s, "ali")]);
    expect(json).not.toContain(truthOf(s));
    expect(bluffView(s, "zoe").mine).toBeNull();
    expect(bluffView(s, "zoe").done).toEqual(["ali"]);
    expect(JSON.stringify(bluffView(s, "zoe"))).not.toContain("zebra");
    expect(bluffView(s, "ali").mine).toBe("A small blue zebra");
  });

  it("leaves your own fake out of your choices and hides who wrote what", () => {
    const s = start();
    write(s, "ali", "A small blue zebra");
    write(s, "zoe", "A sandwich with no bread");
    write(s, "sam", "Wet socks on a Monday");
    const ali = bluffView(s, "ali");
    expect(ali.answers).toHaveLength(3);
    expect(ali.answers!.some((a) => a.text === "A small blue zebra")).toBe(false);
    expect(bluffView(s, null).answers).toHaveLength(4);
    const json = JSON.stringify(ali);
    expect(json).not.toContain("zoe\",\"text");
    expect(ali.answers!.every((a) => a.by === undefined && a.truth === undefined)).toBe(true);
    pick(s, "ali", answerBy(s, null));
    expect(bluffView(s, "ali").myPick).toBe(answerBy(s, null));
    expect(bluffView(s, "zoe").myPick).toBeNull();
    expect(bluffView(s, "zoe").done).toEqual(["ali"]);
  });

  it("gives a late joiner a public view", () => {
    const s = start();
    const v = bluffView(s, "noor");
    expect(v.mine).toBeNull();
    expect(bluffRules.move(s, "noor", { type: "write", text: "Hi there" }, mctx())).toMatch(/watching/);
  });
});
