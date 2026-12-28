/** Draws the parts of a body with a pen: a ball is the ellipse one sees of it, a rod is a line. Fine dark lines round all of it. */
import type { Pen } from "../scene/math.ts";
import { TAU } from "../scene/math.ts";
import { INSIDE, rgb } from "../scene/soils.ts";
import { BALL, ROD, type Parts } from "./body.ts";
import { FAR, RISE, seen, TO_EYE, type Eye, type V3 } from "./cave.ts";

const order: number[] = [], deep: number[] = [], [R, G, B] = rgb(INSIDE.cut);
const css = (r: number, g: number, b: number) => `rgb(${Math.min(255, r * 255) | 0},${Math.min(255, g * 255) | 0},${Math.min(255, b * 255) | 0})`;
/** `light`: of a place and the way it looks. `alone`: each part asks for its own light, and not one for all of them. */
export function drawParts(c: Pen, parts: Parts, lean: Eye, light: (p: V3, up: V3) => number[], px: number, alone = false, at: V3 = [0, 0, 0], up: V3 = [0, -1, 0]): void {
  const { balls, rods, nb, nr } = parts, [ex, ey, ez] = TO_EYE;
  order.length = nb + nr;
  for (let i = 0; i < nb; i++) { const o = i * BALL; deep[i] = balls[o] * ex + balls[o + 1] * ey + balls[o + 2] * ez; order[i] = i; }
  for (let i = 0; i < nr; i++) { const o = i * ROD; deep[nb + i] = ((rods[o] + rods[o + 3]) * ex + (rods[o + 1] + rods[o + 4]) * ey + (rods[o + 2] + rods[o + 5]) * ez) / 2 + (rods[o + 11] ? -2 : 4); order[nb + i] = nb + i; }
  order.sort((a, b) => deep[a] - deep[b]);
  let l = alone ? null : light(at, up);
  for (const n of order) {
    if (n < nb) {
      const o = n * BALL, p: V3 = [balls[o], balls[o + 1], balls[o + 2]], [X, Y] = seen(p, lean), s = 1 / (1 - p[2] / FAR);
      if (alone) l = light(p, [0, -0.8, 0.6]);
      let a = 0, b = 0, d = 0;
      for (let i = 3; i < 12; i += 3) { const x = balls[o + i] * s - (lean.x * balls[o + i + 2]) / 100, y = balls[o + i + 1] * s + balls[o + i + 2] * RISE; a += x * x; b += x * y; d += y * y; }
      const mid = (a + d) / 2, off = Math.sqrt(Math.max(0, ((a - d) / 2) ** 2 + b * b)), r0 = Math.sqrt(mid + off), r1 = Math.sqrt(Math.max(0.05, mid - off)), turn = 0.5 * Math.atan2(2 * b, a - d);
      const r = balls[o + 12] * l![0], g = balls[o + 13] * l![1], q = balls[o + 14] * l![2], line = balls[o + 15];
      c.beginPath(); c.ellipse(X, Y, r0, r1, turn, 0, TAU);
      if (line) { c.strokeStyle = `rgb(${R},${G},${B})`; c.lineWidth = px * 2.2; c.stroke(); }
      c.fillStyle = css(r * 0.82, g * 0.82, q * 0.82); c.fill();
      if (line && r1 > 1.6) { // the side to the light, upper left
        const w = Math.cos(turn), z = Math.sin(turn), u = -0.6 * w - 0.8 * z, v = 0.6 * z - 0.8 * w, h = 0.2 / Math.hypot(u, v);
        c.fillStyle = css(r * 1.22 + 0.02, g * 1.22 + 0.02, q * 1.22 + 0.02); c.beginPath(); c.ellipse(X + (u * h * r0) * w - (v * h * r1) * z, Y + (u * h * r0) * z + (v * h * r1) * w, r0 * 0.74, r1 * 0.72, turn, 0, TAU); c.fill();
      }
    } else {
      const o = (n - nb) * ROD, p: V3 = [rods[o], rods[o + 1], rods[o + 2]], [X, Y, s] = seen(p, lean), [x, y] = seen([rods[o + 3], rods[o + 4], rods[o + 5]], lean), wide = Math.max(px, (rods[o + 6] + rods[o + 7]) * s);
      if (alone) l = light(p, [0, -0.8, 0.6]);
      c.beginPath(); c.moveTo(X, Y); c.lineTo(x, y);
      if (rods[o + 11]) { c.strokeStyle = `rgb(${R},${G},${B})`; c.lineWidth = wide + px * 1.7; c.stroke(); }
      c.strokeStyle = css(rods[o + 8] * l![0], rods[o + 9] * l![1], rods[o + 10] * l![2]); c.lineWidth = wide; c.stroke();
    }
  }
}
