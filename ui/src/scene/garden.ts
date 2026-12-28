/** What lies in a nest seen by its parts: the leaves outside, the cut pieces, and the fungus garden of each chamber. */
import type { Parts } from "./body.ts";
import { add, cross, dot, onMound, unit, type Mound, type V3 } from "./cave.ts";
import { chance, clamp, lerp, TAU, type Pen } from "./math.ts";
import type { Room } from "./nestPlaces.ts";
import { GARDEN } from "./soils.ts";

export const greenOf = (id: number, light: boolean) => (light ? GARDEN.deep : GARDEN.greens)[id % GARDEN.greens.length];

// ---------------------------------------------------------------- a leaf on the ground
/** 60 long, from its stem at 0 to its tip at the right. */
const LONG = 60, half = (x: number) => 15.5 * Math.sin(Math.PI * clamp(x / LONG, 0, 1) ** 0.78) ** 0.82;
type LeafShape = { blade: Path2D; veins: Path2D };
const leaves = new Map<number, LeafShape>();
/** `left`: 1 is whole. Ants cut it from the tip on, in round bites. */
function leafShape(left: number): LeafShape {
  const step = Math.round(clamp(left, 0, 1) * 30), had = leaves.get(step);
  if (had) return had;
  const end = step === 30 ? LONG : lerp(5, LONG - 5, step / 30), blade = new Path2D(), veins = new Path2D();
  blade.moveTo(0, 0);
  for (let x = 2; x <= end; x += 2) blade.lineTo(x, -half(x));
  const top = half(end);
  if (step < 30) for (let i = 0; i < 3; i++) { const a = lerp(-top, top, i / 3), b = lerp(-top, top, (i + 1) / 3); blade.quadraticCurveTo(end - 4 - top * 0.42, (a + b) / 2, end + (i === 1 ? -1.5 : 0), b); }
  for (let x = end; x >= 0; x -= 2) blade.lineTo(x, half(x) * 0.94);
  blade.closePath();
  const last = end - (step === 30 ? 2 : 7);
  veins.moveTo(-13, 3); veins.quadraticCurveTo(-5, 1, 0, 0); veins.lineTo(Math.max(1, last), 0);
  for (let x = 8; x < last - 6; x += 7.5) for (const s of [-1, 1]) { const reach = Math.min(9, last - x); veins.moveTo(x, 0); veins.quadraticCurveTo(x + reach * 0.4, s * half(x) * 0.5, x + reach, s * half(x + reach) * 0.84); }
  const made = { blade, veins };
  leaves.set(step, made);
  return made;
}
/** `x`, `y`: where its stem lies. `dir`: the side its tip shows to. `lit`: 0 waits, 1 is at work. */
export function drawLeaf(c: Pen, { x, y, dir, size, left, green, lit, turn = 0, back }: { x: number; y: number; dir: 1 | -1; size: number; left: number; green: string; lit: number; turn?: number; back: string }): void {
  const { blade, veins } = leafShape(left), place = c.getTransform();
  c.translate(x, y); c.scale(dir * size, size); c.rotate(-0.42 + turn);
  c.fillStyle = back; c.fill(blade);
  c.fillStyle = `rgba(${green},${lerp(0.34, 0.62, lit)})`; c.fill(blade);
  c.strokeStyle = `rgba(${green},${lerp(0.75, 1, lit)})`; c.lineWidth = lerp(1.1, 1.5, lit) / size; c.stroke(blade);
  c.strokeStyle = `rgba(${green},${lerp(0.5, 0.85, lit)})`; c.lineWidth = 0.9 / size; c.stroke(veins);
  c.setTransform(place);
}

