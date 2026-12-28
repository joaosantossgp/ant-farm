/** The land in the same side view as the nest (#68): hills one behind the other, each project a mound on one of them with the
 * first hollows of its nest under the grass. `placeHills` and `crest` are pure; the rest runs in the helper. */
import type { Grid } from "./contours.ts";
import { around, linesOf, pathOf, specks, type Dug, type Line } from "./earth.ts";
import { openView, type Heights, type Hill, type View } from "./ground.ts";
import { chance, lerp, pictureOf, soft, TAU, type Point } from "./math.ts";
import { glow, outline, shine } from "./nestGround.ts";
import type { Room, Tunnel } from "./nestPlaces.ts";
import { caveOf, flame, inkOn, INSIDE, mix, rgb, soilAt, triple } from "./soils.ts";
import type { State } from "./plates.ts";
import type { Soil } from "./types.ts";

/** What a mound tells the helper besides its place: its row, what goes on in it and how many run. */
export type Mound = Hill & { row: number; state: State; runs: number };
export type Row = { y: number; s: number };
const GAP = 198, MIDDLE = 800;
/** The rows, the nearest first: each further one is higher, smaller and closer to the next. */
export function rowsFor(count: number): Row[] {
  const n = count <= 3 ? 1 : count <= 8 ? 2 : count <= 18 ? 3 : count <= 28 ? 4 : Math.ceil(count / 9), out: Row[] = [];
  let y = 560;
  for (let i = 0; i < n; i++) { const s = Math.max(0.6, 1 - i * 0.075); out.push({ y, s }); y -= 150 * s; }
  return out;
}
/** The line of a hill without its mounds. */
export const crest = (x: number, row: number, { y, s }: Row) => y + s * (21 * Math.sin(x * 0.0043 + row * 2.1) + 8 * Math.sin(x * 0.0127 + row * 4.4) + 1.6 * Math.sin(x * 0.041 + row));
export const riseOf = (size: number, s: number) => (11 + size * 0.15) * s;
const widthOf = (size: number, s: number) => (20 + size * 0.24) * s;

export type Seat = { at: Point; row: number; s: number };
/** Who has a star sits in the middle of the nearest hill; the others follow in the order of the list. */
export function placeHills(plots: { id: string; star: number | null }[], size: (i: number) => number): Map<string, Seat> {
  const rows = rowsFor(plots.length), each = Math.ceil(plots.length / rows.length), seats: { x: number; row: number }[] = [];
  let left = plots.length;
  rows.forEach((_, row) => { const n = Math.min(each, Math.ceil(left / (rows.length - row))); left -= n; for (let i = 0; i < n; i++) seats.push({ row, x: MIDDLE + (i - (n - 1) / 2 + (row % 2 ? 0.25 : -0.25) * +(rows.length > 1)) * GAP + 13 * Math.sin(i * 2.7 + row * 1.9) }); });
  seats.sort((a, b) => a.row * 170 + Math.abs(a.x - MIDDLE) - b.row * 170 - Math.abs(b.x - MIDDLE));
  const order = plots.map((plot, i) => ({ plot, i })).sort((a, b) => (a.plot.star ?? 1e6 + a.i) - (b.plot.star ?? 1e6 + b.i));
  return new Map(order.map(({ plot, i }, n) => { const { x, row } = seats[n], r = rows[row]; return [plot.id, { at: [x, crest(x, row, r) - riseOf(size(i), r.s)], row, s: r.s }]; }));
}
/** The line of a hill with the mounds on it. */
const surfaceOf = (row: number, r: Row, mounds: { x: number; size: number }[]) => (x: number) => mounds.reduce((y, m) => { const d = (x - m.x) / widthOf(m.size, r.s); return Math.abs(d) < 3 ? y - riseOf(m.size, r.s) * Math.exp(-(d ** 2)) : y; }, crest(x, row, r));
/** The way out of a mouth to one side, along the grass. */
export function roadOf(at: Point, row: number, s: number, count: number, size: number, way: 1 | -1): Point[] {
  const line = surfaceOf(row, rowsFor(count)[row], [{ x: at[0], size }]);
  return Array.from({ length: 30 }, (_, i): Point => { const x = at[0] + way * (3 + i * 3.1) * s; return [x, line(x)]; });
}

