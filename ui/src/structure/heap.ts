/** Files as grains, heaped on the floor of a hollow. Pure: no drawing. */
import { clamp } from "../scene/math.ts";

/** Half the width, half the height, and how far the floor is under the middle. */
export type Dome = { half: number; tall: number; floor: number };
/** `x` from the middle of the hollow, `y` up from its floor. */
export type Seat = { x: number; y: number; r: number };
const WALL = 5;

/** Lays circles one by one where they come to rest lowest, a little nearer the middle than the sides. `radii`: the largest first.
 * null: they do not fit under the roof. */
export function heap(radii: number[], { half, tall, floor }: Dome): Seat[] | null {
  const step = Math.max(2, half / 110), n = Math.floor((half * 2) / step), top = new Float32Array(n + 1), out: Seat[] = [];
  for (const r of radii) {
    const reach = Math.floor(r / step), rise = Array.from({ length: reach + 1 }, (_, d) => Math.sqrt(Math.max(0, r * r - (d * step) ** 2)));
    let best = -1, least = Infinity, height = 0;
    for (let i = reach; i <= n - reach; i++) {
      const x = i * step - half;
      let y = r;
      for (let d = -reach; d <= reach; d++) y = Math.max(y, top[i + d] + rise[Math.abs(d)]);
      const cost = y + Math.abs(x) * 0.3;
      if (cost < least && Math.hypot(x / (half - r - WALL), (y - floor) / (tall - r - WALL)) < 1) { least = cost; best = i; height = y; }
    }
    if (best < 0) return null;
    for (let d = -reach; d <= reach; d++) top[best + d] = height + rise[Math.abs(d)];
    out.push({ x: best * step - half, y: height, r });
  }
  return out;
}
/** The size of a grain: its area is the length of the file, but one is never too small to be pointed at. */
export const radiusOf = (lines: number, scale: number, dome: Dome) => clamp(Math.sqrt(lines) * scale, 3.4, dome.half * 0.2);
/** The largest scale at which all of them fit. */
export function scaleFor(lines: number[], dome: Dome, most = 6): number {
  const area = Math.PI * dome.half * dome.tall * 0.8;
  let scale = Math.min(most, Math.sqrt((area * 0.62) / (Math.PI * Math.max(1, lines.reduce((a, b) => a + b, 0)))));
  while (scale > 0.05 && !heap(lines.map((n) => radiusOf(n, scale, dome)), dome)) scale *= 0.9;
  return scale;
}