// ---------------------------------------------------------------- the pieces in a chamber
const HEAP = (() => { const next = chance(12); return Array.from({ length: 14 }, (_, i) => { const row = i < 7 ? 0 : i < 11 ? 1 : 2, many = [7, 4, 3][row], n = i - [0, 7, 11][row]; return { x: (n - (many - 1) / 2) * 13 + (next() - 0.5) * 7, y: (next() - 0.5) * (26 - row * 8), z: 4 + row * 8.5, a: next() * TAU, tilt: (next() - 0.5) * 0.9, r: 10 + next() * 4 }; }); })();
/** `much`: how much of the leaf is there. `chewed`: 0 pieces as they came, 1 cut in two and pale with fungus. They stay pieces of leaf, as in
 * nature (Garrett et al. 2016), and the two halves part from one place, so that nothing jumps. The middle of its foot is `p`, on a floor. */
export function pile(out: Parts, p: V3, size: number, much: number, chewed: number, green: string): void {
  const cut = clamp(chewed * 1.15 - 0.15, 0, 1), pale = GARDEN.pale.split(",").map(Number), color = green.split(",").map((v, i) => lerp(+v, pale[i], chewed * 0.5)), pull = 1 - cut * 0.2;
  for (const h of HEAP.slice(0, Math.max(1, Math.round(much * HEAP.length)))) {
    const f = unit([Math.cos(h.a), -h.tilt, -Math.sin(h.a)]), rise = unit([h.tilt * 0.8, -0.75, -1]), side = unit(add(rise, f, -dot(rise, f))), n = cross(f, side), r = h.r * size * lerp(1, 0.68, cut);
    const at: V3 = [p[0] + h.x * size * pull, p[1] - h.z * size * lerp(1, 0.85, cut), p[2] - h.y * size * pull], by = (v: V3, q: number): V3 => [v[0] * q, v[1] * q, v[2] * q];
    for (const half of cut ? [-1, 1] : [0]) {
      const o = add(at, f, half * r * 0.85 * cut), c = add(o, n, (n[2] > 0 ? 1.8 : -1.8) * size);
      out.ball(o, by(f, r * lerp(1.3, 1, cut)), by(side, r), by(n, 1.4 * size), color);
      out.rod(add(c, f, -r), add(c, f, r), 0.7 * size, 0.5 * size, color.map((v) => v * 0.55), 0);
    }
  }
}

// ---------------------------------------------------------------- the garden
/** 0 to 1, in steps, so that it is not painted again with each grain: quick at first, and then ever slower. */
export const grownBy = (delivered: number) => Math.round((1 - Math.exp(-delivered / 45)) * 14) / 14;
/** The cushion on the floor of a chamber. It is never so small that nothing is there. */
export function moundOf(room: Room, grown: number): Mound {
  const { half } = room, across = half * lerp(0.13, 0.2, grown);
  return { x: room.x + half * 0.04, z: -(half * 0.11 + across), floor: room.floor - 1, half: half * lerp(0.26, 0.52, grown), across, tall: half * lerp(0.15, 0.36, grown) };
}
/** Where the grain of the n-th task lies. The place stays when more come. */
export function grainAt(m: Mound, seed: number, n: number): { p: V3; up: V3 } {
  const a = n * 2.4 + seed * 1.7, r = Math.sqrt(((n * 0.618 + 0.31) % 1) * 0.72), { p, up } = onMound(m, Math.cos(a) * r, Math.sin(a) * r * 0.8 + 0.18);
  return { p, up };
}
/** As many grains as an eye can count; from there on only the recent ones are drawn, and the garden is what grew. */
const COUNTED = 24;
const NEWEST = 14;
/** One finished task. `fresh`: 1 when it is recent, and more while it glows. */
export function grain(out: Parts, { p, up }: { p: V3; up: V3 }, size: number, fresh: number): void {
  const r = size * (1 + fresh * 0.16), k = 0.92 + fresh * 0.3;
  out.ball(add(p, up, r * 0.45), [r, 0, 0], [0, r, 0], [0, 0, r], [250 * k, 238 * k, 206 * k]);
}
export function grains(out: Parts, m: Mound, seed: number, size: number, delivered: number, recent: number): void {
  const fresh = Math.min(recent, NEWEST);
  for (let n = delivered > COUNTED ? delivered - fresh : 0; n < delivered; n++) grain(out, grainAt(m, seed, n), size, n >= delivered - fresh ? 1 : 0);
}
