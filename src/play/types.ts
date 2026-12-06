import type { ComponentType } from "react";
import type { RoomView } from "../../shared/protocol.ts";
import type { Game } from "../games";
import type { useRoom } from "../net";

export type Room = ReturnType<typeof useRoom>;

export interface SetupProps<Settings> {
  game: Game;
  /** The settings this game was last started with in this room, if any. */
  initial: Settings | undefined;
  /** Players connected now. */
  players: number;
  onClose: () => void;
  onStart: (settings: Settings) => void;
}

export interface PlayProps<View> {
  game: Game;
  room: Room;
  view: RoomView;
  /** This game’s view, as its rules made it for you. */
  play: View;
  /** Your player id, or null on the host’s screen without a seat. */
  me: string | null;
  /** This is the host’s screen: it starts, moves on and ends games. */
  host: boolean;
  /** Send a move to this game’s rules. */
  send: (move: unknown) => void;
}

export interface PlayScreens {
  // oxlint-disable-next-line no-explicit-any -- each game has its own settings and view
  Setup: ComponentType<SetupProps<any>>;
  // oxlint-disable-next-line no-explicit-any
  Play: ComponentType<PlayProps<any>>;
}
