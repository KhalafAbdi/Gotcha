import { describe, expect, it } from "vitest";
import {
  cleanNightfallSettings,
  defaultNightfallSettings,
  nightfallRules as rules,
  nightfallTimes,
  nightfallView,
  raidersFor,
  type NightfallSettings,
  type NightfallState,
  type NightRole,
} from "./nightfall.ts";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
const seats = (n: number) => ids(n).map((id) => ({ id, name: id.toUpperCase() }));
let clock = 0;
const ctx = (present: string[], extra: Partial<{ byHost: boolean }> = {}) => ({ now: clock, present, rand: () => 0.3, byHost: false, ...extra });

function game(n = 6, patch: Partial<NightfallSettings> = {}) {
  clock = 1000;
  const all = ids(n);
  const s = rules.start({ ...defaultNightfallSettings, ...patch }, seats(n), ctx(all));
  return { s, all };
}

const of = (s: NightfallState, role: NightRole) => s.players.filter((p) => p.role === role).map((p) => p.id);
const one = (s: NightfallState, role: NightRole) => of(s, role)[0];

function toNight(s: NightfallState, all: string[]) {
  for (const id of all) rules.move(s, id, { type: "ready" }, ctx(all));
  expect(s.phase).toBe("night");
}

/** Everyone acts: raiders pick target, the lookout looks at look, the healer guards heal. */
function night(s: NightfallState, all: string[], target: string | null, look?: string, heal?: string) {
  for (const p of s.players.filter((x) => x.alive)) {
    const move =
      p.role === "raider" ? (target ? { type: "act", target } : null) : p.role === "lookout" ? { type: "act", target: look } : p.role === "healer" ? { type: "act", target: heal } : { type: "act" };
    if (move) expect(rules.move(s, p.id, move, ctx(all))).toBe(true);
  }
  clock += nightfallTimes.settle;
  rules.tick(s, ctx(all));
  expect(s.phase).toBe("dawn");
}

function toVote(s: NightfallState, all: string[]) {
  expect(rules.move(s, null, { type: "next" }, ctx(all, { byHost: true }))).toBe(true); // dawn → day
  expect(s.phase).toBe("day");
  expect(rules.move(s, null, { type: "next" }, ctx(all, { byHost: true }))).toBe(true); // day → vote
  expect(s.phase).toBe("vote");
}

function vote(s: NightfallState, all: string[], pick: (id: string) => string) {
  for (const p of s.players.filter((x) => x.alive)) expect(rules.move(s, p.id, { type: "vote", target: pick(p.id) }, ctx(all))).toBe(true);
  clock += nightfallTimes.voteSettle;
  rules.tick(s, ctx(all));
  expect(s.phase === "verdict" || s.phase === "over").toBe(true);
}

describe("setup", () => {
  it("deals raiders by player count and the special roles that are on", () => {
    expect([5, 6, 7, 9, 10].map(raidersFor)).toEqual([1, 1, 2, 2, 3]);
    const { s } = game(10);
    expect(of(s, "raider")).toHaveLength(3);
    expect(of(s, "lookout")).toHaveLength(1);
    expect(of(s, "healer")).toHaveLength(1);
    expect(of(s, "villager")).toHaveLength(5);
    const plain = game(5, { lookout: false, healer: false }).s;
    expect(of(plain, "villager")).toHaveLength(4);
  });

  it("cleans settings from a client", () => {
    expect(cleanNightfallSettings({ discussion: 7, lookout: "no", revealRoles: false })).toEqual({ ...defaultNightfallSettings, revealRoles: false });
    expect(rules.minPlayers).toBe(5);
    expect(rules.maxPlayers).toBe(10);
  });
});

