import type { PlayScreens } from "../types";
import { DialGame } from "./DialGame";
import { DialSetup } from "./DialSetup";

export const screens: PlayScreens = {
  Setup: DialSetup,
  Play: DialGame,
};
