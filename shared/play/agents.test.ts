import { describe, expect, it } from "vitest";
import { agentsRules as rules, clueProblem, type AgentsState, type AgentsTeam } from "./agents.ts";
import { agentsWords } from "./agents-words.ts";

const seats = ["p1", "p2", "p3", "p4", "p5", "p6"].map((id) => ({ id, name: id.toUpperCase() }));
const ids = seats.map((s) => s.id);

function seeded(seed = 7) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const ctx = (present = ids, now = 1000) => ({ now, present, rand: seeded(), byHost: false });
const host = (present = ids, now = 1000) => ({ ...ctx(present, now), byHost: true });

function started(settings = {}, players = seats) {
  const state = rules.start({ ...rules.defaultSettings, ...settings }, players, ctx(players.map((p) => p.id)));
  expect(rules.move(state, null, { t: "start" }, host(players.map((p) => p.id)))).toBe(true);
  return state;
}

const spy = (s: AgentsState, t: AgentsTeam = s.turn) => s.spymasters[t]!;
const guesser = (s: AgentsState, t: AgentsTeam = s.turn) => s.teams[t].find((id) => id !== s.spymasters[t])!;
const cardOf = (s: AgentsState, kind: string) => s.key.findIndex((k, i) => k === kind && !s.revealed[i]);
const clue = (s: AgentsState, number = 2) => rules.move(s, spy(s), { t: "clue", word: "zzzclue", number }, ctx());
const open = (s: AgentsState, who: string, index: number) => {
  expect(rules.move(s, who, { t: "pick", index }, ctx())).toBe(true);
  return rules.move(s, who, { t: "pick", index }, ctx());
};

