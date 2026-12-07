import { isRoomCode } from "../shared/code.ts";
import { cleanAvatar, cleanColor, lookFromName, type AvatarParts } from "../shared/avatar.ts";
import { cleanName, maxChatLength, maxPlayers, playerColors, type ChatEntry, type ClientMessage, type LookWish, type Role, type RoomView, type ServerMessage } from "../shared/protocol.ts";
import {
  applyDraw,
  chooseWord,
  cleanSettings,
  defaultSketchSettings,
  containsWord,
  drawerOf,
  guess,
  isGuessing,
  nextTurn,
  settingsProblem,
  sketchView,
  startSketch,
  tick,
  type SketchGame,
  type SketchSettings,
} from "../shared/sketch.ts";
import { isPlayId, playRules } from "../shared/play/index.ts";
import { playIds } from "../shared/play/types.ts";
import type { GameRules, PlayId } from "../shared/play/types.ts";

interface Playing {
  id: PlayId;
  // oxlint-disable-next-line no-explicit-any -- each game has its own state
  rules: GameRules<any, any, any>;
  state: unknown;
}

interface Member {
  id: string;
  name: string;
  color: string;
  avatar: AvatarParts;
  leftAt?: number;
}

// A reload or a Wi-Fi blip shouldn’t end your turn: the game keeps you for this long.
const graceMs = 10_000;

/** A live connection, whatever runs it: `ws` in Node, a WebSocket in a Durable Object. */
export interface Socket {
  send(text: string): void;
  close(): void;
  readonly open: boolean;
}

interface Client {
  ws: Socket;
  room: Room;
  role: Role;
  playerId: string | null;
  lastChat: number;
}

/** A chat line and who may read it: everyone, or only these players. */
interface ChatLine extends ChatEntry {
  to: string[] | null;
}

function stopPlay(room: Room) {
  if (room.play) room.played[room.play.id] = room.play.state;
  room.play = null;
}

interface Room {
  code: string;
  hostKey: string;
  members: Member[];
  clients: Set<Client>;
  settings: SketchSettings;
  game: SketchGame | null;
  play: Playing | null;
  playSettings: Partial<Record<PlayId, unknown>>;
  /** How each game ended last time, so the next one can carry on (who has been faker, say). */
  played: Partial<Record<PlayId, unknown>>;
  wishes: Map<string, string>;
  chat: ChatLine[];
  chatId: number;
  lastSeen: number;
}

const emptyRoomMinutes = 60;

function send(ws: Socket, message: ServerMessage) {
  if (ws.open) ws.send(JSON.stringify(message));
}

function connectedIds(room: Room): string[] {
  const here = new Set([...room.clients].map((c) => c.playerId));
  return room.members.filter((m) => here.has(m.id)).map((m) => m.id);
}

/** Who the game counts: here now, or gone for less than the grace period. */
function presentIds(room: Room, now: number): string[] {
  const here = new Set(connectedIds(room));
  return room.members.filter((m) => here.has(m.id) || (m.leftAt !== undefined && now - m.leftAt < graceMs)).map((m) => m.id);
}

function viewFor(room: Room, client: Client): RoomView {
  const here = new Set(connectedIds(room));
  return {
    code: room.code,
    you: { role: client.role, playerId: client.playerId },
    players: room.members.map(({ id, name, color, avatar }) => ({ id, name, color, avatar, connected: here.has(id) })),
    settings: room.settings,
    game: room.game ? sketchView(room.game, client.playerId) : null,
    play: room.play ? { id: room.play.id, view: room.play.rules.view(room.play.state, client.playerId, { now: Date.now() }) } : null,
    playSettings: room.playSettings,
    wishes: Object.fromEntries(room.wishes),
    chat: room.chat
      .filter((line) => line.to === null || (client.playerId !== null && line.to.includes(client.playerId)))
      .map(({ to: _to, ...line }) => line),
  };
}

function broadcast(room: Room) {
  const now = Date.now();
  for (const client of room.clients) send(client.ws, { t: "state", view: viewFor(room, client), now });
}

const chatKeep = 80;

function say(room: Room, line: Omit<ChatLine, "id">) {
  room.chat.push({ ...line, id: ++room.chatId });
  if (room.chat.length > chatKeep) room.chat.splice(0, room.chat.length - chatKeep);
}

