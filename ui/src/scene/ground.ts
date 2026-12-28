/** The ground from above: flat bands of soil between level lines, with light on one edge and shade on the other. Runs in
 * the helper. `raise` turns the heights into closed lines once; a view is then only a few fills, sharp at any zoom. */
import { boxOf, isInside, rings, sliver, trace, type Box, type Grid, type Ring } from "./contours.ts";
import { chance, pictureOf, sheet, type Pen } from "./math.ts";
import { LAND } from "./places.ts";
import { SOILS } from "./soils.ts";
import type { Ground, Light, Soil } from "./types.ts";

export type Hill = { x: number; y: number; size: number; turn: number; height: number; soil: Soil };
/** `reach`: all that the window may show, `Camera.reach`. */
export type Heights = { hills: Hill[]; trails: number[][]; reach: Box; kind?: Ground; /** All of the projects, for the rows of hills. */ count?: number };
/** What to draw: `width` by `height` pixels around x, y at `zoom`, `scale` points for each pixel. */
export type View = {
  x: number; y: number; zoom: number; width: number; height: number; scale: number;
  light: boolean; sky: string; ink: string; colors: Record<Soil, string>; kind?: Ground; lights?: Light[];
};
type Sheet = { soil: Soil; lines: Ring[]; boxes: Box[] };
type Level = { lines: Ring[]; boxes: Box[] };
export type Thing = { kind: "grass" | "leaf" | "pebble"; x: number; y: number; size: number; turn: number; rank: number; seed: number };

const LEVELS = { from: -0.12, step: 0.06, count: 20 };
/** Where the light does not come from. */
export const SHADE: [number, number] = [0.6, 0.8], LIGHT: [number, number] = [-0.6, -0.8];
let land: { sheets: Sheet[]; levels: Level[]; trails: number[][]; things: Thing[] } = { sheets: [], levels: [], trails: [], things: [] };

/** The land and what is seen around it. With more projects than fit in it, the same number of points lie further apart. */
function gridFor(hills: Hill[]): Grid {
  const wide = Math.max(LAND.width / 2, ...hills.map((n) => Math.abs(n.x - LAND.width / 2) + 80)), tall = Math.max(LAND.height / 2, ...hills.map((n) => Math.abs(n.y - LAND.height / 2) + 60));
  const step = 5 * Math.max(1, wide / (LAND.width / 2), tall / (LAND.height / 2)), nx = 585, ny = 324;
  return step === 5 ? { x: -660, y: -440, step, nx, ny } : { x: LAND.width / 2 - (nx * step) / 2, y: LAND.height / 2 - (ny * step) / 2, step, nx, ny };
}

/** Points added, at the most, on each side where the window sees past the grid. */
const MORE = 60;
/** The grid out to `reach`, and where its points lie: in their place inside, and outside each further from the last, so that
 * far ground costs little. The last three only close the lines, and are not to be seen. */
export function widen({ x, y, step, nx, ny }: Grid, [left, top, right, bottom]: Box): { grid: Grid; atX(v: number): number; atY(v: number): number } {
  const rim = 3 * step, room = MORE * step - rim;
  const side = (from: number, n: number, low: number, high: number) => {
    const to = from + (n - 1) * step, more = (past: number) => (past > -rim ? Math.min(MORE, Math.ceil((past + rim) / step)) : 0), before = more(from - low), after = more(high - to);
    const a = Math.max(0, from - low - room) / room ** 2, b = Math.max(0, high - to - room) / room ** 2;
    return { from: from - before * step, n: n + before + after, at: (v: number) => (v < from ? v - a * (from - v) ** 2 : v > to ? v + b * (v - to) ** 2 : v) };
  };
  const across = side(x, nx, left, right), down = side(y, ny, top, bottom);
  return { grid: { x: across.from, y: down.from, step, nx: across.n, ny: down.n }, atX: across.at, atY: down.at };
}

/** No hill is round: how far its side reaches at angle `a`. */
export const bulge = (a: number, turn: number) => 1 + 0.12 * Math.sin(a * 2 + turn) + 0.075 * Math.sin(a * 3 + turn * 2.4) + 0.03 * Math.sin(a * 5 + turn * 1.3);
/** The line it would have at a share of its size if nobody was near. */
export const alone = ({ x, y, size, turn }: Hill, share: number): Ring => Float32Array.from({ length: 64 }, (_, i) => { const a = ((i >> 1) / 32) * Math.PI * 2, r = size * share * bulge(a, turn); return i % 2 ? y + Math.sin(a) * r : x + Math.cos(a) * r; });

