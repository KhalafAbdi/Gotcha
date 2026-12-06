import { applyDraw, type DrawOp, type Stroke } from "../../shared/sketch.ts";

export type BoardChange = { kind: "full" } | { kind: "segment"; stroke: Stroke; from: number };

/** The current turn's drawing, outside React so a stroke never re-renders the page. */
export class Board {
  turnId = -1;
  strokes: Stroke[] = [];
  private listeners = new Set<(change: BoardChange) => void>();

  subscribe(listener: (change: BoardChange) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(change: BoardChange) {
    for (const listener of this.listeners) listener(change);
  }

  setTurn(turnId: number) {
    if (turnId === this.turnId) return;
    this.turnId = turnId;
    this.strokes = [];
    this.emit({ kind: "full" });
  }

  reset(turnId: number, strokes: Stroke[]) {
    this.turnId = turnId;
    this.strokes = strokes.map((s) => ({ ...s, points: s.points.slice() }));
    this.emit({ kind: "full" });
  }

  apply(turnId: number, op: DrawOp) {
    if (turnId !== this.turnId) return;
    const before = op.op === "points" ? (this.strokes.find((s) => s.id === op.id)?.points.length ?? 0) : 0;
    if (!applyDraw(this.strokes, op)) return;
    if (op.op === "start") this.emit({ kind: "segment", stroke: this.strokes[this.strokes.length - 1], from: 0 });
    else if (op.op === "points") {
      const stroke = this.strokes.find((s) => s.id === op.id)!;
      this.emit({ kind: "segment", stroke, from: Math.max(0, before - 2) });
    } else this.emit({ kind: "full" });
  }
}
