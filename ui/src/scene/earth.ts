/** The land as the wall of a nest seen from above (#68): one earth, lighter near what was dug and darker far from it, with
 * the level lines of a nest around the mouths and the trails. Runs in the helper. `lights` are the techniques of a game
 * engine that can be painted once, each by itself. */
import { boxOf, rings, trace, type Box, type Grid, type Ring } from "./contours.ts";
import { alone, bulge, LIGHT, openView, paintThing, paintTrail, scatter, type Hand, type Heights, type Hill, type Thing, type View } from "./ground.ts";
import { chance, clamp, lerp, pictureOf, sheet, soft, TAU, type Pen } from "./math.ts";
import { rgb, soilAt } from "./soils.ts";
import type { Light } from "./types.ts";

/** Something dug: a line with a round end, `r` thick. `k`: how fast the soil around it forgets it. */
export type Dug = { x: number; y: number; X: number; Y: number; r: number; k: number };
/** Half the width of a mouth, for the size of its hill. */
export const mouthOf = (size: number) => size * 0.2;

/** How far each point is from what was dug, with the slow waves of the nest. Beyond `far` nobody asks. */
export function around(dug: Dug[], grid: Grid, far: number, wave = 15): Float32Array {
  const { x, y, step, nx, ny } = grid, f = new Float32Array(nx * ny).fill(far);
  for (const d of dug) {
    const R = far / d.k + d.r, vx = d.X - d.x, vy = d.Y - d.y, L = vx * vx + vy * vy || 1;
    const i0 = Math.max(0, Math.floor((Math.min(d.x, d.X) - R - x) / step)), i1 = Math.min(nx - 1, Math.ceil((Math.max(d.x, d.X) + R - x) / step));
    const j0 = Math.max(0, Math.floor((Math.min(d.y, d.Y) - R - y) / step)), j1 = Math.min(ny - 1, Math.ceil((Math.max(d.y, d.Y) + R - y) / step));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = x + i * step - d.x, py = y + j * step - d.y, t = clamp((px * vx + py * vy) / L, 0, 1), a = px - vx * t, b = py - vy * t, v = (Math.sqrt(a * a + b * b) - d.r) * d.k, n = j * nx + i;
      if (v < f[n]) f[n] = v;
    }
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const n = j * nx + i, X = x + i * step, Y = y + j * step;
    if (f[n] < far) f[n] += clamp(f[n] / 46, 0, 1) * wave * (Math.sin(X * 0.017 + Math.sin(Y * 0.021) * 1.6) + Math.sin(Y * 0.026 + X * 0.009 + 2) + 0.5 * Math.sin(X * 0.041 - Y * 0.033));
  }
  return f;
}
export type Line = { lines: Ring[]; boxes: Box[]; at: number };
/** The closed lines at each distance, the farthest first. */
export function linesOf(f: Float32Array, grid: Grid, at: number[]): Line[] {
  const low = f.map((v) => -v), { nx, ny } = grid;
  for (let i = 0; i < nx; i++) low[i] = low[nx * ny - 1 - i] = -1e4;
  for (let j = 0; j < ny; j++) low[j * nx] = low[j * nx + nx - 1] = -1e4;
  return [...at].reverse().map((v) => { const lines = rings(low, -v, grid); return { lines, boxes: lines.map(boxOf), at: v }; });
}
export const pathOf = ({ lines, boxes }: Line, hand: Hand): Path2D => { const path = new Path2D(); lines.forEach((p, i) => { if (hand.sees(boxes[i], 4)) trace(path, p); }); return path; };

const FAR = 170, LEVELS = [9, 20, 32, 45, 59, 74, 90, 107];
type Crumb = { x: number; y: number; r: number; soil: Hill["soil"] };
let land: { hills: Hill[]; trails: number[][]; grid: Grid; far: Float32Array; levels: Line[]; crumbs: Crumb[]; things: Thing[] };
/** The color of the earth, a point for every two of the grid, kept for as long as nothing but the camera moves. */
let painted: { light: boolean; image: OffscreenCanvas } | null = null;

