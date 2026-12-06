import { describe, expect, it } from "vitest";
import { molePlaces } from "./mole-places.ts";
import { moleRules, moleTimes, type MoleState } from "./mole.ts";

const seats = ["a", "b", "c", "d"].map((id) => ({ id, name: id.toUpperCase() }));
const ids = seats.map((s) => s.id);
let seed = 1;
const rand = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const ctx = (now = 0, present = ids) => ({ now, present, rand });
const mctx = (now = 0, present = ids, byHost = false) => ({ ...ctx(now, present), byHost });

function game(rounds = 2, roundTime = 300): MoleState {
  return moleRules.start(moleRules.cleanSettings({ rounds, roundTime }), seats, ctx());
}
const others = (s: MoleState) => ids.filter((id) => id !== s.moleId);

describe("mole places", () => {
  it("has 30+ places, each with 6+ roles", () => {
    expect(molePlaces.length).toBeGreaterThanOrEqual(30);
    for (const p of molePlaces) {
      expect(p.name).toBeTruthy();
      expect(p.roles.length).toBeGreaterThanOrEqual(6);
      for (const r of p.roles) expect(r).toBeTruthy();
    }
    expect(new Set(molePlaces.map((p) => p.name)).size).toBe(molePlaces.length);
  });
});

describe("mole rules", () => {
  it("cleans settings", () => {
    expect(moleRules.cleanSettings({ rounds: 99, roundTime: "x", colour: "red" })).toEqual(moleRules.defaultSettings);
    expect(moleRules.cleanSettings({ rounds: 3, roundTime: 360 })).toEqual({ rounds: 3, roundTime: 360 });
    expect(moleRules.settingsProblem(moleRules.defaultSettings, 2)).toBeTruthy();
    expect(moleRules.settingsProblem(moleRules.defaultSettings, 3)).toBeNull();
  });

  it("shows the place to everyone but the mole, and nothing secret to a host screen", () => {
    const s = game();
    const place = molePlaces[s.place].name;
    const mole = moleRules.view(s, s.moleId, { now: 0 });
    expect(mole.card).toEqual({ mole: true });
    expect(JSON.stringify(mole)).not.toContain(`"role"`);
    for (const id of others(s)) {
      const v = moleRules.view(s, id, { now: 0 });
      expect(v.card).toMatchObject({ mole: false, place });
    }
    const screen = moleRules.view(s, null, { now: 0 });
    expect(screen.card).toBeNull();
    expect(screen.result).toBeNull();
    // The place list is the same for all, so it gives nothing away; no view carries the mole’s id before the end.
    for (const id of [null, ...ids]) expect(JSON.stringify(moleRules.view(s, id, { now: 0 }))).not.toContain(`"moleId"`);
  });

  it("passes the turn to whoever the asker asked, but not straight back", () => {
    const s = game();
    const asker = s.askerId;
    const target = ids.find((id) => id !== asker)!;
    const notAsker = ids.find((id) => id !== asker && id !== target)!;
    expect(moleRules.move(s, notAsker, { type: "asked", targetId: asker }, mctx())).toBeTypeOf("string");
    expect(moleRules.move(s, asker, { type: "asked", targetId: asker }, mctx())).toBeTypeOf("string");
    expect(moleRules.move(s, asker, { type: "asked", targetId: target }, mctx())).toBe(true);
    expect(s.askerId).toBe(target);
    expect(moleRules.move(s, target, { type: "asked", targetId: asker }, mctx())).toBeTypeOf("string");
    expect(moleRules.move(s, target, { type: "asked", targetId: notAsker }, mctx())).toBe(true);
    expect(s.questions).toBe(2);
  });

  it("rejects junk moves", () => {
    const s = game();
    expect(moleRules.move(s, "a", null, mctx())).toBeTypeOf("string");
    expect(moleRules.move(s, "a", { type: "nope" }, mctx())).toBeTypeOf("string");
    expect(moleRules.move(s, "zz", { type: "accuse", suspectId: "a" }, mctx())).toBeTypeOf("string");
    expect(moleRules.move(s, others(s)[0], { type: "guess", place: 0 }, mctx())).toBeTypeOf("string");
    expect(moleRules.move(s, s.moleId, { type: "guess", place: 999 }, mctx())).toBeTypeOf("string");
    expect(moleRules.move(s, "a", { type: "next" }, mctx())).toBeTypeOf("string");
    expect(moleRules.move(s, "a", { type: "vote", yes: true }, mctx())).toBeTypeOf("string");
  });

  it("a unanimous accusation of the mole gives the mole one guess; a wrong guess scores the others", () => {
    const s = game();
    const [accuser, ...rest] = others(s);
    expect(moleRules.move(s, accuser, { type: "accuse", suspectId: s.moleId }, mctx(10_000))).toBe(true);
    expect(s.phase).toBe("accuse");
    expect(moleRules.view(s, rest[0], { now: 10_000 }).pausedLeft).toBe(290);
    expect(moleRules.move(s, s.moleId, { type: "vote", yes: false }, mctx())).toBeTypeOf("string");
    for (const id of rest) moleRules.move(s, id, { type: "vote", yes: true }, mctx(11_000));
    expect(s.phase).toBe("lastGuess");
    expect(moleRules.view(s, accuser, { now: 0 }).guessing?.moleId).toBe(s.moleId);
    const wrong = (s.place + 1) % molePlaces.length;
    expect(moleRules.move(s, s.moleId, { type: "guess", place: wrong }, mctx(12_000))).toBe(true);
    expect(s.phase).toBe("result");
    expect(s.result?.outcome).toBe("caught");
    expect(s.scores[accuser]).toBe(2);
    for (const id of rest) expect(s.scores[id]).toBe(1);
    expect(s.scores[s.moleId]).toBe(0);
    const v = moleRules.view(s, null, { now: 0 });
    expect(v.result?.place).toBe(molePlaces[s.place].name);
    expect(Object.keys(v.result!.gained)).toHaveLength(4);
  });

  it("a caught mole who names the place scores", () => {
    const s = game();
    const [accuser, ...rest] = others(s);
    moleRules.move(s, accuser, { type: "accuse", suspectId: s.moleId }, mctx());
    for (const id of rest) moleRules.move(s, id, { type: "vote", yes: true }, mctx());
    moleRules.move(s, s.moleId, { type: "guess", place: s.place }, mctx());
    expect(s.result?.outcome).toBe("caughtGuessed");
    expect(s.scores[s.moleId]).toBe(2);
  });

  it("one no ends the accusation, restarts the clock where it stopped, and uses up the accusation", () => {
    const s = game();
    const [accuser, second] = others(s);
    moleRules.move(s, accuser, { type: "accuse", suspectId: second }, mctx(100_000));
    moleRules.move(s, s.moleId, { type: "vote", yes: false }, mctx(120_000));
    expect(s.phase).toBe("asking");
    expect(s.endsAt).toBe(120_000 + 200_000);
    expect(s.lastAccusation).toMatchObject({ suspectId: second, yes: 1, of: 3 });
    expect(moleRules.move(s, accuser, { type: "accuse", suspectId: s.moleId }, mctx(121_000))).toBeTypeOf("string");
  });

  it("everyone agreeing on someone else lets the mole score big", () => {
    const s = game();
    const [accuser, victim, third] = others(s);
    moleRules.move(s, accuser, { type: "accuse", suspectId: victim }, mctx());
    moleRules.move(s, third, { type: "vote", yes: true }, mctx());
    moleRules.move(s, s.moleId, { type: "vote", yes: true }, mctx());
    expect(s.result?.outcome).toBe("framed");
    expect(s.scores[s.moleId]).toBe(4);
  });

  it("an accusation vote times out as a no", () => {
    const s = game();
    const [accuser, victim] = others(s);
    moleRules.move(s, accuser, { type: "accuse", suspectId: victim }, mctx());
    expect(moleRules.tick(s, ctx(moleTimes.accuse * 1000 + 1))).toBe(true);
    expect(s.phase).toBe("asking");
  });

  it("the mole can stop the round and guess", () => {
    const s = game();
    moleRules.move(s, s.moleId, { type: "guess", place: s.place }, mctx());
    expect(s.result?.outcome).toBe("guessed");
    expect(s.scores[s.moleId]).toBe(4);

    const t = game();
    moleRules.move(t, t.moleId, { type: "guess", place: (t.place + 3) % molePlaces.length }, mctx());
    expect(t.result?.outcome).toBe("missed");
    for (const id of others(t)) expect(t.scores[id]).toBe(1);
  });

  it("when time runs out everyone votes; a clear pick on the mole catches them, a tie lets them go", () => {
    const s = game(2, 300);
    expect(moleRules.tick(s, ctx(300_001))).toBe(true);
    expect(s.phase).toBe("final");
    for (const id of ids) moleRules.move(s, id, { type: "finalVote", suspectId: id === s.moleId ? others(s)[0] : s.moleId }, mctx(301_000));
    expect(s.phase).toBe("lastGuess");
    expect(moleRules.tick(s, ctx(301_000 + moleTimes.lastGuess * 1000 + 1))).toBe(true);
    expect(s.result?.outcome).toBe("caught");
    for (const id of others(s)) expect(s.scores[id]).toBe(1);

    const t = game(1, 300);
    moleRules.tick(t, ctx(300_001));
    const [x, y] = others(t);
    moleRules.move(t, x, { type: "finalVote", suspectId: y }, mctx());
    moleRules.move(t, y, { type: "finalVote", suspectId: x }, mctx());
    moleRules.tick(t, ctx(300_001 + moleTimes.final * 1000 + 1));
    expect(t.result?.outcome).toBe("escaped");
    expect(t.scores[t.moleId]).toBe(2);
  });

  it("the host moves on; the game ends after the last round", () => {
    const s = game(2);
    moleRules.move(s, s.moleId, { type: "guess", place: s.place }, mctx());
    expect(moleRules.move(s, null, { type: "next" }, mctx(0, ids, true))).toBe(true);
    expect(s.round).toBe(2);
    expect(s.phase).toBe("asking");
    moleRules.move(s, s.moleId, { type: "guess", place: s.place }, mctx());
    // The next round starts by itself if nobody moves on.
    expect(moleRules.tick(s, ctx(moleTimes.result * 1000 + 1))).toBe(true);
    expect(s.phase).toBe("over");
    expect(moleRules.view(s, "a", { now: 0 }).endsAt).toBeUndefined();
  });

  it("never repeats a place within a game of many rounds", () => {
    const s = game(10);
    const seen = new Set<number>();
    for (let i = 0; i < 10; i++) {
      seen.add(s.place);
      moleRules.move(s, s.moleId, { type: "guess", place: s.place }, mctx());
      moleRules.move(s, null, { type: "next" }, mctx(0, ids, true));
    }
    expect(seen.size).toBe(10);
    expect(s.phase).toBe("over");
  });

  it("someone leaving: the asker’s turn passes on, the mole leaving ends the round, too few players ends the game", () => {
    const s = game();
    const asker = s.askerId === s.moleId ? others(s)[0] : s.askerId;
    s.askerId = asker;
    const stay = ids.filter((id) => id !== asker);
    expect(moleRules.tick(s, ctx(1000, stay))).toBe(true);
    expect(stay).toContain(s.askerId);

    const t = game();
    expect(moleRules.tick(t, ctx(1000, others(t)))).toBe(true);
    expect(t.result?.outcome).toBe("moleLeft");
    expect(Object.values(t.scores).every((n) => n === 0)).toBe(true);

    const u = game();
    moleRules.tick(u, ctx(1000, [u.moleId, others(u)[0]]));
    expect(u.phase).toBe("over");
  });

  it("an accused player leaving cancels the vote", () => {
    const s = game();
    const [accuser, victim] = others(s);
    moleRules.move(s, accuser, { type: "accuse", suspectId: victim }, mctx());
    moleRules.tick(s, ctx(1000, ids.filter((id) => id !== victim)));
    expect(s.phase).toBe("asking");
  });
});
