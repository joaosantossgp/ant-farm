import { useId } from "react";

import type { State } from "@/lib/projects";

/** How strong the light of the hill is, from its mouth out. */
const LIGHT = { waits: [0.95, 0.4], failed: [0.8, 0.34], runs: [0.5, 0.21], quiet: null };
const COLOR = { waits: "text-need", failed: "text-ember", runs: "text-hot", quiet: "" };
const RINGS = [1, 0.84, 0.69, 0.55, 0.42, 0.3];

/** One line of the hill, around its mouth: a circle pulled out of true, the same for the same project. */
function ring(radius: number, turn: number): string {
  const points = Array.from({ length: 30 }, (_, place) => {
    const angle = (place / 30) * 2 * Math.PI;
    const far = radius * (1 + 0.12 * Math.sin(angle * 2 + turn) + 0.075 * Math.sin(angle * 3 + turn * 2.4) + 0.03 * Math.sin(angle * 5 + turn * 1.3));
    return `${(48 + Math.cos(angle) * far).toFixed(1)} ${(40 + Math.sin(angle) * far * 0.92).toFixed(1)}`;
  });
  return `M${points.join("L")}Z`;
}

/** A project as a small hill from above: larger with more running, lit by its state. */
export function Hill({ state, running, seed }: { state: State; running: number; seed: number }) {
  const id = useId(), light = LIGHT[state], size = { waits: 78, failed: 70, runs: 42 + 9 * Math.min(running, 5), quiet: 28 + ((seed * 7) % 5) * 2 }[state];
  const radius = 13 + size * 0.27, turn = (seed * 2.399) % (2 * Math.PI); // the golden angle: neighbors never look the same
  return (
    <svg viewBox="0 0 96 80" aria-hidden="true" fill="none" strokeWidth="0.9" className={`h-[80px] w-[96px] shrink-0 ${COLOR[state]}`}>
      {light ? (
        <>
          <radialGradient id={id}>
            <stop offset="0" stopColor="currentColor" stopOpacity={light[0]} /><stop offset="0.45" stopColor="currentColor" stopOpacity={light[1]} /><stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </radialGradient>
          <path d={ring(radius, turn)} fill={`url(#${id})`} />
        </>
      ) : null}
      <g className="stroke-line">
        {RINGS.map((part, place) => <path key={part} d={ring(radius * part, turn)} opacity={0.25 + place * 0.1} />)}
        <ellipse cx="48" cy="40" rx={2.6 + size * 0.055} ry={2 + size * 0.042} transform="rotate(17 48 40)" className={light ? "fill-current" : "fill-cave"} />
      </g>
    </svg>
  );
}
