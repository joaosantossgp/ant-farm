/** The picture of a nest cut from the side: soil, level lines, tunnels, chambers and their light. Runs in the helper, and
 * is made again only when a task or the size changes. */
import { strokeLevel } from "./contours.ts";
import { chance, lerp, pictureOf, sheet, TAU, type Pen, type Point } from "./math.ts";
import type { NestPlan, Room } from "./nestPlaces.ts";
import { caveOf, flame, inkOn, INSIDE, soilAt, tones, triple } from "./soils.ts";
import type { Chamber, Soil } from "./types.ts";

export type NestOrder = {
  plan: NestPlan;
  /** The window. The soil goes on where the plan stops: under a bar, or beside it. */
  width: number; height: number; scale: number;
  soil: Soil; light: boolean;
  states: Record<number, Chamber["state"]>;
};

/** The height of the ground at `x`: a little higher by the way in. */
export const surface = ({ base, mouth }: { base: number; mouth: number }, x: number) =>
  base + Math.sin(x * 0.006 + 7) * 5 + Math.sin(x * 0.021) * 2.2 - 12 * Math.exp(-(((x - mouth) / 40) ** 2));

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

/** The outline of a chamber: a dome that is never quite round, over a flat floor. */
/** The edge of a chamber, from its right side round by the floor. */
export function rim(r: Room): Point[] {
  const next = chance(217 + r.seat * 31), f = [next() * 6, next() * 6, next() * 6], lean = (next() - 0.5) * 0.16, sides = r.half > 200 ? 220 : 56;
  return Array.from({ length: sides + 1 }, (_, k): Point => {
    const a = (k / sides) * TAU, e = 1 + 0.045 * Math.sin(a * 2 + f[2]) + 0.035 * Math.sin(a * 3 + f[0]) + 0.02 * Math.sin(a * 5 + f[1]);
    const X = r.x + Math.cos(a) * r.half * e;
    return [X, Math.min(r.y + Math.sin(a) * r.tall * e + Math.cos(a) * lean * r.tall, r.floor + Math.sin(X * 0.09) * 0.7)];
  });
}
export function outline(r: Room): Path2D {
  const path = new Path2D();
  for (const [x, y] of rim(r)) path.lineTo(x, y); // the first one of a path only moves there
  path.closePath();
  return path;
}

