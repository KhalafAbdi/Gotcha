import react from "@vitejs/plugin-react";
import type { Server } from "node:http";
import { defineConfig, type Plugin } from "vite";
import { WebSocketServer } from "ws";
import { attachRooms } from "./server/attach.ts";

// Runs the rooms inside Vite's own server, so `pnpm dev` is all you need (phones on the same Wi-Fi too).
function rooms(): Plugin {
  const attach = (httpServer: Server | null) => {
    if (!httpServer) return;
    const wss = new WebSocketServer({ noServer: true });
    attachRooms(wss);
    httpServer.on("upgrade", (req, socket, head) => {
      if (req.url?.split("?")[0] !== "/ws") return;
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
    });
  };
  return {
    name: "gotcha-rooms",
    configureServer: (server) => attach(server.httpServer as Server | null),
    configurePreviewServer: (server) => attach(server.httpServer as Server | null),
  };
}

export default defineConfig({
  plugins: [react(), rooms()],
  server: { port: 5173, host: true },
  preview: { port: 4173, host: true },
});
