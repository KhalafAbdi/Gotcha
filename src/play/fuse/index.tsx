import type { PlayScreens } from "../types";
import { FuseGame } from "./FuseGame";
import { FuseSetup } from "./FuseSetup";

export const screens: PlayScreens = {
  Setup: FuseSetup,
  Play: FuseGame,
};