export function paintNest({ plan, width: W, height: H, scale, soil, light, states }: NestOrder): ImageBitmap {
  const [out, c] = sheet(W * scale, H * scale), { base, tunnels, rooms, mouth } = plan, top = (x: number) => surface(plan, x);
  const depthAt = (y: number) => soilAt(soil, light, Math.max(0, Math.min(1, (y - base) / (H - base)))), ink = triple(inkOn(depthAt(base))), cave = caveOf(soil), tone = tones(light ? "light" : "dark");
  const shapes = rooms.map((r) => ({ r, state: states[r.id], path: outline(r) }));
  /** All that was dug, `more` pixels wider. */
  const hollow = (pen: Pen, more: number, color: string | CanvasGradient) => {
    pen.strokeStyle = pen.fillStyle = color; pen.lineCap = pen.lineJoin = "round";
    for (const { line, from, to } of [...tunnels, ...rooms.map((r) => r.branch)]) {
      const n = line.length - 1, s = line[0][0] * 0.13;
      for (let i = 0; i < n; i++) {
        pen.lineWidth = 2 * (lerp(from, to, i / n) * (1 + 0.1 * Math.sin(i * 0.31 + s) + 0.06 * Math.sin(i * 0.83 + s * 2)) + more);
        pen.beginPath(); pen.moveTo(...line[i]); pen.lineTo(...line[i + 1]); pen.stroke();
      }
    }
    for (const { path } of shapes) { pen.fill(path); if (more > 0) { pen.lineWidth = more * 2; pen.stroke(path); } }
  };
  c.scale(scale, scale); c.lineCap = c.lineJoin = "round";
  c.fillStyle = tone.sky; c.fillRect(0, 0, W, H);
  const land = new Path2D();
  land.moveTo(-9, H + 9);
  for (let x = -9; x <= W + 9; x += 5) land.lineTo(x, top(x));
  land.lineTo(W + 9, H + 9); land.closePath();
  c.save(); c.clip(land);
  const deep = c.createLinearGradient(0, base, 0, H);
  for (let i = 0; i <= 20; i++) deep.addColorStop(i / 20, soilAt(soil, light, i / 20));
  c.fillStyle = deep; c.fillRect(0, 0, W, H);

  // level lines at equal distance from what was dug, and between them a little lighter near the tunnels, darker far away
  const g = 3, w = Math.ceil(W / g) + 2, h = Math.ceil(H / g) + 2, [low, m] = sheet(w, h, true);
  m.scale(1 / g, 1 / g);
  hollow(m, 0, "#fff");
  const far = distances(m.getImageData(0, 0, w, h).data, w, h, g), level = (i: number) => 10 + i * 14 + i * i * 0.9, paint = m.createImageData(w, h);
  for (let i = 0; i < far.length; i++) {
    let band = 0;
    while (band < 11 && far[i] > level(band)) band++;
    const a = 1 - band / 11;
    paint.data.set(a > 0.5 ? [255, 240, 215, (a - 0.5) * (light ? 70 : 34)] : [20, 8, 0, (0.5 - a) * (light ? 46 : 60)], i * 4);
  }
  m.putImageData(paint, 0, 0);
  c.drawImage(low, -g / 2, -g / 2, w * g, h * g);
  low.width = low.height = 0;
  const grain = chance(5);
  for (let i = 0; i < W * 0.55; i++) {
    const x = grain() * W, y = base + 10 + grain() * (H - base), z = 0.6 + grain() * 1.5;
    c.fillStyle = grain() < 0.5 ? "rgba(255,240,215,.16)" : "rgba(20,8,0,.2)";
    c.beginPath(); c.ellipse(x, y, z * 1.5, z, grain() * 3, 0, TAU); c.fill();
  }
  for (let n = 0; n < 12; n++) { c.strokeStyle = `rgba(${ink},${0.27 * (1 - n / 13) * (n % 4 ? 0.75 : 1.2)})`; c.lineWidth = n % 4 ? 0.9 : 1.15; strokeLevel(c, far, w, h, g, level(n)); }
  // where one layer of soil ends and the next begins
  for (const [d, a] of [[0.2, 0.42], [0.5, 0.28]]) {
    const y = base + d * (H - base);
    c.strokeStyle = `rgba(${ink},${a})`; c.lineWidth = 1; c.setLineDash([9, 5]); c.beginPath();
    for (let x = -4; x <= W + 4; x += 8) c.lineTo(x, y + Math.sin(x * 0.008 + d * 9) * 7 + Math.sin(x * 0.023 + d * 4) * 3);
    c.stroke(); c.setLineDash([]);
  }

  const warm = glow(INSIDE.hot);
  for (const { r, state } of shapes) if (state === "runs") shine(c, warm, r.x, r.y, r.half * 3.1, 0.62 * (light ? 0.55 : 0.7), light);
  for (const { r, state, path } of shapes) if (state === "waits" || state === "failed") { c.strokeStyle = flame(depthAt(r.y)); c.lineWidth = state === "waits" ? 11 : 7; c.stroke(path); }
  const edge = c.createLinearGradient(0, base, 0, H);
  for (let i = 0; i <= 10; i++) edge.addColorStop(i / 10, inkOn(soilAt(soil, light, i / 10)));
  hollow(c, 1.2, edge);
  hollow(c, 0, cave);
  for (const { r, state, path } of shapes) furnish(c, r, state, path, cave);
  c.restore();

  const line = (a: number) => `rgba(${triple(tone.edge)},${a})`, hole = tunnels[0].from + 1;
  c.strokeStyle = line(0.85); c.lineWidth = 1.1; c.beginPath();
  for (let x = -4; x <= W + 4; x += 3) { if (Math.abs(x - mouth) < hole) { c.stroke(); c.beginPath(); continue; } c.lineTo(x, top(x)); }
  c.stroke();
  const next = chance(12);
  c.strokeStyle = line(0.5); c.beginPath();
  for (let i = 0; i < W / 24; i++) {
    const x = next() * W;
    if (Math.abs(x - mouth) < 48) continue;
    const y = top(x);
    for (let j = 0; j < 3; j++) { c.moveTo(x + j * 2.5, y); c.quadraticCurveTo(x + j * 2.5 + (next() - 0.5) * 3, y - 6, x + j * 2.5 + (j - 1) * 5 + (next() - 0.5) * 5, y - 8 - next() * 8); }
  }
  c.stroke();
  return pictureOf(out);
}