/** Returns the light rings of each project: the lines around its mouth and no other, the inner ones first. */
export function raise({ hills, trails, reach }: Heights): Ring[][] {
  const near = gridFor(hills), { grid, atX, atY } = widen(near, reach), { nx, ny, step } = grid, N = nx * ny;
  const lay = (lines: Ring[]) => { for (const p of lines) for (let i = 0; i < p.length; i += 2) { p[i] = atX(p[i]); p[i + 1] = atY(p[i + 1]); } return lines; };
  const f = new Float32Array(N), first = new Float32Array(N).fill(1e9), second = new Float32Array(N).fill(1e9), owner = new Uint16Array(N), wx = new Float32Array(N), wy = new Float32Array(N);
  for (let j = 0; j < ny; j++) {
    const Y = atY(grid.y + j * step), a = Math.sin(Y * 0.011) * 1.7;
    for (let i = 0; i < nx; i++) {
      const X = atX(grid.x + i * step), n = j * nx + i;
      f[n] = 0.1 * Math.sin(X * 0.013 + a) + 0.08 * Math.sin(Y * 0.017 + X * 0.006) + 0.014 * Math.sin(X * 0.09 + Math.sin(Y * 0.07) * 1.3) + 0.012 * Math.sin(Y * 0.11 - X * 0.05);
      // where a point counts as being, so that the border between two soils winds
      wx[n] = X + 20 * Math.sin(Y * 0.021 + Math.sin(X * 0.013) * 2) + 6 * Math.sin(Y * 0.083 + X * 0.03) + 2.6 * Math.sin(Y * 0.21 - X * 0.09);
      wy[n] = Y + 17 * Math.sin(X * 0.024 + 1 + Math.sin(Y * 0.017) * 2) + 6 * Math.sin(X * 0.077 - Y * 0.04) + 2.6 * Math.sin(X * 0.19 + Y * 0.12);
    }
  }
  const away = (n: number, { x, y, size }: Hill) => { const dx = wx[n] - x, dy = (wy[n] - y) * 1.2; return Math.sqrt(dx * dx + dy * dy) - size * 0.3; };
  hills.forEach((hill, q) => {
    for (let n = 0; n < N; n++) {
      const d = away(n, hill);
      if (d < first[n]) { second[n] = first[n]; first[n] = d; owner[n] = q; } else if (d < second[n]) second[n] = d;
    }
    const { x, y, size, turn, height } = hill, R = size * 3;
    const i0 = Math.max(0, Math.floor((x - R - grid.x) / step)), i1 = Math.min(nx - 1, Math.ceil((x + R - grid.x) / step)), j0 = Math.max(0, Math.floor((y - R - grid.y) / step)), j1 = Math.min(ny - 1, Math.ceil((y + R - grid.y) / step));
    for (let j = j0; j <= j1; j++) {
      const dy = grid.y + j * step - y;
      for (let i = i0; i <= i1; i++) {
        const dx = grid.x + i * step - x, k = size * bulge(Math.atan2(dy, dx), turn);
        f[j * nx + i] += height * Math.exp(-(dx * dx + dy * dy) / (k * k));
      }
    }
  });
  // a sheet of soil for each project, a little larger than its place: laid one over the other, so no gap can show
  const g = new Float32Array(N), sheets: Sheet[] = [];
  hills.forEach((hill, q) => {
    let i0 = nx, i1 = 0, j0 = ny, j1 = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (owner[j * nx + i] === q) { i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
    if (i0 > i1) return;
    i0 = Math.max(0, i0 - 3); j0 = Math.max(0, j0 - 3); i1 = Math.min(nx - 1, i1 + 3); j1 = Math.min(ny - 1, j1 + 3);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const n = j * nx + i;
      g[n] = i === i0 || i === i1 || j === j0 || j === j1 ? -60 : (owner[n] === q ? second[n] : first[n]) - away(n, hill);
    }
    const lines = lay(rings(g, -5, grid, i0, j0, i1, j1));
    sheets.push({ soil: hill.soil, lines, boxes: lines.map(boxOf) });
  });
  for (let i = 0; i < nx; i++) f[i] = f[N - 1 - i] = -9;
  for (let j = 0; j < ny; j++) f[j * nx] = f[j * nx + nx - 1] = -9;
  const levels = Array.from({ length: LEVELS.count }, (_, l): Level => {
    const lines = lay(rings(f, LEVELS.from + l * LEVELS.step, grid)).filter((p) => { const [a, b, c, d] = boxOf(p); return c - a + d - b > 34; });
    return { lines, boxes: lines.map(boxOf) };
  });
  // shortcut: no grass, leaf or pebble past the near grid, scatter them there too if it is ever seen from close
  land = { sheets, levels, trails, things: scatter(hills, trails, near) };
  return hills.map((hill) => {
    const { x, y, size } = hill;
    const around: [number, Ring][] = [];
    for (const { lines, boxes } of levels) lines.forEach((p, i) => {
      const [a, b, c, d] = boxes[i], area = (c - a) * (d - b);
      if (x > a && x < c && y > b && y < d && area < size * size * 16 && area > 240 && isInside(p, x, y) && !hills.some((o) => (o.x !== x || o.y !== y) && isInside(p, o.x, o.y))) around.push([area, p]);
    });
    // two hills side by side have few lines each, or none: light on a line of both would join them
    const own = around.sort((p, q) => p[0] - q[0]).slice(0, 3).map(([, p]) => p.slice());
    return own.length === 3 ? own : [0.26, 0.37, 0.47].map((share) => alone(hill, share));
  });
}