describe("what each viewer sees", () => {
  it("keeps roles secret, but raiders know each other", () => {
    const { s } = game(8);
    const [r1, r2] = of(s, "raider");
    const villager = one(s, "villager");
    const v = nightfallView(s, villager);
    expect(v.players.filter((p) => p.role).map((p) => p.id)).toEqual([villager]);
    expect(v.team).toEqual([]);
    const rv = nightfallView(s, r1);
    expect(rv.team.sort()).toEqual([r1, r2].sort());
    expect(rv.players.filter((p) => p.role).map((p) => p.id).sort()).toEqual([r1, r2].sort());
    const host = nightfallView(s, null);
    expect(host.players.every((p) => p.role === undefined)).toBe(true);
    expect(host.you).toBeNull();
  });

  it("shows raiders each other’s picks at night, and nobody else", () => {
    const { s, all } = game(8);
    toNight(s, all);
    const [r1, r2] = of(s, "raider");
    const target = one(s, "villager");
    rules.move(s, r1, { type: "act", target }, ctx(all));
    expect(nightfallView(s, r2).night!.picks).toEqual({ [r1]: target });
    expect(nightfallView(s, one(s, "lookout")).night!.picks).toEqual({});
    expect(nightfallView(s, null).night!.picks).toEqual({});
  });
});

describe("a night", () => {
  it("rejects bad picks", () => {
    const { s, all } = game(6);
    toNight(s, all);
    const raider = one(s, "raider");
    expect(rules.move(s, raider, { type: "act", target: raider }, ctx(all))).toBeTypeOf("string");
    expect(rules.move(s, raider, { type: "act", target: "nobody" }, ctx(all))).toBeTypeOf("string");
    expect(rules.move(s, raider, { type: "vote", target: one(s, "villager") }, ctx(all))).toBeTypeOf("string");
    expect(rules.move(s, "stranger", { type: "act" }, ctx(all))).toBeTypeOf("string");
    expect(rules.move(s, raider, { type: "next" }, ctx(all))).toBeTypeOf("string");
  });

  it("takes the raiders’ pick, and the lookout learns a side", () => {
    const { s, all } = game(6);
    toNight(s, all);
    const victim = one(s, "villager");
    const raider = one(s, "raider");
    night(s, all, victim, raider, one(s, "healer"));
    expect(s.dawn).toEqual({ taken: victim, saved: false });
    expect(s.players.find((p) => p.id === victim)!.alive).toBe(false);
    expect(nightfallView(s, one(s, "lookout")).checks).toEqual([{ round: 1, target: raider, side: "raiders" }]);
    expect(nightfallView(s, one(s, "healer")).checks).toEqual([]);
    // Taken and roles shown: everyone sees the role; the taken player sees everything.
    expect(nightfallView(s, null).players.find((p) => p.id === victim)!.role).toBe("villager");
    const ghost = nightfallView(s, victim);
    expect(ghost.spectator).toBe(true);
    expect(ghost.players.every((p) => p.role)).toBe(true);
  });

  it("lets the healer save, but not the same person two nights running", () => {
    const { s, all } = game(6);
    toNight(s, all);
    const victim = one(s, "villager");
    night(s, all, victim, one(s, "raider"), victim);
    expect(s.dawn).toEqual({ taken: null, saved: true });
    toVote(s, all);
    vote(s, all, () => "skip");
    expect(s.verdict!.banished).toBeNull();
    rules.move(s, null, { type: "next" }, ctx(all, { byHost: true }));
    expect(s.phase).toBe("night");
    expect(nightfallView(s, one(s, "healer")).night!.blocked).toBe(victim);
    expect(rules.move(s, one(s, "healer"), { type: "act", target: victim }, ctx(all))).toMatch(/two nights/);
  });

  it("hides roles of the dead when that setting is off", () => {
    const { s, all } = game(6, { revealRoles: false });
    toNight(s, all);
    const victim = one(s, "villager");
    night(s, all, victim, one(s, "raider"), one(s, "healer"));
    expect(nightfallView(s, null).players.find((p) => p.id === victim)!.role).toBeUndefined();
    expect(nightfallView(s, victim).players.find((p) => p.id === victim)!.role).toBe("villager");
  });

  it("ends on the timer with whoever acted, and skips people who left", () => {
    const { s, all } = game(6);
    toNight(s, all);
    const here = all.filter((id) => id !== one(s, "lookout"));
    const victim = one(s, "villager");
    for (const p of s.players) {
      if (p.id === one(s, "lookout")) continue;
      rules.move(s, p.id, p.role === "raider" ? { type: "act", target: victim } : p.role === "healer" ? { type: "act", target: p.id } : { type: "act" }, ctx(here));
    }
    clock += nightfallTimes.settle;
    rules.tick(s, ctx(here));
    expect(s.phase).toBe("dawn");
    expect(s.dawn!.taken).toBe(victim);

    const b = game(6);
    toNight(b.s, b.all);
    clock += nightfallTimes.night;
    expect(rules.tick(b.s, ctx(b.all))).toBe(true);
    expect(b.s.dawn).toEqual({ taken: null, saved: false });
  });
});

