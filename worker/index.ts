import { DurableObject } from "cloudflare:workers";
import { isRoomCode } from "../shared/code.ts";
import { createRooms } from "../server/rooms.ts";

interface Env {
  ASSETS: Fetcher;
  ROOMS: DurableObjectNamespace<Room>;
}

/** Serves the built app; `/ws?code=ABCD` goes to that room's Durable Object. */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/ws") return env.ASSETS.fetch(request);
    if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") return new Response("Expected a WebSocket", { status: 426 });
    const code = (url.searchParams.get("code") ?? "").toUpperCase();
    if (!isRoomCode(code)) return new Response("No such room", { status: 404 });
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
  },
} satisfies ExportedHandler<Env>;

/** One room: the same rules as the Node server, its state in memory while anyone is connected. */
export class Room extends DurableObject<Env> {
  private hub = createRooms();
  private timer: ReturnType<typeof setInterval> | null = null;
  private sockets = 0;

  async fetch(): Promise<Response> {
    const [client, server] = Object.values(new WebSocketPair());
    server.accept();
    const conn = this.hub.connect({
      send: (text) => server.send(text),
      close: () => server.close(),
      get open() {
        return server.readyState === WebSocket.OPEN;
      },
    });
    this.sockets++;
    this.timer ??= setInterval(() => this.hub.tick(), 250);
    let closed = false;
    const done = () => {
      if (closed) return;
      closed = true;
      conn.close();
      if (--this.sockets === 0 && this.timer) {
        clearInterval(this.timer);
        this.timer = null;
      }
    };
    server.addEventListener("message", (event) => conn.message(typeof event.data === "string" ? event.data : ""));
    server.addEventListener("close", done);
    server.addEventListener("error", done);
    return new Response(null, { status: 101, webSocket: client });
  }
}