const nameOf = (room: Room, id: string) => room.members.find((m) => m.id === id)?.name ?? "Someone";

/** Runs a change to the game, then notes what happened in the chat and tells everyone. */
function step(room: Room, change: () => boolean) {
  const before = room.game ? { phase: room.game.phase, turnId: room.game.turnId } : null;
  if (!change()) return;
  const game = room.game;
  if (game) {
    const newTurn = before === null || before.turnId !== game.turnId;
    if (game.phase === "drawing" && (newTurn || before?.phase !== "drawing")) {
      say(room, { kind: "system", playerId: null, text: `${nameOf(room, drawerOf(game))} is drawing now`, to: null });
    }
    if (game.phase === "reveal" && before?.phase === "drawing") {
      say(room, { kind: "system", playerId: null, text: `The word was ${game.word}`, to: null });
    }
  }
  broadcast(room);
}

function chat(client: Client, raw: unknown) {
  const { room } = client;
  const id = client.playerId;
  const text = typeof raw === "string" ? raw.trim().replace(/\s+/g, " ").slice(0, maxChatLength) : "";
  const now = Date.now();
  if (!id || !text || now - client.lastChat < 300) return;
  client.lastChat = now;
  const game = room.game;
  if (game?.phase === "drawing") {
    if (isGuessing(game, id)) {
      step(room, () => {
        const result = guess(game, id, text, now, presentIds(room, now));
        if (result === "correct") {
          say(room, { kind: "correct", playerId: id, text: `${nameOf(room, id)} guessed the word`, to: null });
        } else {
          say(room, { kind: "chat", playerId: id, text, to: null });
          if (result === "close") say(room, { kind: "close", playerId: id, text: `‘${text}’ is close`, to: [id] });
        }
        return true;
      });
      return;
    }
    if (containsWord(game.word, text)) {
      say(room, { kind: "system", playerId: null, text: "That would give it away, so only you saw it", to: [id] });
      return broadcast(room);
    }
    const insiders = [drawerOf(game), ...game.guessed];
    say(room, { kind: "chat", playerId: id, text, to: insiders, insiders: true });
    return broadcast(room);
  }
  say(room, { kind: "chat", playerId: id, text, to: null });
  broadcast(room);
}

function sendStrokes(room: Room, client: Client) {
  if (room.game) send(client.ws, { t: "strokes", turnId: room.game.turnId, strokes: room.game.strokes });
}

function fail(ws: Socket, message: string, fatal = false) {
  send(ws, { t: "error", message, fatal });
}

function hello(rooms: Map<string, Room>, ws: Socket, msg: Extract<ClientMessage, { t: "hello" }>): Client | null {
  const code = typeof msg.code === "string" ? msg.code.toUpperCase() : "";
  if (!isRoomCode(code)) {
    fail(ws, `No room called ${code || "that"}`, true);
    return null;
  }
  let room = rooms.get(code);

  if (msg.role === "screen") {
    if (typeof msg.hostKey !== "string" || msg.hostKey.length < 8) return null;
    if (!room) {
      room = {
        code,
        hostKey: msg.hostKey,
        members: [],
        clients: new Set(),
        settings: defaultSketchSettings,
        game: null,
        play: null,
        playSettings: {},
        played: {},
        wishes: new Map(),
        chat: [],
        chatId: 0,
        lastSeen: Date.now(),
      };
      rooms.set(code, room);
    } else if (room.hostKey !== msg.hostKey) {
      fail(ws, "This room already has a big screen", true);
      return null;
    }
    const client: Client = { ws, room, role: "screen", playerId: null, lastChat: 0 };
    room.clients.add(client);
    if (msg.player) {
      const member = claimMember(room, msg.player.playerId, cleanName(msg.player.name), msg.player);
      if (typeof member === "string") fail(ws, member);
      else link(client, member);
    }
    sendStrokes(room, client);
    broadcast(room);
    return client;
  }

  if (!room) {
    fail(ws, `No room called ${code}`, true);
    return null;
  }
  const member = claimMember(room, msg.playerId, cleanName(msg.name), msg);
  if (typeof member === "string") {
    fail(ws, member, true);
    return null;
  }
  const client: Client = { ws, room, role: "player", playerId: null, lastChat: 0 };
  room.clients.add(client);
  link(client, member);
  sendStrokes(room, client);
  broadcast(room);
  return client;
}

