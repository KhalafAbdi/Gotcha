import { useCallback, useEffect, useRef, useState } from "react";
import type { ClientMessage, Hello, RoomView, ServerMessage } from "../shared/protocol.ts";
import { Board } from "./sketch/board";

export type Status = "connecting" | "open" | "closed";

interface Options {
  onJoined?: (playerId: string, name: string) => void;
}

/** One room connection: the room as this client sees it, a send function and the drawing. */
export function useRoom(code: string, hello: Hello | null, options: Options = {}) {
  const [view, setView] = useState<RoomView | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ message: string; at: number } | null>(null);
  const [status, setStatus] = useState<Status>("connecting");
  const socket = useRef<WebSocket | null>(null);
  const offset = useRef(0);
  const board = useRef(new Board()).current;
  const helloRef = useRef(hello);
  helloRef.current = hello;
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const active = hello !== null;

  useEffect(() => {
    if (!active) return;
    let stopped = false;
    let retries = 0;
    let timer: number | undefined;

    function connect() {
      const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws?code=${encodeURIComponent(code)}`);
      socket.current = ws;
      setStatus("connecting");
      ws.onopen = () => {
        retries = 0;
        setStatus("open");
        const current = helloRef.current;
        if (current) ws.send(JSON.stringify({ t: "hello", code, ...current }));
      };
      ws.onmessage = (event) => {
        const msg = JSON.parse(String(event.data)) as ServerMessage;
        switch (msg.t) {
          case "state":
            offset.current = msg.now - Date.now();
            board.setTurn(msg.view.game?.turnId ?? -1);
            setView(msg.view);
            break;
          case "joined":
            const identity = { playerId: msg.playerId, name: msg.name };
            const current = helloRef.current;
            if (current?.role === "player") helloRef.current = { ...current, ...identity };
            else if (current?.role === "screen") helloRef.current = { ...current, player: identity };
            optionsRef.current.onJoined?.(msg.playerId, msg.name);
            break;
          case "strokes":
            board.reset(msg.turnId, msg.strokes);
            break;
          case "draw":
            board.apply(msg.turnId, msg.op);
            break;
          case "error":
            if (msg.fatal) {
              stopped = true;
              setFatal(msg.message);
              ws.close();
            } else setNotice({ message: msg.message, at: Date.now() });
            break;
        }
      };
      ws.onclose = () => {
        if (socket.current === ws) socket.current = null;
        setStatus("closed");
        if (!stopped) timer = window.setTimeout(connect, Math.min(5000, 400 * 2 ** retries++));
      };
    }

    connect();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      socket.current?.close();
    };
  }, [code, active, board]);

  const send = useCallback((message: ClientMessage) => {
    const ws = socket.current;
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
  }, []);

  const serverNow = useCallback(() => Date.now() + offset.current, []);

  return { view, fatal, notice, status, send, board, serverNow };
}

/** Whole seconds left until a server time, ticking. */
export function useSecondsLeft(endsAt: number | undefined, serverNow: () => number): number {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 250);
    return () => window.clearInterval(id);
  }, []);
  if (endsAt === undefined) return 0;
  return Math.max(0, Math.ceil((endsAt - serverNow()) / 1000));
}
