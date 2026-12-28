/** One stretch of a nest with depth, as one sheet to walk on: `d` goes along it, from the ground outside by the mouth and the
 * tunnel into the chamber, and `v` goes round it, from the glass over the floor, up the back wall and along the ceiling.
 * Painted (`painted.ts`) and in 3D (`solid.ts`) it is the same sheet, the same eye and the same light. x right, y down, z to who looks. */
import { chance, clamp, lerp, soft } from "../scene/math.ts";

export type V3 = [x: number, y: number, z: number];
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const long = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: V3): V3 => { const l = long(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const between = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

/** The piece of the world that has to be seen, and where the ground is. */
export const FRAME = { x: 188, y: 74, w: 1074, h: 470 }, HIGH = 668, GROUND = 178;

// ---------------------------------------------------------------- the line of the floor, at the glass
/** Ways to go on: length, and the direction at its end (180: left, 90: down). */
const WAY: [length: number, to: number][] = [[640, 180], [46, 96], [112, 98], [290, 180], [600, 180]], STEP = 4;
const floor: { x: number; y: number; a: number }[] = [];
{
  let x = 1690, y = GROUND, a = 180;
  for (const [length, to] of WAY) { const from = a, n = Math.round(length / STEP); for (let i = 0; i < n; i++) { a = lerp(from, to, soft(i + 1, 0, n)); floor.push({ x, y, a: (a * Math.PI) / 180 }); x += Math.cos((a * Math.PI) / 180) * STEP; y += Math.sin((a * Math.PI) / 180) * STEP; } }
}
export const END = (floor.length - 1) * STEP;
/** Where the ground starts to go down, where the tunnel is all round, and where the chamber begins and ends. */
export const LIP = 640, HOLE = LIP + 46, DOOR = HOLE + 112 + 236, LAST = END - 96;
export const GARDEN_AT = { d: lerp(DOOR, END, 0.57), v: 0.205, half: 132, across: 0.135, tall: 80 };
export const PILE_AT = { d: DOOR + 104, v: 0.13 };
export const LEAF_AT = { d: LIP - 118, v: 0.2 };

/** Of the cut across: from floor to ceiling, from the glass to the back, and how much of a tunnel there is round (0 on the ground). */
function section(d: number): [high: number, deep: number, round: number, lift: number] {
  const u = clamp((d - DOOR) / (END - DOOR), 0, 1), out = soft(d, HOLE + 40, LIP - 10);
  // at its end the floor comes up and meets the ceiling, both round
  const tunnel = lerp(122, 142, out), door = 1 - soft(u, 0.15, 0.5), bend = Math.sqrt(1 - clamp((u - 0.5) / 0.5, 0, 1) ** 2), lift = 74 * (1 - Math.sqrt(1 - clamp((u - 0.78) / 0.22, 0, 1) ** 2));
  const room = 74 + 178 * soft(u, -0.06, 0.46) * bend, low = tunnel * door, high = Math.max(1, (low + room + Math.hypot(low - room, 34 * door)) / 2 - lift);
  return [high, lerp(d < DOOR ? 108 : lerp(108, 206, soft(u, 0, 0.3)) * (u > 0.7 ? Math.sqrt(Math.max(0, 1 - ((u - 0.7) / 0.3) ** 2)) : 1), 150, out), soft(d, LIP, HOLE), lift];
}
/** Equal steps of `v` are nearly equal ways round a cut that is almost a box. */
const BOX = 0.55, power = (x: number) => Math.sign(x) * Math.abs(x) ** BOX, round: number[] = [];
{
  const at = (q: number): [number, number] => [1.15 * (1 - power(Math.cos(Math.PI * q))) / 2, Math.sin(Math.PI * q) ** BOX * 0.9], sums = [0], N = 600;
  for (let i = 1; i <= N; i++) { const a = at((i - 1) / N), b = at(Math.min(1, i / N)); sums.push(sums[i - 1] + Math.hypot(a[0] - b[0], a[1] - b[1])); }
  for (let i = 0, j = 0; i <= 200; i++) { while (j < N - 1 && sums[j + 1] < (sums[N] * i) / 200) j++; round.push((j + ((sums[N] * i) / 200 - sums[j]) / (sums[j + 1] - sums[j] || 1)) / N); }
}
const turn = (v: number) => { const i = clamp(v, 0, 1) * 200, n = Math.min(199, Math.floor(i)); return Math.PI * lerp(round[n], round[n + 1], i - n); };

/** How high the garden is there: a cushion with lumps. */
const LUMPS = (() => { const next = chance(31); return Array.from({ length: 15 }, () => [next() * 2 - 1, next() * 2 - 1, 0.34 + next() * 0.3, 0.08 + next() * 0.14]); })();
export function garden(d: number, v: number): number {
  const x = (d - GARDEN_AT.d) / GARDEN_AT.half, y = (v - GARDEN_AT.v) / GARDEN_AT.across, r = Math.hypot(x, y);
  if (r >= 1) return 0;
  let k = (1 - r * r) ** 0.56;
  for (const [a, b, wide, high] of LUMPS) k += high * Math.exp(-((x - a) ** 2 + (y - b) ** 2) / (wide * wide)) * (1 - r * r);
  return k * GARDEN_AT.tall;
}

/** The point of the sheet. `bare`: as it was dug, without the garden. */
export function point(d: number, v: number, bare = false): V3 {
  const i = clamp(d / STEP, 0, floor.length - 1.001), n = Math.floor(i), k = i - n, p = floor[n], q = floor[n + 1], a = lerp(p.a, q.a, k), [high, deep, cave, lift] = section(d), t = turn(v);
  const rough = cave * (2.6 * Math.sin(d * 0.043 + v * 17) + 1.8 * Math.sin(d * 0.091 - v * 29)) * Math.sin(t);
  const up = lift + (cave * high * (1 - power(Math.cos(t)))) / 2 + (bare ? 0 : garden(d, v)) + rough * 0.5, x = lerp(p.x, q.x, k), y = lerp(p.y, q.y, k);
  return [x + (d < 0 ? -d : 0) - Math.sin(a) * up, y + Math.cos(a) * up, -deep * Math.max(0, Math.sin(t)) ** BOX - rough];
}
/** A place on the sheet: its point, one unit along `d` and along `v`, how many pixels each is, and which way is up from it. */
export type Place = { p: V3; along: V3; over: V3; perD: number; perV: number; up: V3 };
export function place(d: number, v: number): Place {
  const p = point(d, v), D = sub(point(d + 3, v), point(d - 3, v)), low = Math.max(0.002, v - 0.012), V = sub(point(d, v + 0.012), point(d, low)), perD = long(D) / 6, perV = long(V) / (v + 0.012 - low);
  const along = unit(D), over = unit(V);
  return { p, along, over, perD: Math.max(0.2, perD), perV: Math.max(60, perV), up: unit(cross(along, over)) };
}
const LEFT = point(HOLE, 1)[0];
/** The edge of what was dug at the glass: by the floor from the mouth to the end, and back by the ceiling. */
export function opening(from = LIP, more = 0): [number, number][] {
  const low: [number, number][] = [], top: [number, number][] = [];
  for (let d = from; d < END + 6; d += 6) {
    const [x, y] = point(Math.min(d, END), 0), [X, Y] = d < HOLE ? [LEFT, GROUND] : point(Math.min(d, END), 1), l = Math.hypot(X - x, Y - y) || 1, k = Math.min(0.5, more / l);
    low.push([x + (X - x) * k, y + (Y - y) * k]); top.push([X + (x - X) * k, Y + (y - Y) * k]);
  }
  return [...low, ...top.reverse()];
}
/** The hole in the ground, seen from above: how deep it goes at `x`, 0 beside it. */
const RING = Array.from({ length: 41 }, (_, i) => point(HOLE, i / 40));
const RIGHT = point(LIP, 0)[0];
export function holeAt(x: number): number {
  if (x <= LEFT || x >= RIGHT) return 0;
  let deep = 0;
  for (let i = 1; i < RING.length; i++) { const [a, b] = [RING[i - 1], RING[i]]; if (x <= a[0] && x >= b[0]) deep = Math.max(deep, -lerp(a[2], b[2], (a[0] - x) / (a[0] - b[0] || 1))); }
  return Math.max(deep, x > RING[13][0] ? -RING[13][2] : 0);
}
export const MOUTH = (LEFT + RIGHT) / 2, BACK = 150;

/** The cave and the ground as triangles: x, y, z, the way up (3), and the place on the skin (2). */
export const SKIN: [w: number, h: number, ground: number] = [2048, 640, 128];
export function mesh(step = 6): { points: Float32Array; faces: Uint32Array } {
  const points: number[] = [], faces: number[] = [], total = SKIN[1] + SKIN[2];
  const grid = (nu: number, nv: number, at: (i: number, j: number) => [V3, V3, number, number] | null) => {
    const ids: number[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = at(i, j); ids.push(q ? points.length / 8 : -1); if (q) points.push(...q[0], ...q[1], q[2], q[3]); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, [p, q, r, s] = [ids[a], ids[a + 1], ids[a + nu + 1], ids[a + nu + 2]]; if (Math.min(p, q, r, s) >= 0) faces.push(p, q, r, q, s, r); }
  };
  // more rows on the floor, where the garden is
  const n = Math.round((END - LIP) / step), m = 110, row = (j: number) => (j < m * 0.6 ? (j / (m * 0.6)) * 0.36 : lerp(0.36, 1, (j / m - 0.6) / 0.4)), rows = Math.ceil((HOLE - LIP) / step);
  grid(n, m, (i, j) => { const d = lerp(LIP, END, i / n), v = row(j); return i < rows && v > 13 / 40 ? null : [point(d, v), place(d, v).up, ((d - LIP) / (END - LIP)), (v * SKIN[1]) / total]; });
  // from the top of the tunnel up to the ground, where the lip does not go round
  const ring = lerp(LIP, END, rows / n);
  grid(4, m, (i, j) => { const v = row(j); if (v < 12 / 40) return null; const p = point(ring, v), k = i / 4; return [[lerp(p[0], point(HOLE, v)[0], k), lerp(p[1], GROUND, k), p[2]], place(ring, v).up, rows / n, (v * SKIN[1]) / total]; });
  grid(250, 12, (i, j) => { const x = lerp(-320, 1700, i / 250), h = Math.max(0, holeAt(x) - 3); return [[x, GROUND, -lerp(h, BACK, j / 12)], [0, -1, 0], i / 250, (SKIN[1] + 4 + (SKIN[2] - 8) * (lerp(h, BACK, j / 12) / BACK)) / total]; });
  return { points: new Float32Array(points), faces: new Uint32Array(faces) };
}

// ---------------------------------------------------------------- the eye
/** What lies deeper is smaller and higher, for the eye looks a little from above. `lean`: how far the view is moved, and it is the depth that shows it. */
export type Eye = { x: number; y: number };
export const FAR = 1500, RISE = 0.3, CENTER: [number, number] = [683, 330];
export function seen([x, y, z]: V3, lean: Eye): [x: number, y: number, size: number] {
  const s = 1 / (1 - z / FAR);
  return [CENTER[0] + (x - CENTER[0]) * s - (lean.x * z) / 100, CENTER[1] + (y - CENTER[1]) * s + z * RISE - (lean.y * z) / 100, s];
}
/** Towards the eye. */
export const TO_EYE = unit([0, -RISE, 1]);

// ---------------------------------------------------------------- the light
/** From the upper left, as over the land. In the nest it comes in by the mouth, and is soon gone. */
export const SUN = unit([-0.6, -0.8, 0.45]);
/** The light of a chamber that works. */
export const LAMP: V3 = (() => { const [x, y] = point(lerp(DOOR, END, 0.4), 0, true); return [x, y - 176, -58]; })();
export const LAMP_FAR = 215;
/** [of the sky and the sun, of the lamp]: how much of each falls there. `solid.ts` says the same to the card. */
export function light(p: V3, up: V3): [day: number, lamp: number] {
  const depth = Math.max(0, p[1] - GROUND), out = depth < 4 ? 1 : Math.exp(-depth / 78) * Math.exp(-Math.abs(p[0] - MOUTH) / 260), l = sub(LAMP, p), far = long(l);
  const day = 0.2 + 0.1 * (0.5 - 0.5 * up[1]) + out * (0.25 + 0.62 * Math.max(0, dot(up, SUN)));
  return [day * (1 + Math.max(0, 0.3 + p[2] / 700)), Math.min(0.74, (0.16 + 0.95 * Math.max(0, dot(up, l) / (far || 1))) / (1 + (far / LAMP_FAR) ** 3))];
}
