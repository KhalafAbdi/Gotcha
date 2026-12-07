/** Pair’s 16 symbols, by number: plain things you can shout out loud. Filled ones use `fill`, line ones `stroke`. */
export interface PairArt {
  name: string;
  color: string;
  line: boolean;
  /** SVG content in a 24 × 24 box. */
  d: string[];
  circles?: [number, number, number][];
}

export const pairArt: PairArt[] = [
  { name: "Sun", color: "var(--yellow)", line: false, d: ["M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1"], circles: [[12, 12, 5]] },
  { name: "Moon", color: "var(--violet)", line: false, d: ["M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z"] },
  { name: "Star", color: "var(--yellow)", line: false, d: ["M12 2l3 6.5 7 .8-5.2 4.8 1.5 7L12 17.6 5.7 21.1l1.5-7L2 9.3l7-.8z"] },
  { name: "Heart", color: "var(--pink)", line: false, d: ["M12 21s-9-5.5-9-12a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6.5-9 12-9 12z"] },
  { name: "Bolt", color: "var(--lime)", line: false, d: ["M13 2L4 14h8l-1 8 9-12h-8z"] },
  { name: "Drop", color: "var(--sky)", line: false, d: ["M12 2s7 8 7 13a7 7 0 0 1-14 0c0-5 7-13 7-13z"] },
  { name: "Key", color: "var(--orange)", line: true, d: ["M12 12h10M18 12v4M21 12v3"], circles: [[7.5, 12, 4.5]] },
  { name: "Fish", color: "var(--sky)", line: false, d: ["M2 12c4-6.5 11-6.5 15 0-4 6.5-11 6.5-15 0zM16 12l6-5v10z"] },
  { name: "House", color: "var(--orange)", line: false, d: ["M3 11l9-8 9 8v10h-6v-6H9v6H3z"] },
  { name: "Cloud", color: "var(--text)", line: false, d: ["M7 19a5 5 0 0 1-.6-10A6.5 6.5 0 0 1 19 9.5 4.8 4.8 0 0 1 18 19z"] },
  { name: "Flag", color: "var(--pink)", line: false, d: ["M5 22V3h14l-3 5 3 5H7v9z"] },
  { name: "Crown", color: "var(--yellow)", line: false, d: ["M2 19l1.5-12 5 5L12 4l3.5 8 5-5L22 19z"] },
  { name: "Leaf", color: "var(--lime)", line: false, d: ["M4 20C4 10 10 3 21 3c0 11-7 17-17 17z"] },
  { name: "Bell", color: "var(--orange)", line: false, d: ["M6 16v-5a6 6 0 0 1 12 0v5l2 3H4z"], circles: [[12, 21, 2]] },
  { name: "Eye", color: "var(--violet)", line: true, d: ["M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"], circles: [[12, 12, 3]] },
  { name: "Anchor", color: "var(--sky)", line: true, d: ["M12 7.5V21M5 13a7 7 0 0 0 14 0M8 11h8"], circles: [[12, 5, 2.5]] },
];
