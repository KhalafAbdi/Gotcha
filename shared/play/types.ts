/** Every game but Sketch runs on the server through this contract: rules only, no I/O. */
export type PlayId = "chain" | "fuse" | "agents" | "mole" | "nightfall" | "punchline" | "bluff" | "one-word" | "dial" | "hunt" | "jolt" | "pair" | "who" | "clash" | "split" | "sync" | "odd" | "ten" | "ranked" | "ballpark" | "faker" | "banned";

export const playIds: PlayId[] = ["chain", "fuse", "agents", "mole", "nightfall", "punchline", "bluff", "one-word", "dial", "hunt", "jolt", "pair", "who", "clash", "split", "sync", "odd", "ten", "ranked", "ballpark", "faker", "banned"];

export interface Seat {
  id: string;
  name: string;
}

export interface Ctx {
  now: number;
  /** Players here now, or gone for under 10 s (a reload shouldn’t lose your turn). */
  present: string[];
  rand: () => number;
}

export interface MoveCtx extends Ctx {
  /** Sent from the host’s screen: “next”, “reveal” and the like may need it. */
  byHost: boolean;
}

export interface GameRules<State, Settings, View> {
  id: PlayId;
  /** False until the game is built: the lobby says “isn’t ready yet”. */
  ready: boolean;
  minPlayers: number;
  maxPlayers: number;
  defaultSettings: Settings;
  /** Settings from a client: never trust them. */
  cleanSettings(raw: unknown): Settings;
  /** Why these settings can’t start with this many players, or null. */
  settingsProblem(settings: Settings, players: number): string | null;
  /** ctx.last is how this game ended last time in this room, if it ran before: never trust its shape. */
  start(settings: Settings, players: Seat[], ctx: Ctx & { last?: unknown }): State;
  /** A move from a player (playerId) or the host’s screen without a seat (null). True when the state changed; a string is an error for the sender. */
  move(state: State, playerId: string | null, move: unknown, ctx: MoveCtx): boolean | string;
  /** Runs every 250 ms: timers, people leaving. True when the state changed. */
  tick(state: State, ctx: Ctx): boolean;
  /** What this viewer may see: secrets stay on the server. viewerId null is the host’s screen without a seat. */
  view(state: State, viewerId: string | null, ctx: { now: number }): View;
}

/** A game nobody has built yet. */
export function stubRules(id: PlayId): GameRules<null, Record<string, never>, null> {
  return {
    id,
    ready: false,
    minPlayers: 3,
    maxPlayers: 10,
    defaultSettings: {},
    cleanSettings: () => ({}),
    settingsProblem: () => "Not built yet",
    start: () => null,
    move: () => false,
    tick: () => false,
    view: () => null,
  };
}