export function raiseEarth({ hills, trails }: Heights): Ring[][] {
  const xs = hills.map((h) => h.x), ys = hills.map((h) => h.y), step = 5, side = 260, a = Math.min(...xs, 800) - side, b = Math.min(...ys, 360) - side;
  const grid: Grid = { x: a, y: b, step, nx: Math.ceil((Math.max(...xs, 800) + side - a) / step), ny: Math.ceil((Math.max(...ys, 360) + side - b) / step) };
  const dug: Dug[] = hills.map(({ x, y, size }) => ({ x, y, X: x, Y: y, r: mouthOf(size), k: size < 40 ? 1.45 : 1 }));
  for (const t of trails) for (let i = 0; i + 7 < t.length; i += 6) dug.push({ x: t[i], y: t[i + 1], X: t[i + 6], Y: t[i + 7], r: 3.4, k: 1.25 });
  const far = around(dug, grid, FAR);
  land = { hills, trails, grid, far, levels: linesOf(far, grid, LEVELS), crumbs: hills.flatMap((h) => crumbsOf(h, trails)), things: scatter(hills, trails, grid) };
  painted = null;
  return hills.map((hill) => [0.26, 0.37, 0.47].map((share) => alone(hill, share)));
}
/** What they carried out: little balls of earth on one side of the mouth, as in the garden of a chamber. */
function crumbsOf({ x, y, size, turn, soil }: Hill, trails: number[][]): Crumb[] {
  const next = chance((turn * 1e6) | 0), out: Crumb[] = [], m = mouthOf(size), way = 0.6 + next() * 1.9;
  for (let i = 0; i < 12 + size * 0.42; i++) {
    const a = way + (next() + next() + next() - 1.5) * 1.7, d = m * 1.12 + 1.5 + next() ** 2 * m * 1.9, X = x + Math.cos(a) * d, Y = y + Math.sin(a) * d * 0.84, r = 0.8 + next() * 1.25;
    if (!trails.some((t) => { for (let q = 0; q < t.length; q += 4) if (Math.hypot(t[q] - X, t[q + 1] - Y) < 6) return true; return false; })) out.push({ x: X, y: Y, r, soil });
  }
  return out.sort((p, q) => p.y - q.y);
}

/** One earth, and the soil of each project melting into it around its mound. */
function colors(light: boolean): OffscreenCanvas {
  if (painted?.light === light) return painted.image;
  const { hills, grid, far } = land, w = grid.nx >> 1, h = grid.ny >> 1, [image, c] = sheet(w, h), data = c.createImageData(w, h);
  const base = rgb(soilAt(null, light, 0)), soils = hills.map((q) => rgb(soilAt(q.soil, light, 0))), sum = new Float32Array(w * h * 4), step = grid.step * 2;
  hills.forEach(({ x, y, size }, q) => {
    const m = mouthOf(size), wide = lerp(66, 100, soft(size, 32, 70)), R = m + wide + 14, [r, g, b] = soils[q];
    for (let j = Math.max(0, Math.floor((y - R - grid.y) / step)); j < h && grid.y + j * step < y + R; j++) for (let i = Math.max(0, Math.floor((x - R - grid.x) / step)); i < w && grid.x + i * step < x + R; i++) {
      const X = grid.x + i * step, Y = grid.y + j * step, dx = X + 13 * Math.sin(Y * 0.031) - x, dy = (Y + 11 * Math.sin(X * 0.027) - y) * 1.15, k = 1 - soft(Math.hypot(dx, dy) - m, 6, wide), n = (j * w + i) * 4;
      if (k > 0) { sum[n] += r * k; sum[n + 1] += g * k; sum[n + 2] += b * k; sum[n + 3] += k; }
    }
  });
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const n = (j * w + i) * 4, k = sum[n + 3], own = Math.min(1, k) * 0.72, lit = lerp(1.06, light ? 0.84 : 0.62, soft(far[j * 2 * grid.nx + i * 2], 0, 120));
    for (let q = 0; q < 3; q++) data.data[n + q] = (base[q] + (k ? sum[n + q] / k - base[q] : 0) * own) * lit;
    data.data[n + 3] = 255;
  }
  c.putImageData(data, 0, 0);
  painted = { light, image };
  return image;
}

export function paintEarth(view: View): ImageBitmap {
  const { x, y, zoom, width, height, light, ink } = view, { out, c, hand } = openView(view), { px } = hand, has = new Set(view.lights ?? []), { grid } = land;
  const left = x - width / 2 / zoom, top = y - height / 2 / zoom;
  // past the grid the earth is as dark as it gets
  const k = light ? 0.84 : 0.62; c.fillStyle = `rgb(${rgb(soilAt(null, light, 0)).map((v) => v * k)})`; c.fillRect(left, top, width / zoom, height / zoom);
  c.imageSmoothingQuality = "high";
  const image = colors(light), wide = grid.step * 2;
  c.drawImage(image, grid.x - wide / 2, grid.y - wide / 2, image.width * wide, image.height * wide);
  land.levels.forEach((level, i) => {
    const path = pathOf(level, hand), n = land.levels.length - 1 - i;
    c.fillStyle = `rgba(255,240,215,${light ? 0.042 : 0.021})`; c.fill(path);
    c.strokeStyle = `rgba(${ink},${(0.32 * (1 - n / (LEVELS.length + 0.3)) * (n % 4 ? 0.75 : 1.2)).toFixed(3)})`; c.lineWidth = (n % 4 ? 0.9 : 1.15) * px; c.stroke(path);
  });
  specks(c, view, has.has("grain") ? 2 : 1);
  if (has.has("grain")) noise(c, view);
  if (has.has("relief") || has.has("foot") || has.has("cast")) shade(c, view, has);
  for (const trail of land.trails) paintTrail(c, trail, hand);
  crumbs(c, hand, light);
  if (has.size) for (const t of land.things) if (keeps(t, has)) paintThing(c, t, hand);
  if (has.has("grade")) grade(c, view);
  return pictureOf(out);
}
/** Stones are the coarse grain. A few tufts and leaves, only where nobody digs. */
const keeps = (t: Thing, has: Set<Light>) => (t.kind === "pebble" ? has.has("grain") : t.seed % (t.kind === "grass" ? 5 : 7) === 0);

