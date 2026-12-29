/** The soil of a nest at the glass, with all that was dug left out of it: `nestCave.ts` paints what one sees through the hole. Runs in the
 * helper, once for each view. */
import { rings, strokeLevel, trace, type Ring } from "./contours.ts";
import { chance, clamp, lerp, sheet, soft, TAU, type Pen, type Point } from "./math.ts";
import { layers, moss, stonesAndRoots } from "./matter.ts";
import type { NestPlan, Room } from "./nestPlaces.ts";
import { inkOn, rgb, soilAt, tones, triple } from "./soils.ts";
import type { Soil } from "./types.ts";

/** How the nest lies in the window: a point of the plan times `k`, moved by `x`, `y`. */
export type View = { k: number; x: number; y: number };
export type NestOrder = {
  plan: NestPlan;
  /** The window. The soil goes on where the plan stops: under a bar, or beside it. */
  width: number; height: number; scale: number; view: View;
  soil: Soil; light: boolean;
};

/** The height of the ground at `x`: a little higher by the way in, and a small mound there in a tree. */
export const surface = ({ base, mouth, tree }: { base: number; mouth: number; tree?: true }, x: number) =>
  base + Math.sin(x * 0.006 + 7) * 5 + Math.sin(x * 0.021) * 2.2 - (tree ? 15 : 8) * Math.exp(-(((x - mouth) / 90) ** 2));

/** The light that spills out of a chamber: 256 points of a soft disc. */
export function glow(color: string): OffscreenCanvas {
  const [canvas, c] = sheet(256, 256), g = c.createRadialGradient(128, 128, 0, 128, 128, 127);
  for (const [at, a] of [[0, 0.62], [0.3, 0.3], [0.62, 0.08], [1, 0]]) g.addColorStop(at, `rgba(${color},${a})`);
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
  return canvas;
}
/** Light on a pale ground covers instead of adding, or it would only bleach it. */
export function shine(c: Pen, disc: OffscreenCanvas, x: number, y: number, radius: number, strength: number, light: boolean): void {
  const R = light ? radius * 0.8 : radius;
  c.globalCompositeOperation = light ? "source-over" : "lighter";
  c.globalAlpha = strength;
  c.drawImage(disc, x - R, y - R, R * 2, R * 2);
  c.globalAlpha = 1;
  c.globalCompositeOperation = "source-over";
}

/** The edge of a chamber, from its right side round by the floor: a dome that is never quite round, over a flat floor. In a tree it is the same one everywhere. */
export function rim(r: Room): Point[] {
  const next = chance(217 + (r.limb === undefined ? r.seat : 0) * 31), f =[next() * 6, next() * 6, next() * 6], lean = (next() - 0.5) * 0.16;
  return Array.from({ length: 57 }, (_, k): Point => {
    const a = (k / 56) * TAU, e = 1 + 0.045 * Math.sin(a * 2 + f[2]) + 0.035 * Math.sin(a * 3 + f[0]) + 0.02 * Math.sin(a * 5 + f[1]);
    const X = r.x + Math.cos(a) * r.half * e;
    return [X, Math.min(r.y + Math.sin(a) * r.tall * e + Math.cos(a) * lean * r.tall, r.floor + Math.sin(X * 0.09) * 0.7)];
  });
}
/** All of a chamber and a little of the soil round it: what is stroked in here is only its own edge. */
export function around(r: Room, more: number): Path2D {
  const path = new Path2D();
  for (const [x, y] of rim(r)) { const dx = x - r.x, dy = y - r.y, l = Math.hypot(dx, dy) || 1; path.lineTo(x + (dx / l) * more, y + (dy / l) * more); } // the first one of a path only moves there
  path.closePath();
  return path;
}

