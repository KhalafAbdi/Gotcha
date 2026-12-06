import { useEffect, useRef } from "react";
import type { DrawOp, Stroke } from "../../shared/sketch.ts";
import type { Board } from "./board";

export const paper = "#FFFDF7";

interface Props {
  board: Board;
  label: string;
  pen?: { color: string; size: number } | null;
  onDraw?: (op: DrawOp) => void;
}

function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke, from: number, w: number, h: number) {
  const p = stroke.points;
  ctx.strokeStyle = stroke.color;
  ctx.lineWidth = stroke.size * w;
  ctx.beginPath();
  ctx.moveTo(p[from] * w, p[from + 1] * h);
  if (p.length - from <= 2) ctx.lineTo(p[from] * w + 0.01, p[from + 1] * h);
  for (let i = from + 2; i < p.length; i += 2) ctx.lineTo(p[i] * w, p[i + 1] * h);
  ctx.stroke();
}

/** A 4:3 sheet of paper. Read-only on the big screen, a drawing pad with `pen` on the drawer's phone. */
export function SketchCanvas({ board, label, pen, onDraw }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const penRef = useRef(pen);
  penRef.current = pen;
  const drawRef = useRef(onDraw);
  drawRef.current = onDraw;

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const size = () => [canvas.width, canvas.height] as const;

    function redraw() {
      const [w, h] = size();
      ctx.fillStyle = paper;
      ctx.fillRect(0, 0, w, h);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const stroke of board.strokes) drawStroke(ctx, stroke, 0, w, h);
    }

    const observer = new ResizeObserver(() => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      redraw();
    });
    observer.observe(canvas);

    const off = board.subscribe((change) => {
      if (change.kind === "full") return redraw();
      const [w, h] = size();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      drawStroke(ctx, change.stroke, change.from, w, h);
    });
    return () => {
      observer.disconnect();
      off();
    };
  }, [board]);

  useEffect(() => {
    const canvas = ref.current!;
    let current: string | null = null;
    let pending: number[] = [];
    let flushTimer: number | undefined;

    const point = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
    };
    const flush = () => {
      window.clearTimeout(flushTimer);
      flushTimer = undefined;
      if (current && pending.length) drawRef.current?.({ op: "points", id: current, points: pending });
      pending = [];
    };
    const down = (e: PointerEvent) => {
      const p = penRef.current;
      if (!p || !drawRef.current) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      current = Math.random().toString(36).slice(2, 10);
      const op: DrawOp = { op: "start", stroke: { id: current, color: p.color, size: p.size, points: point(e) } };
      board.apply(board.turnId, op);
      drawRef.current(op);
    };
    const move = (e: PointerEvent) => {
      if (!current) return;
      const events = e.getCoalescedEvents?.() ?? [e];
      const points = events.flatMap(point);
      board.apply(board.turnId, { op: "points", id: current, points });
      pending.push(...points);
      flushTimer ??= window.setTimeout(flush, 40);
    };
    const up = () => {
      flush();
      current = null;
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    return () => {
      flush();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
    };
  }, [board]);

  return <canvas ref={ref} className={pen ? "paper paper-pad" : "paper"} aria-label={label} role="img" />;
}
