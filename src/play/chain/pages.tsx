import { useEffect, useMemo, useState } from "react";
import type { ChainPageView, ChainStroke } from "../../../shared/play/chain.ts";
import { maxChainNumbers, maxChainStrokes } from "../../../shared/play/chain.ts";
import type { Stroke } from "../../../shared/sketch.ts";
import { GameIcon } from "../../components/GameIcon";
import { paper, SketchCanvas } from "../../sketch/Canvas";
import { Board } from "../../sketch/board";
import { usePen } from "../../sketch/DrawControls";

/** A drawing pad of its own: strokes stay on this device until they’re handed in. */
export function useDrawBoard(): Board {
  return useMemo(() => {
    const board = new Board();
    board.setTurn(0);
    return board;
  }, []);
}

/** A finished drawing, read-only. */
export function Drawing({ strokes, label }: { strokes: ChainStroke[]; label: string }) {
  const board = useMemo(() => {
    const b = new Board();
    b.reset(0, toStrokes(strokes));
    return b;
  }, [strokes]);
  return <SketchCanvas board={board} label={label} />;
}

function toStrokes(strokes: ChainStroke[]): Stroke[] {
  return strokes.map((s, i) => ({ id: `s${i}`, color: s.color, size: s.size, points: s.points }));
}

const r3 = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 1000) / 1000;

/** Rounds to three decimals and drops points closer than `gap`, until the drawing is small enough to send. */
export function packStrokes(strokes: Stroke[]): ChainStroke[] {
  const kept = strokes.filter((s) => s.points.length >= 2).slice(-maxChainStrokes);
  for (let gap = 0.002; ; gap *= 2) {
    let numbers = 0;
    const out = kept.map((s) => {
      const p = s.points;
      const points = [r3(p[0]), r3(p[1])];
      for (let i = 2; i < p.length; i += 2) {
        const x = r3(p[i]);
        const y = r3(p[i + 1]);
        const last = i + 2 >= p.length;
        if (!last && Math.hypot(x - points[points.length - 2], y - points[points.length - 1]) < gap) continue;
        points.push(x, y);
      }
      numbers += points.length;
      return { color: s.color, size: Math.round(s.size * 10000) / 10000, points };
    });
    if (numbers <= maxChainNumbers || gap > 0.2) return out;
  }
}

const sizes = [
  [0.008, "Thin"],
  [0.018, "Medium"],
  [0.04, "Thick"],
] as const;

/** Sketch’s tools, working on this pad instead of the room’s board. */
export function PadTools({ pen, board }: { pen: ReturnType<typeof usePen>; board: Board }) {
  return (
    <div className="tools">
      {sizes.map(([value, name]) => (
        <button
          key={value}
          type="button"
          className="tool"
          aria-label={`${name} pen`}
          aria-pressed={!pen.erasing && pen.size === value}
          onClick={() => {
            pen.setSize(value);
            if (pen.erasing) pen.setColor("#13111C");
          }}
        >
          <span className="tool-dot" style={{ width: 6 + value * 400, height: 6 + value * 400 }} />
        </button>
      ))}
      <button type="button" className="tool" aria-label="Eraser" aria-pressed={pen.erasing} onClick={() => pen.setColor(paper)}>
        <GameIcon path="M7 21h10M5 15l9-9 5 5-9 9H8l-3-3a1.4 1.4 0 0 1 0-2z" size={20} />
      </button>
      <button type="button" className="tool" aria-label="Undo" onClick={() => board.apply(board.turnId, { op: "undo" })}>
        <GameIcon path="M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3" size={20} />
      </button>
      <button type="button" className="tool tool-text" onClick={() => board.apply(board.turnId, { op: "clear" })}>
        Clear
      </button>
    </div>
  );
}

/** True once anything is on the pad. */
export function useHasInk(board: Board): boolean {
  const [has, setHas] = useState(board.strokes.length > 0);
  useEffect(() => board.subscribe(() => setHas(board.strokes.length > 0)), [board]);
  return has;
}

export type PageLabel = { who: string; verb: string };

/** “Ali wrote”, “Zoe drew”, “Sam saw”: what each page was. */
export function pageLabel(page: ChainPageView, index: number, name: (id: string) => string, me: string | null): PageLabel {
  if (!page.author) return { who: "The book", verb: "starts" };
  const who = page.author === me ? "You" : name(page.author);
  if (page.skipped) return { who, verb: "ran out of time" };
  if (page.auto) return { who, verb: "got a random line" };
  if (page.kind === "drawing") return { who, verb: "drew" };
  return { who, verb: index === 0 ? "wrote" : "saw" };
}
