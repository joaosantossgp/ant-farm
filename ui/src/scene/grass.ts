/** Grass on the land, seen from above: turf with a cut edge of blades, and tufts that stand on it. Runs in the helper.
 * `grow` says once where it is; `paintTurf` lies under the level lines, so the hills go on through it, `paintTufts` over them. */
import { boxOf, rings, type Box, type Grid, type Ring } from "./contours.ts";
import { clamp, soft, type Pen } from "./math.ts";
import { grassOf } from "./soils.ts";
import type { Grass, Soil } from "./types.ts";

type Hill = { x: number; y: number; size: number; soil: Soil };
/** The land while it is raised: how far each point is from its own project and from the next one, and whose it is. */
export type Field = {
  grid: Grid; near: Grid; hills: Hill[]; trails: number[][]; owner: Uint16Array; first: Float32Array; second: Float32Array;
  atX(v: number): number; atY(v: number): number; lay(lines: Ring[]): Ring[];
  /** How far a point is inside the ground of a project, less than 0 outside. */
  inside(n: number, q: number): number;
};
type Turf = { soil: Soil; step: number; blade: number; lines: Ring[]; boxes: Box[] };
type Tuft = { soil: Soil; x: number; y: number; size: number; seed: number; rank: number };
export type Cover = { turf: Turf[]; tufts: Tuft[] };