/** The colour this player asked for if nobody else has it, else the one they have, else a free one. */
function pickColor(room: Room, want: string | null, member?: Member): string {
  const taken = new Set(room.members.filter((m) => m !== member).map((m) => m.color));
  if (want && !taken.has(want)) return want;
  if (member && !taken.has(member.color)) return member.color;
  return playerColors.find((c) => !taken.has(c)) ?? playerColors[room.members.length % playerColors.length];
}

/**
 * Frees the seat of someone who has been gone longer than the grace period and isn’t part of a game in progress,
 * so a full room doesn’t stay full of people who left. True if a seat was freed.
 */
function freeSeat(room: Room): boolean {
  const here = new Set(connectedIds(room));
  const now = Date.now();
  const inGame = JSON.stringify([room.game, room.play?.state ?? null]);
  const gone = room.members.find((m) => !here.has(m.id) && (m.leftAt === undefined || now - m.leftAt >= graceMs) && !inGame.includes(m.id));
  if (!gone) return false;
  room.members.splice(room.members.indexOf(gone), 1);
  room.wishes.delete(gone.id);
  return true;
}

/** The member with this id, or with this name if they've been away, or a new one. A string is why not. */
function claimMember(room: Room, playerId: unknown, name: string, wish: LookWish = {}): Member | string {
  const known = room.members.find((m) => m.id === playerId);
  if (known) return known;
  if (!name) return "Pick a name first";
  const here = new Set(connectedIds(room));
  const same = room.members.find((m) => m.name.toLowerCase() === name.toLowerCase());
  if (same && here.has(same.id)) return `Someone here is already called ${same.name}`;
  if (same) return same;
  if (room.members.length >= maxPlayers && !freeSeat(room)) return `This room is full. It takes ${maxPlayers} players`;
  const avatar = cleanAvatar(wish.avatar) ?? lookFromName(name).avatar;
  const member = { id: crypto.randomUUID(), name, color: pickColor(room, cleanColor(wish.color)), avatar };
  room.members.push(member);
  return member;
}

function link(client: Client, member: Member) {
  for (const other of client.room.clients) {
    if (other === client || other.playerId !== member.id) continue;
    if (other.role === "player") other.ws.close();
    else other.playerId = null;
  }
  client.playerId = member.id;
  send(client.ws, { t: "joined", playerId: member.id, name: member.name });
}

