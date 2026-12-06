import type { PlayScreens } from "../types";
import { PunchlinePlay } from "./PunchlinePlay";
import { PunchlineSetup } from "./PunchlineSetup";

export const screens: PlayScreens = {
  Setup: PunchlineSetup,
  Play: PunchlinePlay,
};
