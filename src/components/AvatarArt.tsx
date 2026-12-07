import type { CSSProperties, ReactNode } from "react";
import type { AvatarParts } from "../../shared/avatar.ts";

/** Names for each part’s options, in order, for the editor and screen readers. */
export const avatarNames = {
  color: ["Sky", "Orange", "Lime", "Pink", "Yellow", "Violet", "Mint", "Coral", "Blue", "Chalk"],
  shape: ["Round", "Square", "Flower", "Hex", "Ghost", "Egg"],
  eyes: ["Dots", "Big", "Happy", "Sleepy", "Wink", "One eye", "Dazed", "Shades"],
  mouth: ["Smile", "Grin", "Oh", "Flat", "Tongue", "Teeth", "Cat", "Smirk"],
  top: ["None", "Antenna", "Sprout", "Horns", "Crown", "Bow", "Cap", "Spikes"],
  extra: ["None", "Blush", "Freckles", "Glasses", "Moustache", "Plaster"],
};

const ink = "#13111c";
const line = { stroke: ink, strokeWidth: 3.4, strokeLinecap: "round" as const, fill: "none" };

const flower = (() => {
  let d = "";
  for (let i = 0; i <= 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    const r = 24.5 + 2.6 * Math.cos(8 * a);
    d += `${i ? "L" : "M"}${(32 + r * Math.cos(a)).toFixed(2)} ${(36 + r * Math.sin(a)).toFixed(2)}`;
  }
  return d + "Z";
})();
const hex = Array.from({ length: 6 }, (_, i) => {
  const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
  return `${(32 + 26 * Math.cos(a)).toFixed(2)},${(36 + 26 * Math.sin(a)).toFixed(2)}`;
}).join(" ");

const shapes: ((c: string) => ReactNode)[] = [
  (c) => <circle cx="32" cy="36" r="26" fill={c} />,
  (c) => <rect x="6" y="10" width="52" height="52" rx="16" fill={c} />,
  (c) => <path d={flower} fill={c} />,
  (c) => <polygon points={hex} fill={c} stroke={c} strokeWidth="5" strokeLinejoin="round" />,
  (c) => <path d="M6 36a26 26 0 0 1 52 0v26l-6.5-5-6.5 5-6.5-5-6.5 5-6.5-5-6.5 5-6.5-5L6 62z" fill={c} />,
  (c) => <ellipse cx="32" cy="37" rx="24" ry="26" fill={c} />,
];

const eyes: ReactNode[] = [
  <><circle cx="23" cy="33" r="3.6" fill={ink} /><circle cx="41" cy="33" r="3.6" fill={ink} /></>,
  <><circle cx="23" cy="32" r="7" fill="#fff" /><circle cx="41" cy="32" r="7" fill="#fff" /><circle cx="24.5" cy="33" r="3.6" fill={ink} /><circle cx="42.5" cy="33" r="3.6" fill={ink} /></>,
  <path d="M18 35q5-7 10 0M36 35q5-7 10 0" {...line} />,
  <path d="M18 33h10M36 33h10" {...line} />,
  <><circle cx="23" cy="33" r="3.6" fill={ink} /><path d="M36 34q5-6 10 0" {...line} /></>,
  <><circle cx="32" cy="31" r="10" fill="#fff" /><circle cx="33.5" cy="32" r="5" fill={ink} /></>,
  <path d="M19 29l8 8M27 29l-8 8M37 29l8 8M45 29l-8 8" {...line} />,
  <><rect x="14" y="27" width="16" height="10" rx="4" fill={ink} /><rect x="34" y="27" width="16" height="10" rx="4" fill={ink} /><path d="M30 30h4" {...line} /></>,
];