export type Hand = { zoom: number; px: number; hair: number; ink: string; light: boolean; dark: string; pale: string; sees: (box: Box, more?: number) => boolean };

/** The sheet of a view, with the sky on it and the pen on the land, and what every hand needs to know. */
export function openView(view: View): { out: OffscreenCanvas; c: OffscreenCanvasRenderingContext2D; hand: Hand; shade: number; edge: number } {
  const { x, y, zoom, width, height, scale, light, ink } = view, [out, c] = sheet(width * scale, height * scale, true), k = scale * zoom;
  const seen: Box = [x - width / 2 / zoom, y - height / 2 / zoom, x + width / 2 / zoom, y + height / 2 / zoom];
  const px = 1 / zoom, hair = Math.max(1, Math.round(scale)) / scale, shade = (1.1 + 0.75 * Math.min(zoom, 3)) * px, edge = (0.7 + 0.3 * Math.min(zoom, 3)) * px;
  const hand: Hand = {
    zoom, px, hair, ink, light, dark: light ? "rgba(52,26,8,.30)" : "rgba(12,5,0,.40)", pale: light ? "rgba(255,250,238,.62)" : "rgba(255,232,200,.30)",
    sees: (b, more = 0) => b[2] > seen[0] - more && b[0] < seen[2] + more && b[3] > seen[1] - more && b[1] < seen[3] + more,
  };
  c.fillStyle = view.sky;
  c.fillRect(0, 0, out.width, out.height);
  c.setTransform(k, 0, 0, k, out.width / 2 - x * k, out.height / 2 - y * k);
  c.lineCap = c.lineJoin = "round";
  return { out, c, hand, shade, edge };
}

export function paintView(view: View): ImageBitmap {
  const { zoom, light, ink } = view, { out, c, hand, shade, edge } = openView(view), { px, hair } = hand;
  const whole = ({ lines, boxes }: Level) => { const path = new Path2D(); let any = false; lines.forEach((p, i) => { if (hand.sees(boxes[i], 9)) { trace(path, p); any = true; } }); return any ? path : null; };
  const side = ({ lines, boxes }: Level, way: [number, number], w: number) => { const path = new Path2D(); lines.forEach((p, i) => { if (hand.sees(boxes[i], 9)) sliver(path, p, way, w); }); return path; };
  for (const piece of land.sheets) {
    const path = whole(piece);
    if (!path) continue;
    c.fillStyle = hand.dark; c.fill(side(piece, SHADE, shade * 1.25));
    c.fillStyle = view.colors[piece.soil]; c.fill(path);
    c.fillStyle = hand.pale; c.fill(side(piece, LIGHT, -edge));
    c.strokeStyle = `rgba(${ink},0.26)`; c.lineWidth = hair * px; c.stroke(path);
  }
  // every second line comes in between the others when there is room for it
  const between = Math.max(0, Math.min(1, (zoom - 1.05) / 0.75)), rise = light ? 1.034 : 1.066;
  land.levels.forEach((level, l) => {
    const strong = l % 2 === 0, weight = strong ? 1 : between, path = weight >= 0.03 && level.lines.length ? whole(level) : null;
    if (!path) return;
    const grey = Math.round(255 * (1 - 1 / rise ** (strong ? 1 - between / 2 : between / 2)));
    c.globalCompositeOperation = "color-dodge"; c.fillStyle = `rgb(${grey},${grey},${grey})`; c.fill(path, "evenodd"); c.globalCompositeOperation = "source-over";
    c.globalAlpha = weight * Math.min(1, 0.45 + l * 0.05);
    c.fillStyle = hand.dark; c.fill(side(level, SHADE, shade));
    c.fillStyle = hand.pale; c.fill(side(level, LIGHT, -edge));
    c.globalAlpha = 1;
    c.strokeStyle = `rgba(${ink},${(Math.min(0.4, 0.13 + l * 0.016) * weight * (strong ? 1 : 0.7) * 0.6).toFixed(3)})`; c.lineWidth = hair * px; c.stroke(path);
  });
  for (const trail of land.trails) paintTrail(c, trail, hand);
  for (const thing of land.things) paintThing(c, thing, hand);
  return pictureOf(out);
}