/** The soil on a sheet, and the line round all that was dug, in points of the plan. `dug`: the shapes of it, each one closed. */
export function paintGround({ plan, width, height, scale, view, soil, light }: NestOrder, dug: Point[][]): { front: OffscreenCanvas; edge: Ring[] } {
  const [out, c] = sheet(width * scale, height * scale), { base } = plan, { k, x: X0, y: Y0 } = view, top = (x: number) => surface(plan, x);
  const left = -X0 / k, right = (width - X0) / k, upper = -Y0 / k, bottom = (height - Y0) / k, deepest = Math.max(plan.height, height), px = 1 / k, wide = width / 1.3; // what lies in the soil goes over all of the window, also where nothing is dug
  const depthAt = (y: number) => soilAt(soil, light, clamp((y - base) / (deepest - base), 0, 1)), ink = triple(inkOn(depthAt(base))), tone = tones(light ? "light" : "dark"), next = chance(5);
  c.setTransform(k * scale, 0, 0, k * scale, X0 * scale, Y0 * scale); c.lineCap = c.lineJoin = "round";
  const deep = c.createLinearGradient(0, base, 0, deepest);
  for (let i = 0; i <= 20; i++) deep.addColorStop(i / 20, soilAt(soil, light, i / 20));
  const from = Math.max(upper, base - 22);
  c.fillStyle = deep; c.fillRect(left, from, right - left, bottom - from);
  const matter = plan.tree ? { plan, left, right, bottom, deepest } : null;
  if (matter) layers(c, matter);

  // the hole, a little rounder than it was dug, for soil has no corners
  const g = 2.6 / k ** 0.8, x0 = left - 3 * g, y0 = upper - 3 * g, w = Math.ceil((right - left) / g) + 7, h = Math.ceil((bottom - upper) / g) + 7, [low, m] = sheet(w, h, true);
  const fill = (color: string, points: Point[]) => { m.fillStyle = color; m.beginPath(); for (const p of points) m.lineTo(...p); m.closePath(); m.fill(); };
  m.setTransform(1 / g, 0, 0, 1 / g, -x0 / g, -y0 / g);
  for (const points of dug) fill("#fff", points);
  const hollow = m.getImageData(0, 0, w, h).data, far = distances(hollow, w, h, g, x0, y0);
  const above: Point[] = [[left - 9 * g, upper - 9 * g]];
  for (let x = left - 9 * g; x <= right + 9 * g; x += 4) above.push([x, top(x)]);
  above.push([right + 9 * g, upper - 9 * g]);
  fill("#fff", above);
  const all = m.getImageData(0, 0, w, h).data, field = new Float32Array(w * h);
  for (let i = 0; i < field.length; i++) field[i] = all[i * 4 + 3] / 255;
  for (let i = 0; i < 3; i++) blur(field, w, h);
  for (let x = 0; x < w; x++) field[x] = field[(h - 1) * w + x] = 0;
  for (let y = 0; y < h; y++) field[y * w] = field[y * w + w - 1] = 0;
  const edge = rings(field, 0.5, { x: x0, y: y0, step: g, nx: w, ny: h }), hole = new Path2D();
  for (const ring of edge) trace(hole, ring);

  for (let i = 0; i < 9; i++) blur(far, w, h); // soil has no corners
  // level lines at equal distance from what was dug, and between them a little lighter near the tunnels, darker far away
  const level = (i: number) => 11 + i * 14 + i * i * 0.9, paint = m.createImageData(w, h);
  for (let i = 0; i < far.length; i++) {
    let band = 0;
    while (band < 11 && far[i] > level(band)) band++;
    const a = 1 - band / 11, up = Math.max(0, a - 0.5) * (light ? 0.36 : 0.2), down = Math.max(0, 0.5 - a) * (light ? 0.3 : 0.4) + Math.exp(-far[i] / 7) * 0.4, sum = up + down || 1;
    paint.data.set([lerp(20, 255, up / sum), lerp(8, 240, up / sum), lerp(0, 215, up / sum), sum * 255], i * 4);
  }
  m.setTransform(1, 0, 0, 1, 0, 0); m.putImageData(paint, 0, 0);
  c.save(); c.beginPath(); for (let x = left - 6; x <= right + 6; x += 4) c.lineTo(x, top(x)); c.lineTo(right + 6, bottom); c.lineTo(left - 6, bottom); c.clip();
  c.drawImage(low, x0 - g / 2, y0 - g / 2, w * g, h * g);
  low.width = low.height = 0;
  const some = (k2: number) => Math.round((wide * (deepest - base) * k2) / 1000);
  for (let i = some(0.75); i > 0; i--) {
    const x = next() * wide * 1.4, y = base + 6 + next() * (deepest - base), z = 0.5 + next() * 1.3;
    c.fillStyle = next() < 0.5 ? "rgba(255,240,215,.15)" : "rgba(20,8,0,.2)";
    c.beginPath(); c.ellipse(x, y, z * 1.5, z, next() * 3, 0, TAU); c.fill();
  }
  c.translate(x0, y0);
  for (let n = 0; n < 12; n++) { c.strokeStyle = `rgba(${ink},${0.26 * (1 - n / 13) * (n % 4 ? 0.7 : 1.2)})`; c.lineWidth = (n % 4 ? 0.9 : 1.15) * px; strokeLevel(c, far, w, h, g, level(n)); }
  c.translate(-x0, -y0);
  // where one layer of soil ends and the next begins
  for (const [d, a] of [[0.2, 0.42], [0.5, 0.28]]) {
    const y = base + d * (deepest - base);
    c.strokeStyle = `rgba(${ink},${a})`; c.lineWidth = px; c.setLineDash([9 * px, 5 * px]); c.beginPath();
    for (let x = Math.max(-4, left); x <= right + 8; x += 8) c.lineTo(x, y + Math.sin(x * 0.008 + d * 9) * 7 + Math.sin(x * 0.023 + d * 4) * 3);
    c.stroke(); c.setLineDash([]);
  }
  // stones in the cut, lit at the upper left, and small roots under the grass
  const farAt = (x: number, y: number) => { const i = Math.floor((x - x0) / g), j = Math.floor((y - y0) / g); return i < 0 || j < 0 || i >= w || j >= h ? 0 : far[j * w + i]; };
  if (matter) stonesAndRoots(c, matter, width, depthAt, farAt);
  for (let i = matter ? 0 : some(0.07); i > 0; i--) {
    const x = next() * width, y = base + 20 + next() * (deepest - base - 30), r = 1.8 + next() ** 2 * 9, t = next() * 3;
    if (farAt(x, y) < r + 9) continue;
    c.fillStyle = "rgba(14,6,2,.4)"; c.beginPath(); c.ellipse(x + r * 0.2, y + r * 0.28, r * 1.3, r * 0.9, t, 0, TAU); c.fill();
    c.fillStyle = depthAt(y); c.beginPath(); c.ellipse(x, y, r * 1.3, r * 0.9, t, 0, TAU); c.fill(); c.fillStyle = "rgba(205,190,170,.26)"; c.fill(); c.strokeStyle = `rgba(${ink},.5)`; c.lineWidth = 0.9 * px; c.stroke();
    c.fillStyle = "rgba(255,244,222,.16)"; c.beginPath(); c.ellipse(x - r * 0.36, y - r * 0.3, r * 0.66, r * 0.4, t, 0, TAU); c.fill();
  }
  for (let i = matter ? 0 : Math.round(wide / 40); i > 0; i--) {
    let x = next() * width, y = top(x), a = Math.PI / 2 + (next() - 0.5) * 0.7, r = 0.8 + next() * 1.3;
    for (let n = 3 + next() * 7; n > 0; n--) {
      const A = x + Math.cos(a) * 8, B = y + Math.sin(a) * 8, twig = next(), [u, v] = [(next() - 0.5) * 15, 5 + next() * 7];
      c.strokeStyle = "rgba(18,8,3,.45)"; c.lineWidth = r + px; c.beginPath(); c.moveTo(x + 0.7, y + 0.7); c.lineTo(A + 0.7, B + 0.7); c.stroke();
      c.strokeStyle = light ? "rgba(112,78,44,.62)" : "rgba(196,158,112,.62)"; c.lineWidth = r; c.beginPath(); c.moveTo(x, y); c.lineTo(A, B); c.stroke();
      if (twig < 0.4) { c.lineWidth = r * 0.45; c.beginPath(); c.moveTo(A, B); c.lineTo(A + u, B + v); c.stroke(); }
      x = A; y = B; r *= 0.86; a += (next() - 0.5) * 0.8;
    }
  }
  c.restore();
  c.globalCompositeOperation = "destination-out"; c.fillStyle = "#000"; c.fill(hole, "evenodd"); c.globalCompositeOperation = "source-over";

  // the thickness of the soil at the glass: the side that looks to the light is lit
  const inField = (x: number, y: number) => field[clamp(Math.round((y - y0) / g), 0, h - 1) * w + clamp(Math.round((x - x0) / g), 0, w - 1)];
  for (const ring of edge) for (let i = 0, n = ring.length; i < n; i += 2) {
    const a: Point = [ring[i], ring[i + 1]], b: Point = [ring[(i + 2) % n], ring[(i + 3) % n]], q: Point = [ring[(i + 4) % n], ring[(i + 5) % n]], z: Point = [ring[(i - 2 + n) % n], ring[(i - 1 + n) % n]];
    if (Math.max(a[1], b[1]) < upper || Math.min(a[1], b[1]) > bottom) continue;
    const inward = ([x, y]: Point, before: Point, after: Point): Point => {
      const L = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1, s = inField(x + ((after[1] - before[1]) / L) * g * 2, y - ((after[0] - before[0]) / L) * g * 2) > 0.5 ? 1 : -1, thick = 4.6 * soft(y - top(x), 2, 16);
      return [x + ((s * (after[1] - before[1])) / L) * thick, y - ((s * (after[0] - before[0])) / L) * thick];
    };
    const p = inward(b, a, q), o = inward(a, z, b), dx = p[0] - b[0], dy = p[1] - b[1], L = Math.hypot(dx, dy);
    if (L < 0.2) continue;
    const l = clamp((dx * -0.6 + dy * -0.8) / L, 0, 1);
    c.fillStyle = c.strokeStyle = `rgb(${rgb(depthAt(b[1])).map((v) => Math.round(clamp(v * ((light ? 0.5 : 0.42) + l * (light ? 0.4 : 0.95)), 0, 255)))})`; c.lineWidth = 0.6 * px;
    c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.lineTo(...p); c.lineTo(...o); c.closePath(); c.fill(); c.stroke();
  }
  const line = c.createLinearGradient(0, base, 0, deepest);
  for (let i = 0; i <= 10; i++) line.addColorStop(i / 10, inkOn(soilAt(soil, light, i / 10)));
  c.strokeStyle = line; c.lineWidth = 1.3 * px; c.stroke(hole);
  if (matter) moss(c, plan, width, light); else grass(c, plan, width, 0, 0, Math.round(wide / 46), `rgba(${triple(tone.edge)},.55)`, 12, px);
  return { front: out, edge };
}

