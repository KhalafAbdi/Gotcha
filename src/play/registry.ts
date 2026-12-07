import { lazy, type ComponentType } from "react";
import type { PlayId } from "../../shared/play/types.ts";
import type { PlayProps, PlayScreens, SetupProps } from "./types";

// Each game loads when it’s opened, so its word lists stay off the start page.
const loaders: Record<PlayId, () => Promise<{ screens: PlayScreens }>> = {
  chain: () => import("./chain"),
  fuse: () => import("./fuse"),
  agents: () => import("./agents"),
  mole: () => import("./mole"),
  nightfall: () => import("./nightfall"),
  punchline: () => import("./punchline"),
  bluff: () => import("./bluff"),
  "one-word": () => import("./one-word"),
  dial: () => import("./dial"),
  hunt: () => import("./hunt"),
  jolt: () => import("./jolt"),
  pair: () => import("./pair"),
  who: () => import("./who"),
  clash: () => import("./clash"),
  split: () => import("./split"),
  sync: () => import("./sync"),
  odd: () => import("./odd"),
  ten: () => import("./ten"),
  ranked: () => import("./ranked"),
  ballpark: () => import("./ballpark"),
  faker: () => import("./faker"),
  banned: () => import("./banned"),
};

function screensOf(id: PlayId): PlayScreens {
  const load = loaders[id];
  return {
    Setup: lazy(() => load().then((m) => ({ default: m.screens.Setup as ComponentType<SetupProps<unknown>> }))),
    Play: lazy(() => load().then((m) => ({ default: m.screens.Play as ComponentType<PlayProps<unknown>> }))),
  };
}

export const playScreens = Object.fromEntries(Object.keys(loaders).map((id) => [id, screensOf(id as PlayId)])) as Record<PlayId, PlayScreens>;

/** Starts loading a game’s screens, e.g. when its tile is hovered. */
export function preloadPlay(id: PlayId): void {
  void loaders[id]();
}
