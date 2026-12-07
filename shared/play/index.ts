import { agentsRules } from "./agents.ts";
import { bluffRules } from "./bluff.ts";
import { chainRules } from "./chain.ts";
import { dialRules } from "./dial.ts";
import { fuseRules } from "./fuse.ts";
import { huntRules } from "./hunt.ts";
import { joltRules } from "./jolt.ts";
import { moleRules } from "./mole.ts";
import { nightfallRules } from "./nightfall.ts";
import { oneWordRules } from "./one-word.ts";
import { pairRules } from "./pair.ts";
import { punchlineRules } from "./punchline.ts";
import { whoRules } from "./who.ts";
import type { GameRules, PlayId } from "./types.ts";

// oxlint-disable-next-line no-explicit-any -- each game has its own state, settings and view
export const playRules: Record<PlayId, GameRules<any, any, any>> = {
  chain: chainRules,
  fuse: fuseRules,
  agents: agentsRules,
  mole: moleRules,
  nightfall: nightfallRules,
  punchline: punchlineRules,
  bluff: bluffRules,
  "one-word": oneWordRules,
  dial: dialRules,
  hunt: huntRules,
  jolt: joltRules,
  pair: pairRules,
  who: whoRules,
};

export function isPlayId(id: unknown): id is PlayId {
  return typeof id === "string" && Object.hasOwn(playRules, id);
}
