import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { bands } from "../../../shared/play/dial.ts";

const R = 100;

function point(v: number, r: number): [number, number] {
  const a = Math.PI - (Math.max(0, Math.min(100, v)) / 100) * Math.PI;
  return [r * Math.cos(a), -r * Math.sin(a)];
}

function wedge(from: number, to: number, r: number): string {
  const [x1, y1] = point(from, r);
  const [x2, y2] = point(to, r);
  return `M0 0 L${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
}

interface Props {
  needle: number;
  /** Where the target is, for those who may see it. */
  target: number | null;
  /** The bands just came out: animate them in. */
  revealed: boolean;
  needleColor: string;
  /** Turning the dial: the needle follows the pointer. */
  onTurn?: (value: number, done: boolean) => void;
  dragging: boolean;
  label: string;
}

/** The half-circle dial: target bands when you may see them, the needle on top. */
export function DialFace({ needle, target, revealed, needleColor, onTurn, dragging, label }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const held = useRef(false);

  function valueAt(e: PointerEvent<SVGSVGElement>): number {
    const el = svg.current!;
    const m = el.getScreenCTM();
    if (!m) return needle;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    if (p.y > 0) return p.x < 0 ? 0 : 100;
    const a = Math.atan2(-p.y, p.x);
    return Math.round(((Math.PI - a) / Math.PI) * 1000) / 10;
  }

  const handlers = onTurn
    ? {
        onPointerDown: (e: PointerEvent<SVGSVGElement>) => {
          held.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          onTurn(valueAt(e), false);
        },
        onPointerMove: (e: PointerEvent<SVGSVGElement>) => {
          if (held.current) onTurn(valueAt(e), false);
        },
        onPointerUp: (e: PointerEvent<SVGSVGElement>) => {
          if (!held.current) return;
          held.current = false;
          onTurn(valueAt(e), true);
        },
        onPointerCancel: () => {
          held.current = false;
        },
        onKeyDown: (e: KeyboardEvent<SVGSVGElement>) => {
          const step = e.shiftKey ? 5 : 1;
          const by = e.key === "ArrowLeft" || e.key === "ArrowDown" ? -step : e.key === "ArrowRight" || e.key === "ArrowUp" ? step : 0;
          if (!by) return;
          e.preventDefault();
          onTurn(Math.max(0, Math.min(100, Math.round(needle + by))), true);
        },
      }
    : {};

  const ticks = Array.from({ length: 21 }, (_, i) => i * 5);
  const bandList = target === null ? [] : [
    { half: bands.edge, cls: "dial-band-2" },
    { half: bands.near, cls: "dial-band-3" },
    { half: bands.bullseye, cls: "dial-band-4" },
  ];
  const labels = target === null ? [] : [
    { at: target - 8.5, n: 2 },
    { at: target - 4.5, n: 3 },
    { at: target, n: 4 },
    { at: target + 4.5, n: 3 },
    { at: target + 8.5, n: 2 },
  ].filter((l) => l.at >= 1 && l.at <= 99);

  return (
    <svg
      ref={svg}
      className={`dial-svg${onTurn ? " dial-svg-live" : ""}`}
      viewBox="-110 -110 220 122"
      role={onTurn ? "slider" : "img"}
      tabIndex={onTurn ? 0 : undefined}
      aria-label={label}
      aria-valuemin={onTurn ? 0 : undefined}
      aria-valuemax={onTurn ? 100 : undefined}
      aria-valuenow={onTurn ? Math.round(needle) : undefined}
      {...handlers}
    >
      <defs>
        <clipPath id="dial-clip">
          <path d={wedge(0, 100, R)} />
        </clipPath>
      </defs>
      <path d={wedge(0, 100, R + 6)} className="dial-rim" />
      <path d={wedge(0, 100, R)} className="dial-plate" />
      <g clipPath="url(#dial-clip)" className={revealed ? "dial-bands dial-bands-in" : "dial-bands"}>
        {bandList.map((b) => (
          <path key={b.cls} d={wedge(target! - b.half, target! + b.half, R)} className={b.cls} />
        ))}
        {labels.map((l) => {
          const [x, y] = point(l.at, R * 0.86);
          return (
            <text key={l.at} x={x} y={y} className="dial-band-label" textAnchor="middle" dominantBaseline="central">
              {l.n}
            </text>
          );
        })}
      </g>
      {ticks.map((v) => {
        const [x1, y1] = point(v, R - (v % 25 === 0 ? 9 : 5));
        const [x2, y2] = point(v, R);
        return <line key={v} x1={x1} y1={y1} x2={x2} y2={y2} className="dial-tick" />;
      })}
      <g className={dragging ? "dial-needle" : "dial-needle dial-needle-ease"} style={{ transform: `rotate(${(needle - 50) * 1.8}deg)` }}>
        <line x1={0} y1={0} x2={0} y2={-R + 12} className="dial-needle-line" />
        <circle cx={0} cy={-R + 12} r={5.5} fill={needleColor} className="dial-needle-knob" />
      </g>
      <circle cx={0} cy={0} r={8} className="dial-hub" />
    </svg>
  );
}
