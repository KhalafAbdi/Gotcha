import { useEffect, useRef } from "react";
import type { FakerLine } from "../../../shared/play/faker.ts";
import { fakerGrid, fakerMaxChunk, fakerMaxLine } from "../../../shared/play/faker-settings.ts";

/** Points closer than this (grid units) to the last one are dropped: smooth enough, and a long line still fits. */
const minGap = 5;
/** How often the line so far goes to the server while it’s drawn. */
const sendEvery = 110;
export const fakerPaper = "#1E1B2B";

interface Props {
  lines: FakerLine[];
  live: FakerLine | null;
  colorOf: (id: string) => string;
  label: string;
  /** Set on your turn: who you are and the turn, so one line can be drawn and sent. */
  pen: { me: string; turn: number } | null;
  /** Your time ran out: lift the line if it’s still going. */
  timeUp: boolean;
  onInk: (turn: number, points: number[]) => void;
  onLift: (turn: number) => void;
}

function stroke(ctx: CanvasRenderingContext2D, line: FakerLine, color: string, w: number, h: number) {
  const p = line.points;
  if (p.length < 2) return;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(3, w * 0.011);
  ctx.beginPath();
  ctx.moveTo((p[0] / fakerGrid) * w, (p[1] / fakerGrid) * h);
  if (p.length === 2) ctx.lineTo((p[0] / fakerGrid) * w + 0.01, (p[1] / fakerGrid) * h);
  for (let i = 2; i < p.length; i += 2) ctx.lineTo((p[i] / fakerGrid) * w, (p[i + 1] / fakerGrid) * h);
  ctx.stroke();
}

/** The shared drawing, 4:3. On your turn it takes one line: finger down, draw, finger up. */
export function FakerBoard({ lines, live, colorOf, label, pen, timeUp, onInk, onLift }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const data = useRef({ lines, live, colorOf });
  data.current = { lines, live, colorOf };
  /** This device’s line on this turn: drawn here at once, not when the server echoes it. */
  const mine = useRef<{ turn: number; points: number[]; sent: number; done: boolean } | null>(null);
  const penRef = useRef(pen);
  penRef.current = pen;
  const send = useRef({ onInk, onLift });
  send.current = { onInk, onLift };
  const paint = useRef<() => void>(() => {});
  const liftNow = useRef<() => void>(() => {});

  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext("2d")!;
    let frame = 0;
    function redraw() {
      frame = 0;
      const w = el.width;
      const h = el.height;
      ctx.fillStyle = fakerPaper;
      ctx.fillRect(0, 0, w, h);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const { lines: done, live: now, colorOf: color } = data.current;
      for (const line of done) stroke(ctx, line, color(line.by), w, h);
      const local = mine.current;
      const p = penRef.current;
      // Your own line stays as you drew it until the turn moves on and it comes back as a finished line.
      if (local && p && p.turn === local.turn) stroke(ctx, { by: p.me, points: local.points }, color(p.me), w, h);
      else if (now) stroke(ctx, now, color(now.by), w, h);
    }
    paint.current = () => {
      if (!frame) frame = requestAnimationFrame(redraw);
    };
    const observer = new ResizeObserver(() => {
      const rect = el.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      el.width = Math.max(1, Math.round(rect.width * dpr));
      el.height = Math.max(1, Math.round(rect.height * dpr));
      redraw();
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => paint.current(), [lines, live, colorOf]);

  useEffect(() => {
    const el = canvas.current!;
    let timer: number | undefined;

    const flush = () => {
      window.clearTimeout(timer);
      timer = undefined;
      const local = mine.current;
      if (!local) return;
      while (local.sent < local.points.length) {
        const chunk = local.points.slice(local.sent, local.sent + fakerMaxChunk);
        local.sent += chunk.length;
        send.current.onInk(local.turn, chunk);
      }
    };
    const lift = () => {
      const local = mine.current;
      if (!local || local.done) return;
      flush();
      local.done = true;
      send.current.onLift(local.turn);
      paint.current();
    };
    liftNow.current = lift;
    const at = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * fakerGrid);
      const y = Math.round(Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) * fakerGrid);
      return [x, y];
    };
    const down = (e: PointerEvent) => {
      const p = penRef.current;
      if (!p || (mine.current && mine.current.turn === p.turn)) return;
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      mine.current = { turn: p.turn, points: at(e), sent: 0, done: false };
      flush();
      paint.current();
    };
    const move = (e: PointerEvent) => {
      const local = mine.current;
      if (!local || local.done) return;
      e.preventDefault();
      for (const ev of e.getCoalescedEvents?.() ?? [e]) {
        const [x, y] = at(ev);
        const n = local.points.length;
        if (Math.hypot(x - local.points[n - 2], y - local.points[n - 1]) < minGap) continue;
        local.points.push(x, y);
        if (local.points.length >= fakerMaxLine) return lift();
      }
      timer ??= window.setTimeout(flush, sendEvery);
      paint.current();
    };
    const up = () => {
      const local = mine.current;
      if (local && !local.done) lift();
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    return () => {
      window.clearTimeout(timer);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
  }, []);

  // Time’s up mid-line: hand in what’s there.
  useEffect(() => {
    if (timeUp) liftNow.current();
  }, [timeUp]);

  const open = pen !== null && !(mine.current && mine.current.turn === pen.turn);
  return <canvas ref={canvas} className={`faker-canvas${open ? " faker-canvas-open" : ""}`} role="img" aria-label={label} />;
}