describe("the vote and the end", () => {
  it("banishes the most votes, never on a tie", () => {
    const { s, all } = game(6);
    toNight(s, all);
    night(s, all, one(s, "villager"), one(s, "raider"), one(s, "healer"));
    toVote(s, all);
    const alive = s.players.filter((p) => p.alive).map((p) => p.id);
    expect(rules.move(s, alive[0], { type: "vote", target: alive[0] }, ctx(all))).toBeTypeOf("string");
    // Split two and two and one skip: a tie, nobody goes.
    const [a, b] = alive;
    vote(s, all, (id) => (id === a ? b : id === b ? a : alive.indexOf(id) % 2 ? a : alive.indexOf(id) === 4 ? "skip" : b));
    expect(s.verdict!.banished).toBeNull();
  });

  it("the village wins when the raider is banished", () => {
    const { s, all } = game(6);
    toNight(s, all);
    night(s, all, one(s, "villager"), one(s, "raider"), one(s, "healer"));
    toVote(s, all);
    const raider = one(s, "raider");
    vote(s, all, (id) => (id === raider ? "skip" : raider));
    expect(s.verdict!.banished).toBe(raider);
    rules.move(s, null, { type: "next" }, ctx(all, { byHost: true }));
    expect(s.phase).toBe("over");
    expect(s.winner).toBe("village");
    expect(nightfallView(s, one(s, "villager")).players.every((p) => p.role)).toBe(true);
  });

  it("the raiders win when they equal the rest", () => {
    const { s, all } = game(5, { healer: false, lookout: false });
    const raider = one(s, "raider");
    const villagers = of(s, "villager");
    toNight(s, all);
    night(s, all, villagers[0], undefined, undefined);
    toVote(s, all);
    vote(s, all, (id) => (id === villagers[1] ? villagers[3] : villagers[1]));
    rules.move(s, null, { type: "next" }, ctx(all, { byHost: true }));
    expect(s.phase).toBe("night");
    night(s, all, villagers[2], undefined, undefined);
    rules.move(s, null, { type: "next" }, ctx(all, { byHost: true }));
    expect(s.phase).toBe("over");
    expect(s.winner).toBe("raiders");
    expect(s.players.find((p) => p.id === raider)!.alive).toBe(true);
  });

  it("moves through the phases on its own timers", () => {
    const { s, all } = game(6, { discussion: 60 });
    clock += nightfallTimes.roles;
    rules.tick(s, ctx(all));
    expect(s.phase).toBe("night");
    clock += nightfallTimes.night;
    rules.tick(s, ctx(all));
    expect(s.phase).toBe("dawn");
    clock += nightfallTimes.dawn;
    rules.tick(s, ctx(all));
    expect(s.phase).toBe("day");
    expect(s.endsAt).toBe(clock + 60_000);
    clock += 60_000;
    rules.tick(s, ctx(all));
    expect(s.phase).toBe("vote");
    clock += nightfallTimes.vote;
    rules.tick(s, ctx(all));
    expect(s.phase).toBe("verdict");
    expect(s.verdict!.banished).toBeNull();
  });

  it("starts the vote early when everyone alive is ready", () => {
    const { s, all } = game(6);
    toNight(s, all);
    night(s, all, one(s, "villager"), one(s, "raider"), one(s, "healer"));
    rules.move(s, null, { type: "next" }, ctx(all, { byHost: true }));
    const dead = s.players.find((p) => !p.alive)!.id;
    expect(rules.move(s, dead, { type: "ready" }, ctx(all))).toMatch(/out/);
    for (const p of s.players.filter((x) => x.alive)) rules.move(s, p.id, { type: "ready" }, ctx(all));
    expect(s.phase).toBe("vote");
  });
});
