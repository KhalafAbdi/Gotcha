import { agentsRules } from "./agents.ts";
import { bluffRules } from "./bluff.ts";
import { chainRules } from "./chain.ts";
import { dialRules } from "./dial.ts";
import { fuseRules } from "./fuse.ts";
import { moleRules } from "./mole.ts";
import { nightfallRules } from "./nightfall.ts";
import { oneWordRules } from "./one-word.ts";
import { punchlineRules } from "./punchline.ts";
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
};

export function isPlayId(id: unknown): id is PlayId {
  return typeof id === "string" && Object.hasOwn(playRules, id);
}
