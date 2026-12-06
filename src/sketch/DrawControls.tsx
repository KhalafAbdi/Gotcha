import { useState } from "react";
import type { SketchView } from "../../shared/sketch.ts";
import { GameIcon } from "../components/GameIcon";
import type { useRoom } from "../net";
import { paper } from "./Canvas";

type Room = ReturnType<typeof useRoom>;

const inks = [
  ["#13111C", "Black"], ["#8A8599", "Grey"], ["#8B5A2B", "Brown"], ["#E5383B", "Red"],
  ["#FF4FA3", "Pink"], ["#FF8A3D", "Orange"], ["#FFD23F", "Yellow"], ["#C6F432", "Lime"],
  ["#2DB563", "Green"], ["#4CC9F0", "Sky blue"], ["#3A5BD9", "Blue"], ["#9B6BFF", "Violet"],
] as const;

const sizes = [
  [0.008, "Thin"],
  [0.018, "Medium"],
  [0.04, "Thick"],
] as const;

export function usePen() {
  const [color, setColor] = useState<string>(inks[0][0]);
  const [size, setSize] = useState<number>(sizes[1][0]);
  const erasing = color === paper;
  return { color, setColor, size, setSize, erasing, pen: { color, size: erasing ? 0.06 : size } };
}

type Pen = ReturnType<typeof usePen>;

export function Inks({ pen }: { pen: Pen }) {
  return (
    <div className="inks" role="group" aria-label="Colours">
      {inks.map(([hex, name]) => (
        <button key={hex} type="button" className="ink" aria-label={name} aria-pressed={pen.color === hex} style={{ background: hex }} onClick={() => pen.setColor(hex)} />
      ))}
    </div>
  );
}

export function Tools({ pen, room }: { pen: Pen; room: Room }) {
  const step = (op: "undo" | "clear") => {
    room.board.apply(room.board.turnId, { op });
    room.send({ t: "draw", op: { op } });
  };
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
            if (pen.erasing) pen.setColor(inks[0][0]);
          }}
        >
          <span className="tool-dot" style={{ width: 6 + value * 400, height: 6 + value * 400 }} />
        </button>
      ))}
      <button type="button" className="tool" aria-label="Eraser" aria-pressed={pen.erasing} onClick={() => pen.setColor(paper)}>
        <GameIcon path="M7 21h10M5 15l9-9 5 5-9 9H8l-3-3a1.4 1.4 0 0 1 0-2z" size={20} />
      </button>
      <button type="button" className="tool" aria-label="Undo" onClick={() => step("undo")}>
        <GameIcon path="M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3" size={20} />
      </button>
      <button type="button" className="tool tool-text" onClick={() => step("clear")}>
        Clear
      </button>
    </div>
  );
}

export function WordChoices({ room, game }: { room: Room; game: SketchView }) {
  return (
    <div className="choices">
      {(game.choices ?? []).map((word, i) => (
        <button key={word} type="button" className="btn btn-chalk btn-lg choice" onClick={() => room.send({ t: "choose", index: i })}>
          {word}
        </button>
      ))}
    </div>
  );
}
