import type { PlayScreens } from "../types";
import { ChainPlay } from "./ChainPlay";
import { ChainSetup } from "./ChainSetup";

export const screens: PlayScreens = {
  Setup: ChainSetup,
  Play: ChainPlay,
};
