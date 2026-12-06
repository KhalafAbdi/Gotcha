import type { NightRole, Side } from "../../../shared/play/nightfall.ts";

/** The narrator’s lines. The village is Saltmarsh; the raiders come in off the water. */
export const roleNames: Record<NightRole, string> = { raider: "Raider", lookout: "Lookout", healer: "Healer", villager: "Villager" };
export const roleA: Record<NightRole, string> = { raider: "a raider", lookout: "the lookout", healer: "the healer", villager: "a villager" };
export const roleLines: Record<NightRole, string> = {
  raider: "Each night, pick a door with your crew. By day, blend in.",
  lookout: "Each night, watch one person and learn which side they’re on.",
  healer: "Each night, guard one person from the raiders. Never the same one twice in a row.",
  villager: "No tricks at night. By day, talk, read faces and vote the raiders out.",
};
export const roleColor: Record<NightRole, string> = { raider: "var(--pink)", lookout: "var(--sky)", healer: "var(--lime)", villager: "var(--yellow)" };
export const sideNames: Record<Side, string> = { village: "the village", raiders: "the raiders" };

const pick = <T,>(lines: T[], round: number): T => lines[(round - 1 + lines.length * 10) % lines.length];

export const nightLines = [
  { head: "Lamps out in Saltmarsh", line: "Fog rolls in off the water. Everyone, eyes on your own screen." },
  { head: "The tide is in", line: "Boats scrape the shingle. Heads down, everyone tap something." },
  { head: "Shutters closed", line: "Somewhere a gate creaks. Keep your face still and your screen low." },
  { head: "The bell has gone quiet", line: "The raiders are on the move. Everyone, do your part on your screen." },
  { head: "No moon tonight", line: "Only the gulls are awake. Tap, then wait for the morning." },
  { head: "The harbour sleeps", line: "Or most of it does. Everyone, eyes down and tap." },
];

export const takenLines = [
  (n: string) => `${n}’s door was open at dawn`,
  (n: string) => `${n} didn’t come down to the boats`,
  (n: string) => `They found ${n}’s bed empty`,
  (n: string) => `${n} is gone with the tide`,
];

export const savedLines = ["The raiders came, and the healer got there first", "Muddy boots on a doorstep, but nobody taken", "A door was forced. The healer was waiting behind it"];
export const quietLines = ["A quiet night", "Not a sound from the harbour", "Nobody was taken"];

export const dayLines = [
  "Someone in this room rowed in last night. Talk it out.",
  "The village gathers at the well. Who was up before dawn?",
  "Questions at the harbour wall. Who’s lying?",
  "Raiders don’t knock. Who seemed too calm this morning?",
];

export const nightFor = (round: number) => pick(nightLines, round);
export const takenFor = (round: number, name: string) => pick(takenLines, round)(name);
export const savedFor = (round: number) => pick(savedLines, round);
export const quietFor = (round: number) => pick(quietLines, round);
export const dayFor = (round: number) => pick(dayLines, round);

export const actAsk = {
  raid: "Which door tonight?",
  look: "Who do you watch tonight?",
  heal: "Who do you guard tonight?",
  sleep: "Tap to sleep through the night",
};