describe("agents", () => {
  it("has 400+ words", () => {
    expect(agentsWords.length).toBeGreaterThanOrEqual(400);
  });

  it("starts on the team screen with random teams and spymasters", () => {
    const s = rules.start(rules.defaultSettings, seats, ctx());
    expect(s.phase).toBe("teams");
    expect(s.teams.a.length + s.teams.b.length).toBe(6);
    expect(s.teams.a.length).toBe(3);
    expect(s.teams.a).toContain(s.spymasters.a);
    expect(s.teams.b).toContain(s.spymasters.b);
  });

  it("deals 9 / 8 / 7 / 1 with the starting team on 9", () => {
    const s = started();
    expect(s.words).toHaveLength(25);
    expect(new Set(s.words).size).toBe(25);
    const count = (k: string) => s.key.filter((x) => x === k).length;
    expect(count(s.startTeam)).toBe(9);
    expect(count(s.startTeam === "a" ? "b" : "a")).toBe(8);
    expect(count("none")).toBe(7);
    expect(count("trap")).toBe(1);
    expect(s.phase).toBe("clue");
    expect(s.turn).toBe(s.startTeam);
  });

  it("lets players move themselves, the host anyone, and only the host start", () => {
    const s = rules.start(rules.defaultSettings, seats, ctx());
    const a0 = s.teams.a[0];
    const b0 = s.teams.b[0];
    expect(rules.move(s, a0, { t: "team", player: b0, team: "a" }, ctx())).toMatch(/host/);
    expect(rules.move(s, a0, { t: "team", player: a0, team: "b" }, ctx())).toBe(true);
    expect(s.teams.b).toContain(a0);
    expect(rules.move(s, null, { t: "team", player: a0, team: "a" }, host())).toBe(true);
    expect(typeof rules.move(s, b0, { t: "spymaster", player: b0 }, ctx())).toBe("boolean");
    expect(rules.move(s, a0, { t: "spymaster", player: b0 }, ctx())).toMatch(/host/);
    expect(rules.move(s, a0, { t: "start" }, ctx())).toMatch(/host/);
    expect(rules.move(s, a0, { t: "shuffle" }, ctx())).toMatch(/host/);
  });

  it("won’t start with a team under two", () => {
    const s = rules.start(rules.defaultSettings, seats.slice(0, 4), ctx(ids.slice(0, 4)));
    const mover = s.teams.a[0];
    rules.move(s, mover, { t: "team", player: mover, team: "b" }, ctx(ids.slice(0, 4)));
    expect(rules.move(s, null, { t: "start" }, host(ids.slice(0, 4)))).toMatch(/at least 2/);
  });

  it("checks clues", () => {
    const s = started();
    const word = s.words[0];
    expect(rules.move(s, guesser(s), { t: "clue", word: "fine", number: 1 }, ctx())).toMatch(/spymaster/);
    expect(rules.move(s, spy(s), { t: "clue", word: "two words", number: 1 }, ctx())).toBe("One word only");
    expect(rules.move(s, spy(s), { t: "clue", word: word.toUpperCase(), number: 1 }, ctx())).toBe("That word is on the grid");
    expect(rules.move(s, spy(s), { t: "clue", word: "zzzclue", number: 0 }, ctx())).toMatch(/number/);
    expect(clueProblem("sunflower", ["flower"], [false])).toMatch(/Too close/);
    expect(clueProblem("sunflower", ["flower"], [true])).toBeNull();
    expect(clue(s, 2)).toBe(true);
    expect(s.phase).toBe("guess");
    expect(s.guessesLeft).toBe(3);
  });

  it("needs two taps to open a word, and the spymaster and other team can’t guess", () => {
    const s = started();
    clue(s, 1);
    const mine = cardOf(s, s.turn);
    expect(rules.move(s, spy(s), { t: "pick", index: mine }, ctx())).toMatch(/spymaster/);
    expect(rules.move(s, guesser(s, s.turn === "a" ? "b" : "a"), { t: "pick", index: mine }, ctx())).toMatch(/other team/);
    const g = guesser(s);
    expect(rules.move(s, g, { t: "open", index: mine }, ctx())).toBe("Pick it first");
    expect(rules.move(s, g, { t: "pick", index: mine }, ctx())).toBe(true);
    expect(s.revealed[mine]).toBe(false);
    expect(s.proposals[g]).toBe(mine);
    expect(rules.move(s, g, { t: "open", index: mine }, ctx())).toBe(true);
    expect(s.revealed[mine]).toBe(true);
  });

  it("keeps going on a right word up to number + 1, ends on a wrong one", () => {
    const s = started();
    const team = s.turn;
    clue(s, 1);
    const g = guesser(s);
    open(s, g, cardOf(s, team));
    expect(s.phase).toBe("guess");
    expect(s.guessesLeft).toBe(1);
    open(s, g, cardOf(s, team));
    expect(s.phase).toBe("clue");
    expect(s.turn).not.toBe(team);
    clue(s, 3);
    open(s, guesser(s), cardOf(s, "none"));
    expect(s.turn).toBe(team);
  });

  it("lets the team end its turn after one guess", () => {
    const s = started();
    const team = s.turn;
    clue(s, 2);
    expect(rules.move(s, guesser(s), { t: "pass" }, ctx())).toMatch(/at least one/);
    open(s, guesser(s), cardOf(s, team));
    expect(rules.move(s, guesser(s), { t: "pass" }, ctx())).toBe(true);
    expect(s.turn).not.toBe(team);
  });

  it("loses the round on the trap", () => {
    const s = started();
    const team = s.turn;
    clue(s, 1);
    open(s, guesser(s), cardOf(s, "trap"));
    expect(s.phase).toBe("roundOver");
    expect(s.winner).not.toBe(team);
    expect(s.scores[s.winner!]).toBe(1);
    for (const id of s.teams[s.winner!]) expect(s.gained[id]).toBe(1);
    for (const id of s.teams[team]) expect(s.gained[id]).toBe(0);
  });

  it("wins when the team finds every word, then the game ends", () => {
    const s = started();
    const team = s.turn;
    while (s.phase !== "roundOver") {
      if (s.turn === team) {
        clue(s, 9);
        open(s, guesser(s), cardOf(s, team));
        if (s.phase === "guess") rules.move(s, guesser(s), { t: "pass" }, ctx());
      } else {
        clue(s, 1);
        open(s, guesser(s), cardOf(s, "none") >= 0 ? cardOf(s, "none") : cardOf(s, team === "a" ? "b" : "a"));
      }
    }
    expect(s.winner).toBe(team);
    expect(s.why).toMatch(/found every agent/);
    expect(rules.move(s, guesser(s), { t: "next" }, ctx())).toMatch(/host/);
    expect(rules.move(s, null, { t: "next" }, host())).toBe(true);
    expect(s.phase).toBe("over");
  });

  it("plays more rounds with the other team starting and new spymasters", () => {
    const s = started({ rounds: 2 });
    const first = s.startTeam;
    const spies = { ...s.spymasters };
    clue(s, 1);
    open(s, guesser(s), cardOf(s, "trap"));
    rules.move(s, null, { t: "next" }, host());
    expect(s.phase).toBe("teams");
    expect(s.round).toBe(2);
    expect(s.spymasters.a).not.toBe(spies.a);
    expect(s.spymasters.b).not.toBe(spies.b);
    expect(rules.move(s, null, { t: "start" }, host())).toBe(true);
    expect(s.startTeam).not.toBe(first);
    expect(s.key.filter((k) => k === s.startTeam)).toHaveLength(9);
  });

  it("passes the turn when the clue timer runs out", () => {
    const s = started({ clueTime: 60, guessTime: 60 });
    const team = s.turn;
    expect(s.endsAt).toBe(1000 + 60_000);
    expect(rules.tick(s, ctx(ids, 30_000))).toBe(false);
    expect(rules.tick(s, ctx(ids, 61_000))).toBe(true);
    expect(s.turn).not.toBe(team);
    expect(s.log.at(-1)?.timedOut).toBe(true);
    rules.move(s, spy(s), { t: "clue", word: "zzzclue", number: 1 }, ctx(ids, 62_000));
    expect(s.endsAt).toBe(62_000 + 60_000);
    rules.tick(s, ctx(ids, 130_000));
    expect(s.turn).toBe(team);
    expect(s.phase).toBe("clue");
  });

  it("gives the spymaster job to a teammate when the spymaster leaves", () => {
    const s = started();
    const gone = spy(s);
    expect(rules.tick(s, ctx(ids.filter((id) => id !== gone)))).toBe(true);
    expect(s.spymasters[s.turn]).not.toBe(gone);
    expect(s.teams[s.turn]).toContain(s.spymasters[s.turn]);
    expect(s.phase).toBe("clue");
  });

  it("ends the round when a team is down to one", () => {
    const s = rules.start(rules.defaultSettings, seats.slice(0, 4), ctx(ids.slice(0, 4)));
    rules.move(s, null, { t: "start" }, host(ids.slice(0, 4)));
    const gone = s.teams.a[0];
    rules.tick(s, ctx(ids.slice(0, 4).filter((id) => id !== gone)));
    expect(s.phase).toBe("roundOver");
    expect(s.winner).toBeNull();
    rules.move(s, null, { t: "next" }, host(ids.slice(0, 4)));
    expect(s.phase).toBe("over");
  });

  it("shows the key only to spymasters, and to everyone once the round is over", () => {
    const s = started();
    const spyView = rules.view(s, spy(s, "a"), { now: 0 });
    const guessView = rules.view(s, guesser(s, "a"), { now: 0 });
    const screenView = rules.view(s, null, { now: 0 });
    expect(spyView.you.spymaster).toBe(true);
    expect(spyView.cards.every((c) => c.kind !== null)).toBe(true);
    expect(guessView.cards.every((c) => c.kind === null)).toBe(true);
    expect(screenView.cards.every((c) => c.kind === null)).toBe(true);
    expect(JSON.stringify(guessView)).not.toMatch(/"trap"/);
    clue(s, 1);
    const g = guesser(s);
    const idx = cardOf(s, "none");
    open(s, g, idx);
    expect(rules.view(s, null, { now: 0 }).cards[idx].kind).toBe("none");
    clue(s, 1);
    open(s, guesser(s), cardOf(s, "trap"));
    expect(rules.view(s, null, { now: 0 }).cards.every((c) => c.kind !== null)).toBe(true);
  });

  it("cleans settings and rejects junk moves", () => {
    expect(rules.cleanSettings({ colour: "red", rounds: 99, clueTime: 90 })).toEqual({ rounds: 1, clueTime: 90, guessTime: 0 });
    expect(rules.settingsProblem(rules.defaultSettings, 3)).toMatch(/4/);
    const s = started();
    expect(rules.move(s, "p1", null, ctx())).toBe("Unknown move");
    expect(rules.move(s, "p1", { t: "dance" }, ctx())).toBe("Unknown move");
    clue(s, 1);
    expect(rules.move(s, guesser(s), { t: "pick", index: 99 }, ctx())).toBe("Unknown word");
  });
});