function crumbs(c: Pen, { px, ink, zoom, sees }: Hand, light: boolean): void {
  const show = soft(zoom, 0.55, 1.1);
  if (show < 0.02) return;
  c.globalAlpha = show;
  for (const { x, y, r, soil } of land.crumbs) {
    if (!sees([x - r, y - r, x + r, y + r])) continue;
    c.beginPath(); c.ellipse(x, y, r, r * 0.86, 0, 0, TAU);
    c.fillStyle = soilAt(soil, light, light ? 0 : 0.3); c.fill();
    c.strokeStyle = `rgba(${ink},.5)`; c.lineWidth = 0.85 * px; c.stroke();
  }
  c.globalAlpha = 1;
}
/** The specks of the wall of a nest, as many for each part of the window however near it is, and always in the same places. */
export function specks(c: Pen, { x, y, zoom, width, height }: View, much = 1): void {
  const cell = 2 ** Math.round(Math.log2(64 / zoom)), px = 1 / zoom, i1 = Math.ceil((x + width / 2 / zoom) / cell), j1 = Math.ceil((y + height / 2 / zoom) / cell);
  for (let j = Math.floor((y - height / 2 / zoom) / cell); j < j1; j++) for (let i = Math.floor((x - width / 2 / zoom) / cell); i < i1; i++) {
    const next = chance(i * 73856093 + j * 19349663);
    for (let n = 0; n < 3 * much; n++) {
      const z = (0.6 + next() * 1.5) * px, X = (i + next()) * cell, Y = (j + next()) * cell;
      c.fillStyle = next() < 0.5 ? "rgba(255,240,215,.16)" : "rgba(20,8,0,.2)";
      c.beginPath(); c.ellipse(X, Y, z * 1.5, z, next() * 3, 0, TAU); c.fill();
    }
  }
}