/** Blades of grass on `width` of ground, `back` pixels behind the glass, which are `up` pixels higher. */
export function grass(c: Pen, plan: NestPlan, width: number, back: number, up: number, many: number, ink: string, seed: number, px: number): void {
  const next = chance(seed); c.strokeStyle = ink; c.lineWidth = px; c.beginPath();
  for (let i = 0; i < many; i++) {
    const x = next() * width, y = surface(plan, x) - up - next() * back, k = 0.7 + next() * 0.5;
    if (Math.abs(x - plan.mouth) < 52) continue;
    for (let j = 0; j < 4; j++) { c.moveTo(x + j * 2, y); c.quadraticCurveTo(x + j * 2 + (next() - 0.5) * 3, y - 7 * k, x + j * 2 + (j - 1.5) * 4 + (next() - 0.5) * 4, y - (9 + next() * 8) * k); }
  }
  c.stroke();
}
/** Each point as the mean of itself and what is round it. */
function blur(f: Float32Array, w: number, h: number): void {
  for (const [step, count, many] of [[1, w, h], [w, h, w]]) for (let j = 0; j < many; j++) {
    let i = j * (step === 1 ? w : 1), before = f[i];
    for (let n = 1; n < count - 1; n++) { i += step; const now = f[i]; f[i] = (before + 2 * now + f[i + step]) / 4; before = now; }
  }
}
/** How far each point is from what was dug, in pixels, with slow waves so that the lines look like soil. The first point is at x0, y0. */
function distances(points: Uint8ClampedArray, w: number, h: number, step: number, x0: number, y0: number): Float32Array {
  const f = new Float32Array(w * h).fill(1e6), D = 1.414;
  for (let i = 0; i < f.length; i++) if (points[i * 4 + 3] > 127) f[i] = 0;
  for (let y = 1; y < h; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; f[i] = Math.min(f[i], f[i - 1] + 1, f[i - w] + 1, f[i - w - 1] + D, f[i - w + 1] + D); }
  for (let y = h - 2; y >= 0; y--) for (let x = w - 2; x > 0; x--) { const i = y * w + x; f[i] = Math.min(f[i], f[i + 1] + 1, f[i + w] + 1, f[i + w + 1] + D, f[i + w - 1] + D); }
  for (let y = 0; y < h; y++) { f[y * w] = f[y * w + 1]; f[y * w + w - 1] = f[y * w + w - 2]; }
  for (let x = 0; x < w; x++) f[x] = f[w + x];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, d = f[i] * step, X = x0 + x * step, Y = y0 + y * step;
    f[i] = d + Math.min(1, d / 46) * 15 * (Math.sin(X * 0.017 + Math.sin(Y * 0.021) * 1.6) + Math.sin(Y * 0.026 + X * 0.009 + 2) + 0.5 * Math.sin(X * 0.041 - Y * 0.033));
  }
  return f;
}
