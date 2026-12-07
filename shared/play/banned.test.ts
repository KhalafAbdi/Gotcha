import { describe, expect, it } from "vitest";
import { bannedCards } from "./banned-cards.ts";
import { bannedAfterSeconds, bannedRules, cleanBannedSettings, defaultBannedSettings, type BannedSettings, type BannedState } from "./banned.ts";
import { seeded } from "./race.ts";

const seats = ["a", "b", "c", "d", "e"].map((id) => ({ id, name: id.toUpperCase() }));
const ids = seats.map((s) => s.id);

function begin(settings: Partial<BannedSettings> = {}, players = seats) {
  return bannedRules.start({ ...defaultBannedSettings, ...settings }, players, { now: 0, present: players.map((p) => p.id), rand: seeded(5) });
}

const move = (state: BannedState, by: string | null, m: unknown, now = 1000, byHost = false, present = ids) =>
  bannedRules.move(state, by, m, { now, present, rand: seeded(9), byHost });
const tick = (state: BannedState, now: number, present = ids) => bannedRules.tick(state, { now, present, rand: seeded(3) });
const view = (state: BannedState, id: string | null) => bannedRules.view(state, id, { now: 0 });

/** Teams set, first talker talking. */
function talking(settings: Partial<BannedSettings> = {}) {
  const state = begin(settings);
  expect(move(state, null, { t: "go" }, 0, true)).toBe(true);
  expect(state.phase).toBe("ready");
  expect(move(state, state.talkerId, { t: "begin" }, 0)).toBe(true);
  expect(state.phase).toBe("talk");
  const mates = state.teams[state.active].members.filter((id) => id !== state.talkerId);
  const others = state.teams[1 - state.active].members;
  return { state, talker: state.talkerId!, mates, others };
}