const mouths: ReactNode[] = [
  <path d="M25 45q7 7 14 0" {...line} />,
  <path d="M23 43h18q0 10-9 10t-9-10z" fill={ink} />,
  <circle cx="32" cy="47" r="4" fill={ink} />,
  <path d="M26 47h12" {...line} />,
  <><path d="M25 44q7 6 14 0" {...line} /><path d="M29 47.5h6v3a3 3 0 0 1-6 0z" fill="#FF4FA3" /></>,
  <><rect x="23" y="42" width="18" height="10" rx="4" fill={ink} /><rect x="26" y="42" width="12" height="4" fill="#fff" /></>,
  <path d="M24 45q4 4 8 0q4 4 8 0" {...line} />,
  <path d="M26 48q8 2 13-5" {...line} />,
];

const tops: ReactNode[] = [
  null,
  <><path d="M32 11V4" {...line} /><circle cx="32" cy="4" r="3.6" fill={ink} /></>,
  <><path d="M32 12V6" {...line} /><path d="M32 7c-7 1-10-3-10-6 6 0 9 2 10 6zM32 7c6 0 9-3 9-6-6 0-9 2-9 6z" fill="#3DDC97" stroke={ink} strokeWidth="2" /></>,
  <path d="M14 20L12 4l11 9zM50 20l2-16-11 9z" fill={ink} />,
  <path d="M19 15l2-12 5.5 6L32 1l5.5 8L43 3l2 12z" fill="#FFD23F" stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />,
  <><path d="M42 13l-9-7v14zM42 13l9-7v14z" fill="#FF4FA3" stroke={ink} strokeWidth="2" strokeLinejoin="round" /><circle cx="42" cy="13" r="3" fill={ink} /></>,
  <><path d="M8 21a24 16 0 0 1 48 0z" fill={ink} /><path d="M40 17h19a2.5 2.5 0 0 1 0 5H40z" fill={ink} /></>,
  <path d="M21 15l3-12 4 8 4-10 4 10 4-8 3 12z" fill={ink} />,
];
const cap = 6;

function extra(n: number, color: string): ReactNode {
  const pinkish = color === "#FF4FA3" || color === "#FF6B6B";
  switch (n) {
    case 1:
      return <><ellipse cx="16" cy="43" rx="4.5" ry="3" fill={pinkish ? "#fff" : "#FF4FA3"} opacity=".7" /><ellipse cx="48" cy="43" rx="4.5" ry="3" fill={pinkish ? "#fff" : "#FF4FA3"} opacity=".7" /></>;
    case 2:
      return <g fill={ink} opacity=".55"><circle cx="15" cy="41" r="1.3" /><circle cx="19" cy="43" r="1.3" /><circle cx="16" cy="45.5" r="1.3" /><circle cx="49" cy="41" r="1.3" /><circle cx="45" cy="43" r="1.3" /><circle cx="48" cy="45.5" r="1.3" /></g>;
    case 3:
      return <><circle cx="23" cy="33" r="8" stroke={ink} strokeWidth="2.6" fill="none" /><circle cx="41" cy="33" r="8" stroke={ink} strokeWidth="2.6" fill="none" /><path d="M31 33h2" stroke={ink} strokeWidth="2.6" /></>;
    case 4:
      return <path d="M21 43q5-5 11-1q6-4 11 1q-5 3-11 0q-6 3-11 0z" fill={ink} />;
    case 5:
      return <g transform="rotate(-30 46 44)"><rect x="39" y="41" width="14" height="6" rx="2" fill="#fff" stroke={ink} strokeWidth="1.6" /><path d="M46 42v4" stroke={ink} strokeWidth="1.4" /></g>;
    default:
      return null;
  }
}

/** A creature, drawn. A cap sits on the head, so it goes over the face; other tops go behind it. */
export function AvatarArt({ avatar, color, size, className, style, label }: { avatar: AvatarParts; color: string; size?: number; className?: string; style?: CSSProperties; label?: string }) {
  const top = tops[avatar.top] ?? null;
  return (
    <svg
      className={className}
      style={style}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {avatar.top === cap ? null : top}
      {(shapes[avatar.shape] ?? shapes[0])(color)}
      {extra(avatar.extra, color)}
      {eyes[avatar.eyes] ?? eyes[0]}
      {mouths[avatar.mouth] ?? mouths[0]}
      {avatar.top === cap ? top : null}
    </svg>
  );
}
