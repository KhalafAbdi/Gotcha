import type { PlayScreens } from "../types";
import { AgentsPlay } from "./AgentsPlay";
import { AgentsSetup } from "./AgentsSetup";

export const screens: PlayScreens = {
  Setup: AgentsSetup,
  Play: AgentsPlay,
};