/** A shallow bed walked clean: lighter earth, a shade on the edge near the light, wide at the mouth and thin at its end. */
export function paintTrail(c: Pen, t: number[], { px, hair, ink, light, dark, pale, sees }: Hand): void {
  const n = t.length / 2, p: number[] = [], grey = Math.round(255 * (light ? 0.07 : 0.13));
  for (const g of [1, -1]) for (let m = 0; m < n; m++) {
    const i = g > 0 ? m : n - 1 - m, a = Math.max(0, i - 1) * 2, b = Math.min(n - 1, i + 1) * 2, dx = t[b] - t[a], dy = t[b + 1] - t[a + 1], l = Math.hypot(dx, dy) || 1, u = i / (n - 1);
    const w = (4.3 - 1.7 * u) * Math.min(1, (1 - u) * 7 + 0.12) * (1 + 0.1 * Math.sin(i * 0.9));
    p.push(t[i * 2] - (dy / l) * w * g, t[i * 2 + 1] + (dx / l) * w * g);
  }
  if (!sees(boxOf(p), 4)) return;
  const bed = new Path2D(), shade = new Path2D(), rim = new Path2D();
  trace(bed, p); sliver(shade, p, LIGHT, -1.5 * px); sliver(shade, p, SHADE, -0.01 * px); sliver(rim, p, SHADE, px);
  c.globalCompositeOperation = "color-dodge"; c.fillStyle = `rgb(${grey},${grey},${grey})`; c.fill(bed); c.globalCompositeOperation = "source-over";
  c.fillStyle = dark; c.fill(shade); c.fillStyle = pale; c.fill(rim);
  c.strokeStyle = `rgba(${ink},0.2)`; c.lineWidth = hair * px; c.stroke(bed);
}

