import type { PlayScreens } from "../types";
import { OneWordGame } from "./OneWordGame";
import { OneWordSetup } from "./OneWordSetup";

export const screens: PlayScreens = {
  Setup: OneWordSetup,
  Play: OneWordGame,
};
