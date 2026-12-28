/** Closed lines from a field of heights (marching squares), and how they are drawn. */
import type { Pen } from "./math.ts";

/** x0, y0, x1, y1, ... of a closed line. */
export type Ring = Float32Array;
export type Box = [left: number, top: number, right: number, bottom: number];
/** A field of `nx` by `ny` heights, `step` apart, the first at x, y. */
export type Grid = { x: number; y: number; step: number; nx: number; ny: number };

/** Takes the corners of the grid out of a closed line. */
function soften(p: ArrayLike<number>): Ring {
  const n = p.length, out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = (p[(i - 2 + n) % n] + 2 * p[i] + p[(i + 2) % n]) / 4;
  return out;
}

/** For each side of a square with these corners high, [from, to]. Sides: 0 top, 1 left, 2 right, 3 bottom. The high side is on the left. */
const WAYS: Record<number, [number, number][]> = {
  1: [[1, 0]], 2: [[0, 2]], 3: [[1, 2]], 4: [[2, 3]], 6: [[0, 3]], 7: [[1, 3]], 8: [[3, 1]],
  9: [[3, 0]], 11: [[3, 2]], 12: [[2, 1]], 13: [[2, 0]], 14: [[0, 1]],
};
let next = new Int32Array(0); // kept between calls: it is as large as the land

/** The lines where `f` crosses `v`. The rim of `f` must be low. */
export function rings(f: Float32Array, v: number, grid: Grid, i0 = 0, j0 = 0, i1 = grid.nx - 1, j1 = grid.ny - 1): Ring[] {
  const { nx, ny, step } = grid, N = nx * ny, starts: number[] = [];
  if (next.length !== 2 * N) next = new Int32Array(2 * N).fill(-1);
  for (let j = j0; j < j1; j++) {
    for (let i = i0; i < i1; i++) {
      const n = j * nx + i, corners = +(f[n] >= v) | (+(f[n + 1] >= v) << 1) | (+(f[n + nx + 1] >= v) << 2) | (+(f[n + nx] >= v) << 3);
      if (corners === 0 || corners === 15) continue;
      const side = [n, N + n, N + n + 1, n + nx];
      let ways = WAYS[corners];
      if (!ways) {
        const high = f[n] + f[n + 1] + f[n + nx] + f[n + nx + 1] >= 4 * v;
        ways = corners === 5 ? (high ? [[2, 0], [1, 3]] : [[1, 0], [2, 3]]) : high ? [[0, 1], [3, 2]] : [[0, 2], [3, 1]];
      }
      for (const [a, b] of ways) { next[side[a]] = side[b]; starts.push(side[a]); }
    }
  }
  const out: Ring[] = [];
  const point = (edge: number, p: number[]) => {
    const n = edge < N ? edge : edge - N, i = n % nx, j = (n / nx) | 0, over = edge < N ? n + 1 : n + nx, t = (v - f[n]) / (f[over] - f[n]);
    p.push(grid.x + (edge < N ? i + t : i) * step, grid.y + (edge < N ? j : j + t) * step);
  };
  for (const start of starts) {
    if (next[start] < 0) continue;
    const p: number[] = [];
    let edge = start;
    while (edge >= 0 && next[edge] >= 0) { point(edge, p); const to = next[edge]; next[edge] = -1; edge = to; }
    if (p.length >= 8) out.push(soften(soften(p)));
  }
  for (const start of starts) next[start] = -1;
  return out;
}

export function boxOf(p: ArrayLike<number>): Box {
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
  for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); }
  return [a, b, c, d];
}
export function isInside(p: Ring, x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
    if (p[i + 1] > y !== p[j + 1] > y && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) inside = !inside;
  return inside;
}

/** A closed line, smooth through the middle of each step. */
export function trace(path: Path2D, p: ArrayLike<number>): void {
  const n = p.length;
  path.moveTo((p[n - 2] + p[0]) / 2, (p[n - 1] + p[1]) / 2);
  for (let i = 0; i < n; i += 2) { const j = (i + 2) % n; path.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[j]) / 2, (p[i + 1] + p[j + 1]) / 2); }
  path.closePath();
}
/** The side of a step that looks one way, as a sliver along the line: widest where it faces `way`, gone where it turns
 * away. width > 0 lies outside the step, width < 0 inside. */
export function sliver(path: Path2D, p: ArrayLike<number>, way: [number, number], width: number): void {
  const n = p.length / 2, run: number[][] = [];
  const end = () => {
    if (run.length > 2) {
      run.forEach((q, i) => (i ? path.lineTo(q[0], q[1]) : path.moveTo(q[0], q[1])));
      for (let i = run.length - 1; i >= 0; i--) path.lineTo(run[i][2], run[i][3]);
      path.closePath();
    }
    run.length = 0;
  };
  const facing = (i: number) => { const a = ((i - 1 + n) % n) * 2, b = ((i + 2) % n) * 2, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; };
  // starts where nothing shows, so that a sliver is never cut in two
  let first = 0;
  for (let i = 0; i < n; i++) { const [a, b] = facing(i); if (a * way[0] + b * way[1] <= 0) { first = i; break; } }
  for (let m = 0; m <= n; m++) {
    const i = (first + m) % n, j = (i + 1) % n, [a, b] = facing(i), k = a * way[0] + b * way[1];
    if (k <= 0.02) { end(); continue; }
    const x = (p[i * 2] + p[j * 2]) / 2, y = (p[i * 2 + 1] + p[j * 2 + 1]) / 2, e = Math.min(1, k * 1.25) * width;
    run.push([x, y, x + a * e, y + b * e]);
  }
  end();
}

/** Loose pieces of the line where `f` crosses `v`, to stroke and never to fill. `f` is `w` wide, its points `step` apart. */
export function strokeLevel(c: Pen, f: Float32Array, w: number, h: number, step: number, v: number): void {
  c.beginPath();
  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      const n = y * w + x, a = f[n], b = f[n + 1], q = f[n + w + 1], d = f[n + w], ends: number[] = [];
      if (a < v !== b < v) ends.push(x + (v - a) / (b - a), y);
      if (b < v !== q < v) ends.push(x + 1, y + (v - b) / (q - b));
      if (d < v !== q < v) ends.push(x + (v - d) / (q - d), y + 1);
      if (a < v !== d < v) ends.push(x, y + (v - a) / (d - a));
      for (let i = 0; i + 3 < ends.length; i += 4) { c.moveTo(ends[i] * step, ends[i + 1] * step); c.lineTo(ends[i + 2] * step, ends[i + 3] * step); }
    }
  }
  c.stroke();
}
