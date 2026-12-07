import type { AvatarParts } from "./avatar.ts";
import type { PlayId } from "./play/types.ts";
import type { DrawOp, SketchSettings, SketchView, Stroke } from "./sketch.ts";

export type Role = "screen" | "player";

export const maxPlayers = 10;
export const maxNameLength = 16;
export const playerColors = ["#4CC9F0", "#FF8A3D", "#C6F432", "#FF4FA3", "#FFD23F", "#9B6BFF", "#3DDC97", "#FF6B6B", "#7FA8FF", "#F5F1E8"];

export interface PlayerInfo {
  id: string;
  name: string;
  color: string;
  /** Missing only on stand-ins for someone who left: draw one from the name. */
  avatar?: AvatarParts;
  connected: boolean;
}

export const maxChatLength = 100;

export type ChatKind = "chat" | "correct" | "close" | "system";

export interface ChatEntry {
  id: number;
  kind: ChatKind;
  playerId: string | null;
  text: string;
  /** Only the drawer and those who already have the word see this. */
  insiders?: boolean;
}

export interface RoomView {
  code: string;
  you: { role: Role; playerId: string | null };
  players: PlayerInfo[];
  settings: SketchSettings;
  game: SketchView | null;
  /** Any other game being played: its view, as its rules made it for you. */
  play: { id: PlayId; view: unknown } | null;
  /** The settings each game was last started with, to open its sheet with. */
  playSettings: Partial<Record<PlayId, unknown>>;
  chat: ChatEntry[];
  /** Which game each player would like to play next (player id → game id). The host decides. */
  wishes: Record<string, string>;
}

/** How a player wants to look: sent with their name, checked by the server. The colour is only a wish: one per player. */
export interface LookWish {
  avatar?: AvatarParts;
  color?: string;
}

export type Hello =
  | { role: "screen"; hostKey: string; player: ({ playerId: string | null; name: string } & LookWish) | null }
  | ({ role: "player"; playerId: string | null; name: string } & LookWish);

export type ClientMessage =
  | ({ t: "hello"; code: string } & Hello)
  | ({ t: "play"; name: string } & LookWish)
  | { t: "start"; settings: SketchSettings }
  | { t: "begin"; game: PlayId; settings: unknown }
  | { t: "move"; move: unknown }
  | { t: "wish"; game: string | null }
  | { t: "clear-wishes" }
  | ({ t: "rename"; name: string } & LookWish)
  | { t: "next" }
  | { t: "end" }
  | { t: "choose"; index: number }
  | { t: "chat"; text: string }
  | { t: "draw"; op: DrawOp };

export type ServerMessage =
  | { t: "state"; view: RoomView; now: number }
  | { t: "joined"; playerId: string; name: string }
  | { t: "draw"; turnId: number; op: DrawOp }
  | { t: "strokes"; turnId: number; strokes: Stroke[] }
  | { t: "error"; message: string; fatal: boolean };

export function cleanName(input: unknown): string {
  return typeof input === "string" ? input.trim().replace(/\s+/g, " ").slice(0, maxNameLength) : "";
}