/** Grass, a leaf or a pebble in a few strokes. The small ones come when there is room for them. */
export function paintThing(c: Pen, { kind, x, y, size: t, turn, rank, seed }: Thing, { zoom, px, hair, ink, light, dark, pale, sees }: Hand): void {
  const alpha = Math.max(0, Math.min(1, (zoom * 0.62 + 0.02 - rank) * 6)), line = (a: number) => `rgba(${ink},${a})`;
  if (alpha < 0.02 || !sees([x - 12, y - 12, x + 12, y + 12])) return;
  const next = chance(seed), shadow = (path: Path2D, by: number, angle = 0) => { c.save(); c.rotate(-angle); c.translate(SHADE[0] * px * by, SHADE[1] * px * by); c.rotate(angle); c.fillStyle = dark; c.fill(path); c.restore(); };
  c.save(); c.globalAlpha = alpha; c.translate(x, y); c.lineWidth = hair * px;
  if (kind === "grass") {
    c.strokeStyle = line(light ? 0.66 : 0.6);
    c.beginPath();
    const n = 4 + Math.floor(next() * 4);
    for (let i = 0; i < n; i++) { const u = (i / (n - 1) - 0.5) * 2 + (next() - 0.5) * 0.35, l = t * (1 - 0.34 * u * u) * (0.8 + next() * 0.4), b = u * t * 0.16; c.moveTo(b, 0); c.quadraticCurveTo(b + u * t * 0.12, -l * 0.62, b + u * t * 0.62, -l); }
    c.stroke();
  } else if (kind === "leaf") {
    const path = new Path2D();
    c.rotate(turn);
    path.moveTo(-t, 0); path.bezierCurveTo(-t * 0.5, -t * 0.62, t * 0.35, -t * 0.62, t, 0); path.bezierCurveTo(t * 0.4, t * 0.5, -t * 0.5, t * 0.55, -t, 0);
    shadow(path, 1.6, turn);
    c.fillStyle = light ? "rgb(150,160,92)" : "rgb(98,108,58)"; c.fill(path);
    c.strokeStyle = line(0.7); c.stroke(path);
    c.beginPath(); c.moveTo(-t * 1.35, t * 0.05); c.quadraticCurveTo(0, -t * 0.08, t * 0.9, 0);
    if (zoom > 1.3) for (const v of [-0.45, -0.05, 0.35]) { c.moveTo(v * t, -t * 0.02); c.lineTo((v + 0.24) * t, -t * 0.32); c.moveTo(v * t, 0); c.lineTo((v + 0.24) * t, t * 0.28); }
    c.globalAlpha *= 0.75; c.stroke();
  } else {
    const path = new Path2D(), rim = new Path2D(), flat = 0.62 + next() * 0.2, p: number[] = [], grey = light ? 40 : 62;
    for (let i = 0; i < 7; i++) { const u = (i / 7) * Math.PI * 2, e = t * (0.86 + next() * 0.26); p.push(Math.cos(u) * e, Math.sin(u) * e * flat); }
    trace(path, p); shadow(path, 1.7);
    c.globalCompositeOperation = "color-dodge"; c.fillStyle = `rgb(${grey},${grey},${grey})`; c.fill(path); c.globalCompositeOperation = "source-over";
    sliver(rim, p, LIGHT, -1.1 * px); c.fillStyle = pale; c.fill(rim);
    c.strokeStyle = line(0.45); c.stroke(path);
  }
  c.restore();
}

/** How much grass, how many leaves and how many pebbles each soil has. */
const GROWS = [[0.62, 0.8, 0.95], [0.72, 0.84, 0.97], [0.55, 0.74, 0.94], [0.5, 0.78, 1], [0.6, 0.9, 1], [0.16, 0.3, 0.86], [0.8, 0.9, 1]];
/** Where the small things lie: spread evenly, never on a mouth, a name or a trail. */
export function scatter(hills: Hill[], trails: number[][], grid: Grid): Thing[] {
  const next = chance(77), out: Thing[] = [], gap = 21 * (grid.step / 5), names = Object.keys(SOILS);
  const walked = trails.flatMap((t) => { const l: [number, number][] = []; for (let i = 0; i < t.length; i += 8) l.push([t[i], t[i + 1]]); return l; });
  for (let Y = grid.y + 30; Y < grid.y + grid.step * grid.ny - 30; Y += gap) {
    for (let X = grid.x + 30; X < grid.x + grid.step * grid.nx - 30; X += gap) {
      const x = X + (next() - 0.5) * gap * 1.3, y = Y + (next() - 0.5) * gap * 1.3, s = next(), turn = next() * 6.28, rank = next(), v = next(), seed = (next() * 1e9) | 0;
      let least = 1e9, home: Hill | null = null;
      for (const hill of hills) { const d = Math.hypot(hill.x - x, (hill.y - y) * 1.2) - hill.size * 0.3; if (d < least) [least, home] = [d, hill]; }
      if (!home || v < 0.3) continue;
      const dx = x - home.x, dy = y - home.y;
      if (Math.hypot(dx, dy) < 21 || (Math.abs(dx) < 40 && dy > 0 && dy < 32) || walked.some((p) => Math.abs(p[0] - x) < 11 && Math.abs(p[1] - y) < 11)) continue;
      const [grass, leaves, pebbles] = GROWS[Math.max(0, names.indexOf(home.soil))], kind = s < grass * 0.62 ? "grass" : s < grass * 0.62 + (leaves - grass) * 0.8 ? "leaf" : s < pebbles * 0.86 ? "pebble" : null;
      if (kind) out.push({ kind, x, y, turn, rank: 0.12 + rank * 1.6, seed, size: kind === "grass" ? 5 + v * 4.5 : kind === "leaf" ? 2.8 + v * 1.8 : 1.2 + v * v * 2.6 });
    }
  }
  return out;
}
