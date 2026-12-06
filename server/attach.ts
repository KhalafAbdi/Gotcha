import type { WebSocketServer } from "ws";
import { createRooms } from "./rooms.ts";

/** Runs the rooms on a Node `ws` server (dev and `pnpm start`). */
export function attachRooms(wss: WebSocketServer): () => void {
  const hub = createRooms();
  wss.on("connection", (ws) => {
    const conn = hub.connect({
      send: (text) => ws.send(text),
      close: () => ws.close(),
      get open() {
        return ws.readyState === ws.OPEN;
      },
    });
    ws.on("message", (data) => conn.message(String(data)));
    ws.on("close", () => conn.close());
  });
  const timer = setInterval(hub.tick, 250);
  timer.unref?.();
  return () => clearInterval(timer);
}