/** 0 to 1, always the same for the same numbers. */
const dice = (a: number, b: number) => { let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
/** Slow hills and hollows of 0 to 1, some `wide` across. */
function clouds(x: number, y: number, wide: number, seed: number): number {
  const u = x / wide, v = y / wide, i = Math.floor(u), j = Math.floor(v), a = soft(u - i, 0, 1), b = soft(v - j, 0, 1), at = (p: number, q: number) => dice(i + p + seed * 57, j + q);
  return (at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b;
}

/** How well grass does on each soil. */
const LUSH: Record<Soil, number> = { "terra-roxa": 0.7, cerrado: 0.6, "barro-amarelo": 0.6, massape: 0.55, "terra-preta": 0.85, areia: 0.25, varzea: 1 };

/** `covered`: whether there is turf at a place, for who lays pebbles. */
export function grow(kind: Grass, field: Field): Cover & { covered(x: number, y: number): boolean } {
  const { grid, near, hills, trails, owner, first, second, atX, atY, lay, inside } = field, { nx, ny, step } = grid, N = nx * ny;
  if (kind === "today" || !hills.length) return { turf: [], tufts: [], covered: () => false };
  // how far each point is from what the ants keep clean: the mound, more of it where more goes on, and the trails; and how far each land goes
  const clean = new Float32Array(N), lush = hills.map((h) => LUSH[h.soil] ?? 0.6), ends = hills.map((): Box => [nx, ny, 0, 0]);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const n = j * nx + i, { x, y, size } = hills[owner[n]], X = atX(grid.x + i * step), Y = atY(grid.y + j * step);
    const e = ends[owner[n]];
    e[0] = Math.min(e[0], i); e[1] = Math.min(e[1], j); e[2] = Math.max(e[2], i); e[3] = Math.max(e[3], j);
    clean[n] = Math.hypot(X - x, (Y - y - 5) * 1.15) - 25 - size * 0.48 + (clouds(X, Y, 26, 3) - 0.5) * 16;
  }
  for (const t of trails) for (let k = 0; k < t.length; k += 4) {
    const ci = Math.round((t[k] - grid.x) / step), cj = Math.round((t[k + 1] - grid.y) / step);
    for (let j = Math.max(0, cj - 6); j <= Math.min(ny - 1, cj + 6); j++) for (let i = Math.max(0, ci - 6); i <= Math.min(nx - 1, ci + 6); i++)
      clean[j * nx + i] = Math.min(clean[j * nx + i], Math.hypot(atX(grid.x + i * step) - t[k], atY(grid.y + j * step) - t[k + 1]) - 11);
  }
  // how deep in the grass each point is, less than 0 on bare earth
  const deep = new Float32Array(N).fill(-9);
  if (kind !== "little") for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const n = j * nx + i;
    if (clean[n] < -9) continue;
    const X = atX(grid.x + i * step), Y = atY(grid.y + j * step), rich = lush[owner[n]], edge = clamp(1 - (second[n] - first[n]) / 60, 0, 1);
    const spots = clouds(X, Y, 58, 11) * 0.7 + clouds(X, Y, 23, 12) * 0.3;
    // medium: a belt on both sides of a border, wide here and gone there, and islands only far from every project
    if (kind === "medium") deep[n] = Math.min(clean[n] - 4, Math.max((spots * 1.7 - 0.72 + rich * 0.3) * 30 - (second[n] - first[n]) / 2, (spots - 0.6) * 120 - Math.max(0, 85 - first[n])));
    // much: all of it, but for the clean ground and a few gaps, more of them on poor soil
    else deep[n] = Math.min(clean[n], (0.38 + rich * 0.4 - spots + edge * 0.3) * 150);
  }
  const turf: Turf[] = [], g = new Float32Array(N), steps = { little: [], medium: [0, 10], much: [0, 13, 27] }[kind];
  steps.forEach((least, s) => hills.forEach((hill, q) => {
    let [i0, j0, i1, j1] = ends[q];
    if (i0 > i1) return;
    i0 = Math.max(0, i0 - 2); j0 = Math.max(0, j0 - 2); i1 = Math.min(nx - 1, i1 + 2); j1 = Math.min(ny - 1, j1 + 2);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const n = j * nx + i; g[n] = i === i0 || i === i1 || j === j0 || j === j1 ? -9 : Math.min(deep[n] - least, inside(n, q) + 3 - s * 3); }
    const lines = lay(rings(g, 0, grid, i0, j0, i1, j1)).filter((p) => { const [a, b, c, d] = boxOf(p); return c - a + d - b > (kind === "medium" || s ? 52 : 24); });
    turf.push({ soil: hill.soil, step: s, blade: 5 + s * 1.2, lines, boxes: lines.map(boxOf) });
  }));

  const at = (x: number, y: number) => clamp(Math.round((y - grid.y) / step), 0, ny - 1) * nx + clamp(Math.round((x - grid.x) / step), 0, nx - 1);
  const tufts: Tuft[] = [], gap = { little: 12, medium: 12, much: 14 }[kind] * (near.step / 5);
  let row = 0;
  for (let Y = near.y + 20; Y < near.y + near.step * near.ny - 20; Y += gap, row++) for (let col = 0; col < (near.step * near.nx - 40) / gap; col++) {
    const roll = (k: number) => dice(col * 7 + k, row * 13 + 5), x = near.x + 20 + (col + roll(1) * 0.9 + (row % 2) / 2) * gap, y = Y + roll(2) * 0.9 * gap;
    const n = at(x, y), q = owner[n], rich = lush[q], far = second[n] - first[n];
    if (clean[n] < 6) continue;
    const stand = clouds(x, y, 34, 21), edge = clamp(1 - far / 34, 0, 1);
    const wants = kind === "little" ? edge * (0.5 + rich) * (stand > 0.42 ? 1.25 : 0.12) + (stand > 0.7 ? 0.35 * rich : 0.02)
      : kind === "medium" ? (deep[n] > 4 ? 0.34 : far < 18 ? 0.5 * (0.4 + rich) : 0.015) : deep[n] > 6 ? 0.28 + 0.4 * edge : 0.02;
    if (roll(3) > wants) continue;
    const size = (4.2 + roll(4) * 3.4) * (0.82 + rich * 0.3) * (kind === "much" ? 0.8 : 1);
    tufts.push({ soil: hills[q].soil, x, y, size, seed: col * 7919 + row, rank: roll(5) });
    if (kind !== "much" && roll(6) < 0.6) tufts.push({ soil: hills[q].soil, x: x + (roll(7) < 0.5 ? -1 : 1) * size * 0.85, y: y + (roll(8) - 0.3) * 4, size: size * 0.62, seed: col * 104729 + row, rank: roll(5) + 0.1 });
  }
  return { turf, tufts, covered: (x, y) => deep[at(x, y)] > -3 };
}

type Hand = { px: number; hair: number; zoom: number; ink: string; light: boolean; dark: string; sees(box: Box, more?: number): boolean };
/** From here on a blade is long enough for its curve to be seen; farther, straight ones take half of the time. */
const CURVED = 1.5;
/** Where the light does not come from: the same as of the ground. */
const SHADE = [0.6, 0.8];