function handle(client: Client, msg: ClientMessage) {
  const { room } = client;
  const game = room.game;
  const now = Date.now();

  if (client.role === "screen") {
    switch (msg.t) {
      case "play": {
        if (client.playerId) return;
        const member = claimMember(room, null, cleanName(msg.name), msg);
        if (typeof member === "string") return fail(client.ws, member);
        link(client, member);
        return broadcast(room);
      }
      case "start": {
        const settings = cleanSettings(msg.settings);
        const problem = settingsProblem(settings);
        if (problem) return fail(client.ws, problem);
        const players = connectedIds(room);
        if (players.length < 2) return fail(client.ws, "Sketch needs at least 2 players");
        room.settings = settings;
        room.chat = [];
        stopPlay(room);
        room.wishes.clear();
        return step(room, () => {
          room.game = startSketch(settings, players, now);
          return true;
        });
      }
      case "next":
        if (game?.phase === "reveal") step(room, () => nextTurn(game, presentIds(room, now), now));
        return;
      case "begin": {
        if (!isPlayId(msg.game)) return;
        const rules = playRules[msg.game];
        if (!rules.ready) return fail(client.ws, "That game isn’t ready yet");
        const settings = rules.cleanSettings(msg.settings);
        const ids = connectedIds(room);
        if (ids.length < rules.minPlayers) return fail(client.ws, `Needs at least ${rules.minPlayers} players`);
        if (ids.length > rules.maxPlayers) return fail(client.ws, `Takes at most ${rules.maxPlayers} players`);
        const problem = rules.settingsProblem(settings, ids.length);
        if (problem) return fail(client.ws, problem);
        const seats = ids.map((id) => ({ id, name: nameOf(room, id) }));
        room.playSettings = { ...room.playSettings, [msg.game]: settings };
        room.game = null;
        room.chat = [];
        room.wishes.clear();
        stopPlay(room);
        room.play = { id: msg.game, rules, state: rules.start(settings, seats, { now, present: presentIds(room, now), rand: Math.random, last: room.played[msg.game] }) };
        return broadcast(room);
      }
      case "end":
        room.game = null;
        stopPlay(room);
        return broadcast(room);
      case "clear-wishes":
        room.wishes.clear();
        return broadcast(room);
    }
  }

  if (msg.t === "rename") {
    const member = room.members.find((m) => m.id === client.playerId);
    if (!member) return;
    if (room.game || room.play) return fail(client.ws, "Change your name between games");
    const name = cleanName(msg.name);
    if (!name) return fail(client.ws, "Pick a name first");
    const taken = room.members.find((m) => m !== member && m.name.toLowerCase() === name.toLowerCase());
    if (taken) return fail(client.ws, `Someone here is already called ${taken.name}`);
    member.name = name;
    member.avatar = cleanAvatar(msg.avatar) ?? member.avatar;
    member.color = pickColor(room, cleanColor(msg.color), member);
    for (const other of room.clients) if (other.playerId === member.id) send(other.ws, { t: "joined", playerId: member.id, name });
    return broadcast(room);
  }

  if (msg.t === "wish") {
    const id = client.playerId;
    if (!id || room.game || room.play) return;
    if (msg.game === null) room.wishes.delete(id);
    else if (typeof msg.game === "string" && (msg.game === "sketch" || (playIds as string[]).includes(msg.game))) room.wishes.set(id, msg.game);
    else return;
    return broadcast(room);
  }

  if (msg.t === "move") {
    const play = room.play;
    if (!play) return;
    let result: boolean | string;
    try {
      result = play.rules.move(play.state, client.playerId, msg.move, { now, present: presentIds(room, now), rand: Math.random, byHost: client.role === "screen" });
    } catch (error) {
      console.error(`${play.id} move failed`, error);
      return;
    }
    if (typeof result === "string") return fail(client.ws, result);
    if (result) broadcast(room);
    return;
  }

  if (msg.t === "chat") return chat(client, msg.text);
  if (!game || !client.playerId || client.playerId !== drawerOf(game)) return;
  switch (msg.t) {
    case "choose":
      step(room, () => chooseWord(game, Number(msg.index), now));
      return;
    case "draw":
      if (game.phase !== "drawing" || !msg.op || !applyDraw(game.strokes, msg.op)) return;
      for (const other of room.clients) if (other !== client) send(other.ws, { t: "draw", turnId: game.turnId, op: msg.op });
      return;
  }
}

/** Every room this process (or Durable Object) holds: connect sockets to it and tick it every 250 ms. */
export function createRooms() {
  const rooms = new Map<string, Room>();

  function connect(ws: Socket) {
    let client: Client | null = null;
    return {
      message(data: string) {
        let msg: ClientMessage;
        try {
          msg = JSON.parse(data);
        } catch {
          return;
        }
        if (!msg || typeof msg !== "object") return;
        if (!client) {
          if (msg.t === "hello") client = hello(rooms, ws, msg);
          return;
        }
        handle(client, msg);
      },
      close() {
        if (!client) return;
        const { room } = client;
        if (!room.clients.delete(client)) return;
        room.lastSeen = Date.now();
        const member = room.members.find((m) => m.id === client!.playerId);
        if (member && !connectedIds(room).includes(member.id)) member.leftAt = Date.now();
        broadcast(room);
      },
    };
  }

  function tickAll() {
    const now = Date.now();
    for (const room of rooms.values()) {
      if (room.clients.size === 0) {
        if (now - room.lastSeen > emptyRoomMinutes * 60_000) rooms.delete(room.code);
        continue;
      }
      const game = room.game;
      if (game) step(room, () => tick(game, now, presentIds(room, now)));
      const play = room.play;
      if (play) {
        try {
          if (play.rules.tick(play.state, { now, present: presentIds(room, now), rand: Math.random })) broadcast(room);
        } catch (error) {
          console.error(`${play.id} tick failed`, error);
        }
      }
    }
  }

  return { connect, tick: tickAll, get size() { return rooms.size; } };
}
