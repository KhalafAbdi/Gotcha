import type { PlayScreens } from "../types";
import { MolePlay } from "./MolePlay";
import { MoleSetup } from "./MoleSetup";

export const screens: PlayScreens = {
  Setup: MoleSetup,
  Play: MolePlay,
};