describe("banned", () => {
  it("has plenty of cards, each with four different banned words", () => {
    expect(bannedCards.length).toBeGreaterThanOrEqual(150);
    expect(new Set(bannedCards.map((c) => c.word.toLowerCase())).size).toBe(bannedCards.length);
    for (const c of bannedCards) {
      expect(c.banned).toHaveLength(4);
      expect(new Set(c.banned.map((w) => w.toLowerCase())).size).toBe(4);
      for (const w of c.banned) expect(w.length).toBeGreaterThan(0);
    }
  });

  it("cleans settings from a browser", () => {
    expect(cleanBannedSettings({ turnTime: 30, rounds: "2", skips: -1 })).toEqual(defaultBannedSettings);
    expect(cleanBannedSettings({ turnTime: 90, rounds: 3, skips: 0 })).toEqual({ turnTime: 90, rounds: 3, skips: 0 });
    expect(cleanBannedSettings(null)).toEqual(defaultBannedSettings);
    expect(bannedRules.settingsProblem(defaultBannedSettings, 3)).toBeTruthy();
    expect(bannedRules.settingsProblem(defaultBannedSettings, 4)).toBeNull();
  });

  it("splits two teams the host can change before starting", () => {
    const state = begin();
    expect(state.phase).toBe("teams");
    expect(state.teams.map((t) => t.members.length)).toEqual([3, 2]);
    const someone = state.teams[0].members[0];
    expect(move(state, state.teams[1].members[0], { t: "swap", id: someone })).toBe("Only the host can move other people");
    expect(move(state, someone, { t: "swap", id: someone })).toBe(true);
    expect(state.teams[1].members).toContain(someone);
    expect(move(state, "a", { t: "go" })).toBe("Only the host can start");
    expect(move(state, null, { t: "shuffle" }, 0, true)).toBe(true);
    // Leave one team with a single player: can’t start.
    for (const id of [...state.teams[1].members].slice(1)) move(state, null, { t: "swap", id }, 0, true);
    expect(move(state, null, { t: "go" }, 0, true)).toBe("Each team needs at least 2 players");
  });

  it("scores got it, skip and buzz, and draws a new card each time", () => {
    const { state, talker, mates, others } = talking({ skips: 1 });
    const team = state.active;
    const k1 = state.key;
    expect(move(state, mates[0], { t: "got", key: k1 })).toBe("Only the talker can do that");
    expect(move(state, talker, { t: "got", key: k1 })).toBe(true);
    expect(state.teams[team].score).toBe(1);
    expect(state.key).toBe(k1 + 1);
    // A late tap on the old card does nothing.
    expect(move(state, talker, { t: "got", key: k1 })).toBe(false);
    expect(move(state, talker, { t: "skip", key: state.key })).toBe(true);
    expect(move(state, talker, { t: "skip", key: state.key })).toBe("No skips left");
    expect(state.teams[team].score).toBe(1);
    expect(move(state, mates[0], { t: "buzz", key: state.key })).toBe("Only the other team can buzz");
    expect(move(state, null, { t: "buzz", key: state.key }, 1000, true)).toBe("Only the other team can buzz");
    expect(move(state, others[0], { t: "buzz", key: state.key })).toBe(true);
    expect(state.teams[team].score).toBe(0);
    expect(state.done.map((d) => d.outcome)).toEqual(["got", "skip", "buzz"]);
    expect(state.talked[talker]).toEqual({ got: 1, buzzed: 1, turns: 1 });
    expect(view(state, talker).skipsLeft).toBe(0);
  });

  it("never sends the word to the talker’s team or a screen without a seat", () => {
    const { state, talker, mates, others } = talking();
    const word = state.card!.word;
    expect(view(state, talker).card?.word).toBe(word);
    expect(view(state, others[0]).card?.word).toBe(word);
    expect(view(state, others[0]).card?.banned).toHaveLength(4);
    for (const viewer of [...mates, null]) {
      const v = view(state, viewer);
      expect(v.card).toBeNull();
      expect(JSON.stringify(v)).not.toContain(word);
    }
    // Cards already done this turn stay hidden from the team too.
    const before = state.card!.word;
    move(state, talker, { t: "skip", key: state.key });
    const next = state.card!.word;
    for (const viewer of [...mates, null]) {
      const json = JSON.stringify(view(state, viewer));
      expect(json).not.toContain(`"${before}"`);
      expect(json).not.toContain(`"${next}"`);
    }
    expect(view(state, others[0]).done[0].word).toBe(before);
    // Once the turn is over, everyone sees what the words were.
    tick(state, state.endsAt!);
    expect(state.phase).toBe("after");
    expect(view(state, mates[0]).done[0].word).toBe(before);
    expect(view(state, mates[0]).card).toBeNull();
  });

  it("ends the turn when time runs out, then alternates teams and talkers", () => {
    const { state, talker } = talking({ turnTime: 45 });
    const first = state.active;
    expect(state.endsAt).toBe(45_000);
    expect(tick(state, 44_999)).toBe(false);
    expect(tick(state, 45_000)).toBe(true);
    expect(state.phase).toBe("after");
    expect(move(state, talker, { t: "next" }, 46_000)).toBe("The host moves on");
    expect(move(state, null, { t: "next" }, 46_000, true)).toBe(true);
    expect(state.phase).toBe("ready");
    expect(state.active).toBe(1 - first);
    // The host can start a turn for a talker, and the summary moves on by itself.
    expect(move(state, null, { t: "begin" }, 50_000, true)).toBe(true);
    tick(state, state.endsAt!);
    expect(tick(state, state.endsAt! + bannedAfterSeconds * 1000)).toBe(true);
    expect(state.active).toBe(first);
    expect(state.talkerId).not.toBe(talker);
    expect(state.teams[first].members).toContain(state.talkerId);
  });

  it("gives both teams the same turns, enough for the bigger team, then ends", () => {
    const state = begin({ rounds: 2 });
    move(state, null, { t: "go" }, 0, true);
    expect(state.turnsEach).toBe(6);
    const talkers: Record<number, string[]> = { 0: [], 1: [] };
    let now = 0;
    for (let i = 0; i < 12; i++) {
      expect(state.phase).toBe("ready");
      talkers[state.active].push(state.talkerId!);
      move(state, state.talkerId, { t: "begin" }, now);
      now = state.endsAt!;
      tick(state, now);
      move(state, null, { t: "next" }, now, true);
    }
    expect(state.phase).toBe("over");
    expect(state.turn).toBe(12);
    // Everyone talked twice on the team of three, three times on the team of two.
    for (const t of [0, 1]) {
      const counts = new Map<string, number>();
      for (const id of talkers[t]) counts.set(id, (counts.get(id) ?? 0) + 1);
      expect(new Set(counts.values()).size).toBe(1);
      expect(counts.size).toBe(state.teams[t].members.length);
    }
  });

  it("ends the turn if the talker leaves, and picks someone else if they leave before it", () => {
    const { state, talker } = talking();
    const rest = ids.filter((id) => id !== talker);
    expect(tick(state, 2000, rest)).toBe(true);
    expect(state.phase).toBe("after");
    expect(state.notice).toContain("left");

    const s2 = begin({}, [...seats, { id: "f", name: "F" }]);
    const all = [...ids, "f"];
    move(s2, null, { t: "go" }, 0, true, all);
    const gone = s2.talkerId!;
    expect(tick(s2, 1000, all.filter((id) => id !== gone))).toBe(true);
    expect(s2.phase).toBe("ready");
    expect(s2.talkerId).not.toBe(gone);
    expect(s2.teams[s2.active].members).toContain(s2.talkerId);
  });

  it("ends the game when a team is down to one player", () => {
    const { state, others } = talking();
    const present = ids.filter((id) => !others.slice(1).includes(id));
    tick(state, state.endsAt!, present);
    expect(state.phase).toBe("after");
    move(state, null, { t: "next" }, state.endsAt!, true, present);
    expect(state.phase).toBe("over");
  });

  it("drops leavers while picking teams, and ends below four players", () => {
    const state = begin();
    expect(tick(state, 1000, ids.filter((id) => id !== "a"))).toBe(true);
    expect(state.teams.flatMap((t) => t.members)).not.toContain("a");
    expect(state.phase).toBe("teams");
    expect(tick(state, 2000, ["b", "c", "d"])).toBe(true);
    expect(state.phase).toBe("over");
  });
});