/** A closed line with a blade on every few steps of it, pointing out to the bare earth. */
function blades(path: Path2D, p: Ring, size: number, seed: number, { sees, zoom }: Hand): void {
  const n = p.length, gap = size * 0.52;
  let left = gap, x = p[0], y = p[1], k = 0;
  path.moveTo(x, y);
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], l = Math.hypot(dx, dy);
    if (!l) continue;
    const tx = dx / l, ty = dy / l, seen = sees([p[i], p[i + 1], p[i], p[i + 1]], 12);
    for (let at = left; at <= l; at += gap, k++) {
      const X = p[i] + tx * at, Y = p[i + 1] + ty * at;
      if (seen) {
        const long = size * (0.35 + 0.75 * dice(k, seed)), lean = (dice(k, seed + 1) - 0.5) * size * 0.9, mx = (x + X) / 2, my = (y + Y) / 2, ax = mx - ty * long + tx * lean, ay = my + tx * long + ty * lean - long * 0.18;
        if (zoom < CURVED) { path.lineTo(ax, ay); path.lineTo(X, Y); } else {
          path.quadraticCurveTo(x - ty * long * 0.55, y + tx * long * 0.55, ax, ay);
          path.quadraticCurveTo(X - ty * long * 0.3, Y + tx * long * 0.3, X, Y);
        }
      } else path.lineTo(X, Y);
      [x, y] = [X, Y];
      left = at + gap;
    }
    left = left > l ? left - l : gap - (l - left);
    while (left <= 0) left += gap;
  }
  path.closePath();
}

export function paintTurf(c: Pen, { turf }: Cover, hand: Hand): void {
  const { px, dark, light } = hand, near = Math.min(hand.zoom, 3);
  turf.forEach(({ soil, step, blade, lines, boxes }, i) => {
    const path = new Path2D(), { turf: tones, edge } = grassOf(soil, light);
    let any = false;
    lines.forEach((p, k) => { if (hand.sees(boxes[k], 9)) { blades(path, p, blade, i * 31 + k, hand); any = true; } });
    if (!any) return;
    const lay = (by: number, color: string) => { c.save(); c.translate(SHADE[0] * by * px, SHADE[1] * by * px); c.fillStyle = color; c.fill(path); c.restore(); };
    lay(1.1 + near * 0.9, dark);
    lay(0, edge[step]);
    lay(0.5 + near * 0.3, tones[step]);
  });
}

export function paintTufts(c: Pen, { tufts }: Cover, { zoom, px, hair, dark, ink, light, sees }: Hand): void {
  const shade = new Path2D(), sides = new Map<Soil, [Path2D, Path2D]>(), all = zoom * 0.7 + 0.25;
  for (const { soil, x, y, size: t, seed, rank } of tufts) {
    const alpha = clamp((all - rank) * 5, 0, 1), s = t * (0.6 + 0.4 * alpha);
    if (!alpha || !sees([x - t, y - t * 1.3, x + t, y + 2])) continue;
    let pair = sides.get(soil);
    if (!pair) sides.set(soil, (pair = [new Path2D(), new Path2D()]));
    shade.moveTo(x + s * 0.73, y + s * 0.08); shade.ellipse(x + s * 0.18, y + s * 0.08, s * 0.55, s * 0.16, 0, 0, Math.PI * 2);
    const count = 5 + Math.floor(dice(seed, 1) * 3);
    for (let i = 0; i < count; i++) {
      const u = (i / (count - 1)) * 2 - 1 + (dice(seed, i + 9) - 0.5) * 0.3, l = s * (1.15 - 0.45 * u * u) * (0.8 + dice(seed, i + 2) * 0.4), b = x + u * s * 0.26, w = s * (zoom < CURVED ? 0.17 : 0.12), tipX = b + u * s * 0.62, tipY = y - l, path = pair[+((i + seed) % 2 === 0)];
      path.moveTo(b - w, y);
      if (zoom < CURVED) { path.lineTo(tipX, tipY); path.lineTo(b + w, y); continue; }
      path.quadraticCurveTo(b - w + u * s * 0.06, y - l * 0.6, tipX, tipY); path.quadraticCurveTo(b + w + u * s * 0.16, y - l * 0.5, b + w, y + s * 0.06); path.closePath();
    }
  }
  c.fillStyle = dark; c.fill(shade);
  for (const [soil, [back, front]] of sides) {
    const { tuft } = grassOf(soil, light);
    c.lineWidth = hair * px; c.strokeStyle = `rgba(${ink},${light ? 0.22 : 0.12})`;
    [back, front].forEach((path, i) => { c.fillStyle = tuft[i]; c.fill(path); if (zoom > 1.3) c.stroke(path); });
  }
}
