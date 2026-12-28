/** Draws balls and rods with a pen: a ball is the ellipse one sees of it, a rod is a line. Fine dark lines round all of it. */
import { BALL, ROD, type Parts } from "./body.ts";
import { RISE, TO_EYE, type V3 } from "./cave.ts";
import { TAU, type Pen } from "./math.ts";
import { INSIDE, rgb } from "./soils.ts";

/** How much of each color of light falls on a place that looks that way. */
export type Light = (p: V3, up: V3) => number[];
const order: number[] = [], deep: number[] = [], CUT = `rgb(${rgb(INSIDE.cut)})`, FACING: V3 = [0, -0.8, 0.6];
const css = (r: number, g: number, b: number) => `rgb(${Math.min(255, r * 255) | 0},${Math.min(255, g * 255) | 0},${Math.min(255, b * 255) | 0})`;

/** One ball, `l` its light. `px`: a line as thin as it may be. */
function ball(c: Pen, b: Float32Array, o: number, l: number[], px: number): void {
  let xx = 0, xy = 0, yy = 0;
  for (let i = 3; i < 12; i += 3) { const x = b[o + i], y = b[o + i + 1] + b[o + i + 2] * RISE; xx += x * x; xy += x * y; yy += y * y; }
  const X = b[o], Y = b[o + 1] + b[o + 2] * RISE, mid = (xx + yy) / 2, off = Math.sqrt(Math.max(0, ((xx - yy) / 2) ** 2 + xy * xy)), r0 = Math.sqrt(mid + off), r1 = Math.sqrt(Math.max(0.04, mid - off)), turn = 0.5 * Math.atan2(2 * xy, xx - yy);
  const r = b[o + 12] * l[0], g = b[o + 13] * l[1], q = b[o + 14] * l[2], line = b[o + 15];
  if (line) { c.fillStyle = CUT; c.beginPath(); c.ellipse(X, Y, r0 + px * 1.1, r1 + px * 1.1, turn, 0, TAU); c.fill(); }
  c.beginPath(); c.ellipse(X, Y, r0, r1, turn, 0, TAU); c.fillStyle = css(r * 0.82, g * 0.82, q * 0.82); c.fill();
  if (!line || r1 < px * 2.4) return;
  // the side to the light, upper left
  const w = Math.cos(turn), z = Math.sin(turn), u = -0.6 * w - 0.8 * z, v = 0.6 * z - 0.8 * w, h = 0.2 / Math.hypot(u, v);
  c.fillStyle = css(r * 1.22 + 0.02, g * 1.22 + 0.02, q * 1.22 + 0.02);
  c.beginPath(); c.ellipse(X + u * h * r0 * w - v * h * r1 * z, Y + u * h * r0 * z + v * h * r1 * w, r0 * 0.74, r1 * 0.72, turn, 0, TAU); c.fill();
}
/** Things that lie still: each part has the light of its own place, from the back to the front. */
export function drawParts(c: Pen, { balls, rods, nb, nr }: Parts, light: Light, px: number): void {
  const [ex, ey, ez] = TO_EYE;
  order.length = nb + nr;
  for (let i = 0; i < nb; i++) { const o = i * BALL; deep[i] = balls[o] * ex + balls[o + 1] * ey + balls[o + 2] * ez; order[i] = i; }
  for (let i = 0; i < nr; i++) { const o = i * ROD; deep[nb + i] = ((rods[o] + rods[o + 3]) * ex + (rods[o + 1] + rods[o + 4]) * ey + (rods[o + 2] + rods[o + 5]) * ez) / 2 + (rods[o + 11] ? -1 : 2); order[nb + i] = nb + i; }
  order.sort((a, b) => deep[a] - deep[b]);
  for (const n of order) {
    if (n < nb) { const o = n * BALL; ball(c, balls, o, light([balls[o], balls[o + 1], balls[o + 2]], FACING), px); continue; }
    const o = (n - nb) * ROD, l = light([rods[o], rods[o + 1], rods[o + 2]], FACING), wide = Math.max(px, rods[o + 6] + rods[o + 7]);
    c.beginPath(); c.moveTo(rods[o], rods[o + 1] + rods[o + 2] * RISE); c.lineTo(rods[o + 3], rods[o + 4] + rods[o + 5] * RISE);
    if (rods[o + 11]) { c.strokeStyle = CUT; c.lineWidth = wide + px * 1.7; c.stroke(); }
    c.strokeStyle = css(rods[o + 8] * l[0], rods[o + 9] * l[1], rods[o + 10] * l[2]); c.lineWidth = wide; c.stroke();
  }
}

/** An ant, all of it in one light: its legs in two goes, behind the body and before it, and each go in few strokes, for thirty of them have a thousand rods. */
export function drawBody(c: Pen, { balls, rods, nb, nr }: Parts, l: number[], px: number, at: V3): void {
  const [ex, ey, ez] = TO_EYE, middle = at[0] * ex + at[1] * ey + at[2] * ez;
  const go = (front: boolean) => {
    const inks = new Map<number, Path2D>(), strokes = new Map<number, Path2D>();
    const at = (paths: Map<number, Path2D>, key: number) => { let path = paths.get(key); if (!path) paths.set(key, (path = new Path2D())); return path; };
    for (let i = 0; i < nr; i++) {
      const o = i * ROD, vein = !rods[o + 11], near = vein || ((rods[o] + rods[o + 3]) * ex + (rods[o + 1] + rods[o + 4]) * ey + (rods[o + 2] + rods[o + 5]) * ez) / 2 > middle;
      if (near !== front) continue;
      const wide = Math.max(1, Math.round((Math.max(px, rods[o + 6] + rods[o + 7]) / px) * 1.5)), color = (Math.min(255, rods[o + 8] * l[0] * 255) << 16) | (Math.min(255, rods[o + 9] * l[1] * 255) << 8) | Math.min(255, rods[o + 10] * l[2] * 255), key = color * 64 + Math.min(63, wide);
      const x0 = rods[o], y0 = rods[o + 1] + rods[o + 2] * RISE, x1 = rods[o + 3], y1 = rods[o + 4] + rods[o + 5] * RISE;
      for (const path of vein ? [at(strokes, key)] : [at(strokes, key), at(inks, wide)]) { path.moveTo(x0, y0); path.lineTo(x1, y1); }
    }
    for (const [wide, path] of inks) { c.strokeStyle = CUT; c.lineWidth = (wide / 1.5 + 1.7) * px; c.stroke(path); }
    for (const [key, path] of strokes) { c.strokeStyle = `#${Math.floor(key / 64).toString(16).padStart(6, "0")}`; c.lineWidth = ((key % 64) / 1.5) * px; c.stroke(path); }
  };
  go(false);
  order.length = nb;
  for (let i = 0; i < nb; i++) { const o = i * BALL; deep[i] = balls[o] * ex + balls[o + 1] * ey + balls[o + 2] * ez; order[i] = i; }
  order.sort((a, b) => deep[a] - deep[b]);
  for (const n of order) ball(c, balls, n * BALL, l, px);
  go(true);
}