// ---------------------------------------------------------------- the techniques of a game engine, painted once
let tile: OffscreenCanvas | null = null;
/** Fine grain: each point a little lighter or darker than the next. */
function noise(c: OffscreenCanvasRenderingContext2D, { x, y, zoom, width, height, scale }: View): void {
  if (!tile) {
    const [canvas, p] = sheet(256, 256), data = p.createImageData(256, 256), next = chance(9);
    for (let i = 0; i < 65536; i++) { const v = next() + next() - 1; data.data.set(v > 0 ? [255, 238, 210, v * 34] : [16, 6, 0, -v * 52], i * 4); }
    p.putImageData(data, 0, 0);
    tile = canvas;
  }
  const pattern = c.createPattern(tile, "repeat")!, k = 1 / (zoom * scale);
  pattern.setTransform(new DOMMatrix([k, 0, 0, k, 0, 0])); c.fillStyle = pattern;
  c.fillRect(x - width / 2 / zoom, y - height / 2 / zoom, width / zoom, height / zoom);
}
/** Where the sun is: over the upper left corner, and low. */
const SUN = [LIGHT[0] * 0.78, LIGHT[1] * 0.78, 0.625], FALL = 0.5;
const hash = (i: number, j: number) => { let t = Math.imul(i, 374761393) + Math.imul(j, 668265263); t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
/** Soft chance between the points of a grid `size` apart. */
function bumps(x: number, y: number, size: number): number {
  const X = x / size, Y = y / size, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return lerp(lerp(hash(i, j), hash(i + 1, j), a), lerp(hash(i, j + 1), hash(i + 1, j + 1), a), b);
}
/** The heights of what is seen, a point for every three pixels, and the light on them: the side that looks away from the sun
 * (a normal map), the foot of the mounds (ambient occlusion) and what a mound hides from the sun (a soft shadow). */
function shade(c: Pen, view: View, has: Set<Light>): void {
  const { x, y, zoom, width, height, light } = view, g = 3, s = g / zoom, pad = Math.min(70, Math.ceil(70 / s)), w = Math.ceil(width / g) + 2 * pad, h = Math.ceil(height / g) + 2 * pad, x0 = x - width / 2 / zoom - pad * s, y0 = y - height / 2 / zoom - pad * s;
  const H = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const X = x0 + i * s, Y = y0 + j * s; H[j * w + i] = 5 * bumps(X, Y, 58) + 1.5 * bumps(X, Y, 17) + (s < 2.6 ? 0.6 * bumps(X, Y, 7) : 0); }
  for (const q of land.hills) {
    const R = q.size * 0.82, tall = q.size * 0.36, far = R * 1.25;
    for (let j = Math.max(0, Math.floor((q.y - far - y0) / s)); j < h && y0 + j * s < q.y + far; j++) for (let i = Math.max(0, Math.floor((q.x - far - x0) / s)); i < w && x0 + i * s < q.x + far; i++) {
      const dx = x0 + i * s - q.x, dy = (y0 + j * s - q.y) * 1.12, t = Math.hypot(dx, dy) / (R * bulge(Math.atan2(dy, dx), q.turn));
      if (t < 1) H[j * w + i] += tall * (1 - t ** 1.7) ** 1.15 * lerp(0.62, 1, soft(t, 0.16, 0.36));
    }
  }
  const low = has.has("foot") ? blur(H, w, h, Math.max(2, Math.round(9 / s))) : H, hidden = new Float32Array(H);
  if (has.has("cast")) for (let j = 1; j < h; j++) for (let i = 1; i < w; i++) { const n = j * w + i; hidden[n] = Math.max(H[n], lerp(hidden[n - w], hidden[n - w - 1], 0.75) - FALL * s * 1.25); }
  const [image, p] = sheet(w, h), data = p.createImageData(w, h), out = data.data, warm = has.has("grade");
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    const n = j * w + i; let v = 0;
    if (has.has("relief")) { const a = (H[n + 1] - H[n - 1]) / (2 * s), b = (H[n + w] - H[n - w]) / (2 * s); v = ((SUN[2] - a * SUN[0] - b * SUN[1]) / Math.sqrt(1 + a * a + b * b) / SUN[2] - 1) * (light ? 0.62 : 0.8); }
    if (has.has("foot")) v -= clamp((low[n] - H[n]) * 0.13, 0, 0.42);
    if (has.has("cast")) v -= 0.36 * soft(hidden[n] - H[n], 0.2, 5);
    const at = n * 4;
    if (v < 0) { out[at] = 20; out[at + 1] = 8; out[at + 2] = warm ? 11 : 0; out[at + 3] = Math.min(0.8, -v) * 255 * (light ? 0.72 : 1); }
    else { out[at] = 255; out[at + 1] = warm ? 214 : 240; out[at + 2] = warm ? 150 : 215; out[at + 3] = Math.min(0.5, v * 0.62) * 255; }
  }
  p.putImageData(data, 0, 0);
  c.drawImage(image, x0 - s / 2, y0 - s / 2, w * s, h * s);
  image.width = image.height = 0;
}
function blur(from: Float32Array, w: number, h: number, r: number): Float32Array {
  const a = new Float32Array(from.length), b = new Float32Array(from.length), run = (src: Float32Array, to: Float32Array, n: number, step: number, lines: number, jump: number) => {
    for (let l = 0; l < lines; l++) { let sum = 0; const o = l * jump, at = (i: number) => src[o + clamp(i, 0, n - 1) * step]; for (let i = -r; i <= r; i++) sum += at(i); for (let i = 0; i < n; i++) { to[o + i * step] = sum / (2 * r + 1); sum += at(i + r + 1) - at(i - r); } }
  };
  run(from, a, w, 1, h, w); run(a, b, h, w, w, 1);
  return b;
}
/** One hand of color over all of it: late sun on one side of the land, the cool of the evening on the other. */
function grade(c: Pen, { x, y, zoom, width, height, light }: View): void {
  const g = c.createLinearGradient(-100, -180, 1500, 900);
  for (const [at, color] of light ? [[0, "rgba(255,206,120,.6)"], [0.5, "rgba(255,190,130,.22)"], [1, "rgba(120,80,130,.42)"]] as const : [[0, "rgba(255,190,96,.62)"], [0.5, "rgba(190,110,60,.25)"], [1, "rgba(34,20,66,.62)"]] as const) g.addColorStop(at, color);
  c.globalCompositeOperation = "soft-light"; c.fillStyle = g;
  c.fillRect(x - width / 2 / zoom, y - height / 2 / zoom, width / zoom, height / zoom);
  c.globalCompositeOperation = "source-over";
}