type Nest = { mound: Mound; tunnels: Tunnel[]; rooms: (Room & { state: "runs" | "waits" | "failed" | "empty" })[] };
/** The first hollows: one way down, and up to four chambers beside it. */
function nestOf(mound: Mound, s: number, top: (x: number) => number): Nest {
  const { x, y, turn, state, runs } = mound, next = chance((turn * 1e6) | 0), side = next() < 0.5 ? 1 : -1, count = Math.max(2, Math.min(4, runs + +(state === "need" || state === "failed")));
  const down = [0, 22, 46, 70, 92].slice(0, count + 1), line = smooth([[x, y - 2 * s], ...down.slice(1).map((d, i): Point => [x + ((i % 2 ? 1 : -1) * (3 + next() * 5) + 2 * side) * s, y + d * s])]);
  const rooms = Array.from({ length: count }, (_, i): Nest["rooms"][number] => {
    const way = (i % 2 ? -1 : 1) * side, half = (17 - i * 1.1 + next() * 2) * s, tall = half * 0.62, X = x + way * (34 + next() * 5) * s, Y = Math.max(y + (27 + i * 20.5 + next() * 4) * s, Math.max(top(X - half), top(X + half)) + tall + 7 * s);
    const from = line.reduce((a, b) => (Math.abs(b[1] - Y + 9 * s) < Math.abs(a[1] - Y + 9 * s) ? b : a)), door: Point = [X - way * half * 0.9, Y + half * 0.1];
    const first = i === 0 && state === "need" ? "waits" : i === 0 && state === "failed" ? "failed" : i - +(state === "need" || state === "failed") < runs ? "runs" : "empty";
    return { id: i, seat: ((turn * 97) | 0) + i, x: X, y: Y, half, tall, floor: Y + half * 0.34, state: first, branch: { line: smooth([from, [lerp(from[0], door[0], 0.5), lerp(from[1], door[1], 0.35)], door]), from: 3.3 * s, to: 3 * s } };
  });
  return { mound, tunnels: [{ line, from: 5 * s, to: 2.6 * s }], rooms };
}
function smooth(p: Point[]): Point[] {
  const out: Point[] = [], all = [p[0], ...p, p.at(-1)!];
  for (let i = 1; i < all.length - 2; i++) for (let j = 0; j < 6; j++) { const t = j / 6, at = (q: 0 | 1) => 0.5 * (2 * all[i][q] + (all[i + 1][q] - all[i - 1][q]) * t + (2 * all[i - 1][q] - 5 * all[i][q] + 4 * all[i + 1][q] - all[i + 2][q]) * t * t + (3 * all[i][q] - all[i - 1][q] - 3 * all[i + 1][q] + all[i + 2][q]) * t ** 3); out.push([at(0), at(1)]); }
  return [...out, p.at(-1)!];
}

const LEVELS = [7, 17, 29, 43, 59];
let land: { rows: (Row & { nests: Nest[]; lines: Line[]; top(x: number): number })[] } = { rows: [] };
export function raiseHills({ hills, count = hills.length }: Heights): Float32Array[][] {
  const mounds = hills as Mound[], a = Math.min(600, ...mounds.map((m) => m.x)) - 160, b = Math.max(1000, ...mounds.map((m) => m.x)) + 160;
  land = { rows: rowsFor(count).map((row, i) => {
    const own = mounds.filter((m) => m.row === i), top = surfaceOf(i, row, own), nests = own.map((m) => nestOf(m, row.s, top)), step = 4, grid: Grid = { x: a, y: row.y - 70, step, nx: Math.ceil((b - a) / step), ny: 70 };
    const dug = nests.flatMap(({ tunnels, rooms }): Dug[] => [
      ...[...tunnels, ...rooms.map((r) => r.branch)].flatMap(({ line, from }) => line.slice(1).map((p, q) => ({ x: line[q][0], y: line[q][1], X: p[0], Y: p[1], r: from, k: 1 / row.s }))),
      ...rooms.map((r) => ({ x: r.x - r.half + r.tall, y: r.y, X: r.x + r.half - r.tall, Y: r.y, r: r.tall, k: 1 / row.s }))]);
    return { ...row, nests, lines: dug.length ? linesOf(around(dug, grid, 80, 5), grid, LEVELS) : [], top };
  }) };
  return hills.map(() => []);
}