/** What a chamber shows of its task without the ant. */
function furnish(c: Pen, r: Room, state: Chamber["state"], path: Path2D, cave: string): void {
  c.save(); c.clip(path);
  if (state === "runs") {
    const g = c.createRadialGradient(r.x, r.floor - r.tall * 0.3, 0, r.x, r.floor - r.tall * 0.3, r.half * 1.05);
    g.addColorStop(0, `rgba(${INSIDE.hot},0.24)`); g.addColorStop(1, `rgba(${INSIDE.hot},.07)`);
    c.fillStyle = g; c.fill(path); c.strokeStyle = `rgb(${INSIDE.hot})`; c.lineWidth = 3; c.stroke(path);
  } else if (state === "waits") {
    c.fillStyle = `rgba(${INSIDE.need},.2)`; c.fill(path); c.strokeStyle = `rgb(${INSIDE.need})`; c.lineWidth = 5; c.stroke(path);
  } else if (state === "failed") {
    c.strokeStyle = `rgba(${INSIDE.failed},.8)`; c.lineWidth = 2.6; c.stroke(path);
  } else if (state === "done") { // the garden
    const next = chance(77 + r.seat * 5);
    for (let j = 0; j < 50; j++) {
      const a = next() * 2 - 1, z = r.half * 0.052 * (1 + next());
      c.beginPath(); c.arc(r.x + a * r.half * 0.5, r.floor - z * 0.6 - next() * (1 - a * a) * r.half * 0.5, z, 0, TAU);
      c.fillStyle = cave; c.fill(); c.strokeStyle = `rgba(${INSIDE.line},0.5)`; c.lineWidth = 0.85; c.stroke();
    }
  }
  c.restore();
}

/** How far each point is from what was dug, in pixels, with slow waves so that the lines look like soil. */
function distances(points: Uint8ClampedArray, w: number, h: number, step: number): Float32Array {
  const f = new Float32Array(w * h).fill(1e6), D = 1.414;
  for (let i = 0; i < f.length; i++) if (points[i * 4 + 3] > 127) f[i] = 0;
  for (let y = 1; y < h; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; f[i] = Math.min(f[i], f[i - 1] + 1, f[i - w] + 1, f[i - w - 1] + D, f[i - w + 1] + D); }
  for (let y = h - 2; y >= 0; y--) for (let x = w - 2; x > 0; x--) { const i = y * w + x; f[i] = Math.min(f[i], f[i + 1] + 1, f[i + w] + 1, f[i + w + 1] + D, f[i + w - 1] + D); }
  for (let y = 0; y < h; y++) { f[y * w] = f[y * w + 1]; f[y * w + w - 1] = f[y * w + w - 2]; }
  for (let x = 0; x < w; x++) f[x] = f[w + x];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, d = f[i] * step, X = x * step, Y = y * step;
    f[i] = d + Math.min(1, d / 46) * 15 * (Math.sin(X * 0.017 + Math.sin(Y * 0.021) * 1.6) + Math.sin(Y * 0.026 + X * 0.009 + 2) + 0.5 * Math.sin(X * 0.041 - Y * 0.033));
  }
  return f;
}
