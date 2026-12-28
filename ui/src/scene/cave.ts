/** The inside of a nest in depth. A way through it is one sheet to walk on: `d` goes along it, over the ground, down a tunnel and into a
 * chamber, and `v` goes round it, from the glass over one wall, along the back and to the glass again at the other wall. The painted
 * picture and the ants use the same sheet, the same eye and the same light. x right, y down, z towards who looks. Pure: no drawing. */
import { chance, clamp, lerp, soft, type Point } from "./math.ts";

export type V3 = [x: number, y: number, z: number];
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const long = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: V3): V3 => { const l = long(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const between = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

// ---------------------------------------------------------------- the eye
/** What lies deeper is higher, for the eye looks a little from above; it is the same everywhere, so every chamber looks alike. */
export const RISE = 0.3;
export const seen = ([x, y, z]: V3): Point => [x, y + z * RISE];
export const TO_EYE = unit([0, -RISE, 1]);

// ---------------------------------------------------------------- the light
/** From the upper left, as over the land. In the nest it comes in by the mouth, and is soon gone. */
export const SUN = unit([-0.6, -0.8, 0.45]);
/** The light of a chamber that works. `far`: where half of it is gone; twice as far there is nothing of it. */
export type Lamp = { at: V3; far: number };
export type Sky = { base: number; mouth: number };
export function dayAt({ base, mouth }: Sky, p: V3, up: V3): number {
  const depth = Math.max(0, p[1] - base), out = Math.exp(-depth / 78) * (depth < 4 ? 1 : Math.exp(-Math.abs(p[0] - mouth) / 200));
  return Math.min(1.02, (0.27 + 0.16 * (0.5 - 0.5 * up[1]) + out * (0.24 + 0.6 * Math.max(0, dot(up, SUN)))) * (1 + Math.max(0, 0.3 + p[2] / 300)));
}
export function lampAt({ at, far }: Lamp, p: V3, up: V3): number {
  const l = sub(at, p), d = long(l);
  return Math.min(0.92, (0.2 + 1.05 * Math.max(0, dot(up, l) / (d || 1))) / (1 + (d / far) ** 3)) * (1 - soft(d, far * 1.2, far * 2));
}

// ---------------------------------------------------------------- the garden, a cushion with lumps on the floor of a chamber
export type Mound = { x: number; z: number; floor: number; half: number; across: number; tall: number };
const LUMPS = (() => { const next = chance(31); return Array.from({ length: 15 }, () => [next() * 2 - 1, next() * 2 - 1, 0.34 + next() * 0.3, 0.08 + next() * 0.14]); })();
/** 1 at its middle, 0 at its edge, and less beside it. */
export const insideOf = (m: Mound, x: number, z: number) => 1 - ((x - m.x) / m.half) ** 2 - ((z - m.z) / m.across) ** 2;
/** How high it is there; 0 beside it. */
export function heightOf(m: Mound, x: number, z: number): number {
  const u = (x - m.x) / m.half, w = (z - m.z) / m.across, r = u * u + w * w;
  if (r >= 1) return 0;
  let k = (1 - r) ** 0.56;
  for (const [a, b, wide, high] of LUMPS) k += high * Math.exp(-((u - a) ** 2 + (w - b) ** 2) / (wide * wide)) * (1 - r);
  return k * m.tall * 0.8;
}

/** A point of it, `u` and `w` from -1 to 1, and which way is up there. */
export function onMound(m: Mound, u: number, w: number): { p: V3; along: V3; over: V3; up: V3 } {
  const at = (x: number, z: number): V3 => [x, m.floor - heightOf(m, x, z), z], x = m.x + u * m.half, z = m.z + w * m.across, along = unit(sub(at(x + 1.5, z), at(x - 1.5, z))), over = unit(sub(at(x, z + 1.5), at(x, z - 1.5)));
  return { p: at(x, z), along, over, up: unit(cross(along, over)) };
}

// ---------------------------------------------------------------- the sheet
/** One cut across a way: its two walls at the glass, how far back it goes, and how much of a tunnel there is round it: 0 on the ground. */
export type Rib = { a: Point; b: Point; deep: number; cave: number };
/** The ground walked from one rib to the next. */
export const RIB = 4;
/** Equal steps of `v` are nearly equal ways round a cut that is almost a box: how far from one wall to the other, and how far back. */
const BOX = 0.55, CELLS = 240, OVER = new Float32Array(CELLS + 1), BACK = new Float32Array(CELLS + 1);
{
  const power = (x: number) => Math.sign(x) * Math.abs(x) ** BOX, N = 900, sums = [0];
  const at = (q: number): Point => [1.15 * (1 - power(Math.cos(Math.PI * q))) / 2, Math.sin(Math.PI * Math.min(1, q)) ** BOX * 0.9 || 0];
  for (let i = 1; i <= N; i++) { const a = at((i - 1) / N), b = at(i / N); sums.push(sums[i - 1] + Math.hypot(a[0] - b[0], a[1] - b[1])); }
  for (let i = 0, j = 0; i <= CELLS; i++) {
    const want = (sums[N] * i) / CELLS;
    while (j < N - 1 && sums[j + 1] < want) j++;
    const t = (Math.PI * (j + (want - sums[j]) / (sums[j + 1] - sums[j] || 1))) / N;
    OVER[i] = (1 - power(Math.cos(t))) / 2; BACK[i] = i && i < CELLS ? Math.sin(t) ** BOX : 0;
  }
}

/** A place on the sheet: its point, one unit along `d` and along `v`, how many pixels each is, and which way is up from it. */
export type Place = { p: V3; along: V3; over: V3; perD: number; perV: number; up: V3 };

export class Sheet {
  readonly ribs: Rib[];
  readonly length: number;
  /** 1 when the wall of `v` 0 is at the left of who goes along it, seen from the back; -1 mirrors all of it. */
  readonly hand: 1 | -1;
  /** What lies on the floor of the chamber it ends in, from `inside` on. */
  bed: { mound: Mound | null } = { mound: null };
  inside = Infinity;
  constructor(ribs: Rib[], hand: 1 | -1) { this.ribs = ribs; this.hand = hand; this.length = (ribs.length - 1) * RIB; }

  /** `bare`: as it was dug, without the garden. */
  point(d: number, v: number, bare = false): V3 {
    const { ribs, bed: { mound } } = this, i = clamp(d / RIB, 0, ribs.length - 1.001), n = Math.floor(i), k = i - n, p = ribs[n], q = ribs[n + 1];
    const w = clamp(v, 0, 1) * CELLS, m = Math.min(CELLS - 1, Math.floor(w)), over = lerp(OVER[m], OVER[m + 1], w - m), back = lerp(BACK[m], BACK[m + 1], w - m), cave = lerp(p.cave, q.cave, k);
    // by the place and not by the way, so that all the ways that pass there have the same wall
    const s = p.a[0] + p.b[0] + p.a[1] + p.b[1], r = Math.abs(v - 0.5), rough = cave * (1.1 * Math.sin(s * 0.045 + r * 17) + 0.8 * Math.sin(s * 0.095 - r * 29)) * back;
    const x = lerp(lerp(p.a[0], q.a[0], k), lerp(p.b[0], q.b[0], k), over), z = -lerp(p.deep, q.deep, k) * back - rough * 0.6;
    let y = lerp(lerp(p.a[1], q.a[1], k), lerp(p.b[1], q.b[1], k), over) - rough * 0.4;
    if (!bare && mound && d > this.inside && y > mound.floor - 8) y -= heightOf(mound, x, z);
    return [x, y, z];
  }
  place(d: number, v: number): Place {
    const p = this.point(d, v), D = sub(this.point(d + 2, v), this.point(d - 2, v)), low = Math.max(0, v - 0.02), high = Math.min(1, v + 0.02), V = sub(this.point(d, high), this.point(d, low)), perD = long(D) / 4, perV = long(V) / (high - low);
    const along = unit(D), over = unit(V), up = unit(cross(along, over));
    return { p, along, over, perD: Math.max(0.25, perD), perV: Math.max(24, perV), up: this.hand > 0 ? up : [-up[0], -up[1], -up[2]] };
  }
  /** Where on the sheet the point is that is nearest to this one, looked for around `d`. */
  find(p: V3, from = 0, to = this.length): { d: number; v: number; off: number } {
    let best = { d: from, v: 0.5, off: Infinity };
    const look = (d0: number, d1: number, sd: number, v0: number, v1: number, sv: number) => {
      for (let d = Math.max(from, d0); d <= Math.min(to, d1); d += sd) for (let v = Math.max(0, v0); v <= Math.min(1, v1); v += sv) { const off = long(sub(this.point(d, v), p)); if (off < best.off) best = { d, v, off }; }
    };
    look(from, to, RIB * 2, 0, 1, 0.1);
    for (const [sd, sv] of [[2, 0.03], [0.5, 0.008]]) { const { d, v } = best; look(d - sd * 5, d + sd * 5, sd, v - sv * 4, v + sv * 4, sv); }
    return best;
  }
}
/** Each value as the mean of its neighbours. */
export const even = (values: number[], reach: number) => values.map((_, i) => { let sum = 0, n = 0; for (let j = Math.max(0, i - reach); j <= Math.min(values.length - 1, i + reach); j++, n++) sum += values[j]; return sum / n; });
export const mixAt = (values: ArrayLike<number>, d: number) => { const i = clamp(d / RIB, 0, values.length - 1.001), n = Math.floor(i); return lerp(values[n], values[n + 1], i - n); };