/** The air between the hills, that makes the far ones paler. */
const HAZE = { dark: "#6d5240", light: "#f3e7d6" }, SKY = { dark: ["#15100c", "#33241b", "#64483a"], light: ["#fbf6ec", "#f6ecdd", "#efdfc9"] };
export function paintHills(view: View): ImageBitmap {
  const { x, y, zoom, width, height, light } = view, { out, c, hand } = openView(view), { px } = hand, mode = light ? "light" : "dark", left = x - width / 2 / zoom, right = x + width / 2 / zoom, bottom = y + height / 2 / zoom, top = y - height / 2 / zoom;
  const last = land.rows.at(-1) ?? { y: 560, s: 1 }, sky = c.createLinearGradient(0, last.y - 330, 0, last.y - 10), step = Math.max(2, 3 * px);
  SKY[mode].forEach((color, i) => sky.addColorStop(i / 2, color)); c.fillStyle = sky; c.fillRect(left, top, right - left, bottom - top);
  const warm = glow(INSIDE.hot), red = glow(INSIDE.need);
  /** What is under a line, down to where the next hill has covered it. */
  const under = (line: (X: number) => number, up = 0, end = bottom + 9) => { const path = new Path2D(); path.moveTo(left - 9, end); for (let X = left - 9; X <= right + 9; X += step) path.lineTo(X, line(X) - up); path.lineTo(right + 9, end); path.closePath(); return path; };
  // hills where nobody lives
  for (const [i, a] of [[3, 0.92], [2, 0.76], [1, 0.6]]) {
    const r = { y: last.y - i * 37 - 14, s: 1.05 }, line = (X: number) => crest(X * 1.35 + i * 400, i + 7, r), g = c.createLinearGradient(0, r.y - 40, 0, r.y + 90), near = mix(soilAt(null, light, 0.1), HAZE[mode], a);
    for (const [up, k] of [[7, 0.07], [3, 0.1]]) { c.fillStyle = `rgba(14,6,0,${light ? k * 0.5 : k})`; c.fill(under(line, up, r.y + 70)); }
    g.addColorStop(0, near); g.addColorStop(1, mix(near, SKY[mode][light ? 0 : 1], 0.45)); c.fillStyle = g; c.fill(under(line, 0, last.y + 60));
  }
  const n = land.rows.length;
  for (let i = n - 1; i >= 0; i--) paintRow(c, i, n > 1 ? i / (n - 1) : 0);
  return pictureOf(out);

  function paintRow(c: OffscreenCanvasRenderingContext2D, i: number, away: number): void {
    const row = land.rows[i], { s, nests } = row, air = away * (light ? 0.62 : 0.5), tone = (soil: Soil | null, depth: number) => mix(soilAt(soil, light, depth), HAZE[mode], air), end = i ? Math.min(bottom + 9, row.y + 215 * s) : bottom + 9, path = under(row.top, 0, end), ink = triple(inkOn(tone(null, 0)));
    // each hill is a sheet laid over the one behind
    for (const [up, a] of [[9, 0.1], [5, 0.14], [2, 0.2]]) { c.fillStyle = `rgba(14,6,0,${light ? a * 0.55 : a})`; c.fill(under(row.top, up * s, row.y + 45 * s)); }
    c.save(); c.clip(path);
    const deep = c.createLinearGradient(0, row.y - 30 * s, 0, row.y + 270 * s);
    for (let q = 0; q <= 10; q++) deep.addColorStop(q / 10, tone(null, q / 10));
    c.fillStyle = deep; c.fillRect(left, row.y - 80, right - left, Math.max(0, end - row.y + 90));
    for (const { mound: m } of nests) if (hand.sees([m.x - 120, m.y - 60, m.x + 120, m.y + 170])) {
      const color = rgb(tone(m.soil, 0)), dark = rgb(tone(m.soil, 0.5));
      c.save(); c.translate(m.x, m.y + 26 * s); c.scale(1, 0.92);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 104 * s);
      g.addColorStop(0, `rgba(${color},.96)`); g.addColorStop(0.42, `rgba(${color.map((v, q) => lerp(v, dark[q], 0.25))},.82)`); g.addColorStop(1, `rgba(${dark},0)`);
      c.fillStyle = g; c.fillRect(-110 * s, -110 * s, 220 * s, 220 * s); c.restore();
    }
    row.lines.forEach((line, q) => { const far = LEVELS.length - 1 - q, shape = pathOf(line, hand); c.fillStyle = `rgba(255,240,215,${light ? 0.05 : 0.022})`; c.fill(shape); c.strokeStyle = `rgba(${ink},${(0.3 * (1 - far / 5.4) * (1 - away * 0.4)).toFixed(3)})`; c.lineWidth = 0.9 * px; c.stroke(shape); });
    c.strokeStyle = `rgba(${ink},${0.3 * (1 - away * 0.5)})`; c.lineWidth = px; c.setLineDash([9 * px, 5 * px]); c.beginPath();
    for (let X = left - 9; X <= right + 9; X += step * 2) c.lineTo(X, crest(X, i, row) + (118 + 6 * Math.sin(X * 0.013 + i)) * s);
    c.stroke(); c.setLineDash([]);
    if (i === 0) specks(c, view);
    for (const nest of nests) if (hand.sees([nest.mound.x - 80, nest.mound.y - 60, nest.mound.x + 80, nest.mound.y + 140])) paintNest(c, nest, s, tone);
    c.restore();
    // the grass, and the line of the ground, open where a mouth is
    c.strokeStyle = `rgba(${ink},${0.85 - away * 0.25})`; c.lineWidth = 1.1 * px; c.beginPath();
    for (let X = left - 9, open = true; X <= right + 9; X += Math.min(step, 1.5)) { const hole = nests.some(({ mound: m }) => Math.abs(X - m.x) < 5.6 * s); if (hole) { open = true; continue; } if (open) { c.moveTo(X, row.top(X)); open = false; } else c.lineTo(X, row.top(X)); }
    c.stroke();
    c.strokeStyle = `rgba(${ink},${0.5 - away * 0.2})`; c.lineWidth = 0.9 * px; c.beginPath();
    for (let q = Math.floor(left / 21); q <= right / 21; q++) {
      const next = chance(q * 7919 + i * 104729), X = (q + next()) * 21;
      if (next() < 0.25 || nests.some(({ mound: m }) => Math.abs(X - m.x) < widthOf(m.size, s) * 1.15)) continue;
      const Y = row.top(X);
      for (let j = 0; j < 3; j++) { const bx = X + j * 2.1 * s; c.moveTo(bx, Y); c.quadraticCurveTo(bx + (next() - 0.5) * 2.4 * s, Y - 5 * s, bx + ((j - 1) * 4 + (next() - 0.5) * 4) * s, Y - (6 + next() * 6) * s); }
    }
    c.stroke();
  }
  function paintNest(c: OffscreenCanvasRenderingContext2D, { mound, tunnels, rooms }: Nest, s: number, tone: (soil: Soil | null, depth: number) => string): void {
    const cave = caveOf(mound.soil), shapes = rooms.map((r) => ({ r, path: outline(r) }));
    const hollow = (more: number, color: string) => {
      c.strokeStyle = c.fillStyle = color;
      for (const { line, from, to } of [...tunnels, ...rooms.map((r) => r.branch)]) { const n = line.length - 1; for (let i = 0; i < n; i++) { c.lineWidth = 2 * (lerp(from, to, i / n) * (1 + 0.09 * Math.sin(i * 0.9 + mound.turn)) + more); c.beginPath(); c.moveTo(...line[i]); c.lineTo(...line[i + 1]); c.stroke(); } }
      for (const { path } of shapes) { c.fill(path); if (more > 0) { c.lineWidth = more * 2; c.stroke(path); } }
    };
    for (const { r, path } of shapes) {
      if (r.state === "runs") shine(c, warm, r.x, r.y, r.half * 2.9, light ? 0.5 : 0.62, light);
      else if (r.state !== "empty") { shine(c, red, r.x, r.y, r.half * 3.2, light ? 0.5 : 0.7, light); c.strokeStyle = flame(tone(mound.soil, 0.2)); c.lineWidth = (r.state === "waits" ? 9 : 6) * Math.max(px, 0.6 * s); c.stroke(path); }
    }
    // a nest where nothing goes on is drawn more softly, so that the others are found first
    const edge = inkOn(tone(mound.soil, 0.1)); hollow(1.15 * px, mound.state === "quiet" ? mix(edge, tone(mound.soil, 0.2), 0.45 * (1 - soft(zoom, 1.1, 2))) : edge); hollow(0, cave);
    for (const { r, path } of shapes) if (r.state !== "empty") {
      const color = r.state === "runs" ? INSIDE.hot : r.state === "waits" ? INSIDE.need : INSIDE.failed, g = c.createRadialGradient(r.x, r.floor - r.tall * 0.3, 0, r.x, r.floor - r.tall * 0.3, r.half * 1.05), strong = lerp(0.85, 0.34, soft(zoom, 1, 2.4));
      c.save(); c.clip(path); g.addColorStop(0, `rgba(${color},${strong})`); g.addColorStop(1, `rgba(${color},${strong * 0.35})`); c.fillStyle = g; c.fill(path); c.strokeStyle = `rgb(${color})`; c.lineWidth = Math.max(2.4 * px, 2.2 * s); c.stroke(path); c.restore();
    } else if (zoom > 1.2) { // a small garden
      const next = chance(r.seat); c.save(); c.clip(path);
      for (let j = 0; j < 16; j++) { const a = next() * 2 - 1, z = r.half * 0.08 * (1 + next()); c.beginPath(); c.arc(r.x + a * r.half * 0.5, r.floor - z * 0.6 - next() * (1 - a * a) * r.half * 0.4, z, 0, TAU); c.strokeStyle = `rgba(${INSIDE.line},.4)`; c.lineWidth = 0.8 * px; c.stroke(); }
      c.restore();
    }
  }
}
