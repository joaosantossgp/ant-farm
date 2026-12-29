/** What one sees through the glass where the soil is dug away: the walls in depth, the gardens, roots and stones, with the light on them.
 * Painted once, point by point, twice as fine as the picture; the page only puts the light of each chamber over it. Runs in the helper. */
import { Parts } from "./body.ts";
import { add, dayAt, insideOf, lampAt, onMound, RIB, RISE, Sheet, type Lamp, type Mound, type V3 } from "./cave.ts";
import { drawParts } from "./draw.ts";
import { chance, clamp, lerp, pictureOf, sheet, soft, TAU, type Pen, type Point } from "./math.ts";
import { forest } from "./matter.ts";
import { grass, surface, type NestOrder } from "./nestGround.ts";
import type { Room } from "./nestPlaces.ts";
import { GROUND } from "./road.ts";
import { colorsOf, GARDEN, INSIDE, rgb, soilAt, SOILS, tones, triple } from "./soils.ts";
import type { Soil } from "./types.ts";

/** One tunnel, or the way into one chamber. `from`: where it is painted from. */
export type Tube = { sheet: Sheet; from: number; room: Room | null; mound: Mound | null; lamp: Lamp | null };
/** The light of a chamber, white, and where it lies in the picture, in its points. */
export type Shine = { id: number; x: number; y: number; picture: ImageBitmap };
/** Under the roof, on the side of the door and near the glass, so that the other end stays dark. */
export const lampOf = (r: Room): Lamp => ({ at: [r.x + Math.sign(r.branch.line.at(-1)![0] - r.x || 1) * r.half * 0.34, r.y - r.tall * 0.6, r.half * 0.1], far: r.half * 1.02 });

// ---------------------------------------------------------------- the skin of the walls, laid flat: it goes round and round along a tunnel
const WIDE = 512, TALL = 300;
function skinOf(soil: Soil, fine: number): { points: Uint8ClampedArray; w: number; h: number } {
  const [out, c] = sheet(WIDE * fine, TALL * fine, true), next = chance(19), wet = rgb(SOILS[Object.hasOwn(SOILS, soil) ? soil : "massape"].wet), w = out.width, h = out.height;
  const tone = (k: number, a = 1) => `rgba(${wet.map((x) => Math.round(clamp(x * k + 14, 0, 255)))},${a})`;
  const twice = (x: number, draw: (x: number) => void) => { draw(x); draw(x < WIDE / 2 ? x + WIDE : x - WIDE); };
  c.scale(w / WIDE, h / TALL); c.fillStyle = tone(1.06); c.fillRect(0, 0, WIDE, TALL);
  for (let i = 0; i < 150; i++) {
    const y = next() * TALL, r = 8 + next() * 24, dark = next() < 0.5, turn = next() * 3;
    twice(next() * WIDE, (x) => { const g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, dark ? tone(0.5, 0.42) : tone(1.6, 0.28)); g.addColorStop(1, dark ? tone(0.5, 0) : tone(1.6, 0)); const at = c.getTransform(); c.translate(x, y); c.rotate(turn); c.scale(1.6, 0.8); c.fillStyle = g; c.fillRect(-r, -r, r * 2, r * 2); c.setTransform(at); });
  }
  // fine lines that go along, so that one sees it is round
  for (let i = 1; i < 13; i++) { c.strokeStyle = `rgba(${INSIDE.line},${i % 4 ? 0.17 : 0.3})`; c.lineWidth = 1; c.beginPath(); for (let x = 0; x <= WIDE; x += 4) c.lineTo(x, (TALL * i) / 13 + Math.sin((x / WIDE) * TAU * 3 + i * 1.9) * 4.4 + Math.sin((x / WIDE) * TAU * 7 + i) * 1.6); c.stroke(); }
  for (let i = 0; i < 620; i++) { const r = 0.5 + next() * 1.1, y = next() * TALL, turn = next() * 3; c.fillStyle = next() < 0.5 ? "rgba(255,236,205,.3)" : "rgba(16,7,2,.5)"; twice(next() * WIDE, (x) => { c.beginPath(); c.ellipse(x, y, r * 1.5, r, turn, 0, TAU); c.fill(); }); }
  const points = c.getImageData(0, 0, w, h).data;
  out.width = out.height = 0;
  return { points, w, h };
}

// ---------------------------------------------------------------- the walls as a net of triangles
/** Of a corner of the net: where it is in the picture, how near, the light of the day and of the lamp, where on the skin, and how far inside of the garden. */
const EACH = 8;
type Net = { corners: Float32Array; faces: Uint32Array; nf: number; top: number; bottom: number };
function netOf({ sheet: s, from, room, mound, lamp }: Tube, { view: { k, x: X0, y: Y0 }, plan }: NestOrder, scale: number): Net {
  const fine = k > 1.6 ? 0.5 : k * scale < 0.8 ? 2 : 1, step = (room ? 3 : RIB) * fine, across = Math.round((room ? 44 : 30) / fine), rows = Math.max(2, Math.ceil((s.length - from) / step)), W = across + 1, at = new Float32Array((rows + 1) * W * 3);
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= across; j++) at.set(s.point(Math.min(s.length, from + i * step), j / across), (i * W + j) * 3);
  const corners = new Float32Array((rows + 1) * W * EACH), get = (i: number, j: number): V3 => { const o = (clamp(i, 0, rows) * W + clamp(j, 0, across)) * 3; return [at[o], at[o + 1], at[o + 2]]; };
  let top = 1e9, bottom = -1e9;
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= across; j++) {
    const p = get(i, j), a = get(i + 1, j), b = get(i - 1, j), c = get(i, j + 1), d = get(i, j - 1), [ax, ay, az] = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], [bx, by, bz] = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
    let up: V3 = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
    const L = (Math.hypot(...up) || 1) * s.hand; up = [up[0] / L, up[1] / L, up[2] / L];
    const v = j / across, m = mound && p[1] > mound.floor - mound.tall * 1.6 && p[1] <= mound.floor + 3 && room && Math.abs(p[0] - room.x) < room.half ? insideOf(mound, p[0], p[2]) : -9;
    // no light gets into the corners, nor under the garden
    const corner = 1 - 0.5 * (Math.exp(-(((v - 0.3) / 0.05) ** 2)) + Math.exp(-(((v - 0.7) / 0.05) ** 2))), dim = m > 0 ? lerp(0.6, 1, soft(m, 0, 0.35)) : corner * (1 - 0.6 * soft(m, -0.7, 0));
    const lit = lamp ? lampAt(lamp, p, up) * dim * soft(i * step, 0, 50) : 0; // nothing of it in the tunnel, so it ends before
    const x = (p[0] * k + X0) * scale * FINE, y = ((p[1] + p[2] * RISE) * k + Y0) * scale * FINE;
    corners.set([x, y, p[2], dayAt(plan, p, up) * dim, lit, (from + i * step) / WIDE, v, m], (i * W + j) * EACH);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  const faces = new Uint32Array(rows * across * 6);
  let nf = 0;
  for (let i = 0; i < rows; i++) for (let j = 0; j < across; j++) {
    const q = i * W + j;
    for (const [a, b, c] of [[q, q + 1, q + W], [q + 1, q + W + 1, q + W]]) {
      const [A, B, C] = [a * EACH, b * EACH, c * EACH], area = (corners[B] - corners[A]) * (corners[C + 1] - corners[A + 1]) - (corners[C] - corners[A]) * (corners[B + 1] - corners[A + 1]);
      if (area * s.hand < -0.001) faces.set([a, b, c], (nf++) * 3); // the side one sees from inside
    }
  }
  return { corners, faces, nf, top, bottom };
}

/** Of a tunnel out of the window. */
const NOTHING: Net = { corners: new Float32Array(0), faces: new Uint32Array(0), nf: 0, top: 1e9, bottom: -1e9 };

// ---------------------------------------------------------------- point by point
/** Twice as fine as the picture, in bands so that it takes little memory. */
const FINE = 2, ROWS = 24;
/** The pictures of a view: all behind the glass by day, and the light of each chamber. */
export function paintCave(order: NestOrder, tubes: Tube[]): { back: ImageBitmap; shines: Shine[] } {
  const { width, height, scale, view, soil, light } = order, { k, x: X0, y: Y0 } = view, W = Math.round(width * scale), H = Math.round(height * scale), W2 = W * FINE, size = W2 * ROWS * FINE;
  const skin = skinOf(soil, clamp(k * 0.9, 1, 2)), hues = colorsOf(light), flesh = GARDEN.flesh.map(rgb);
  const boxes = tubes.map(({ room: r }) => { if (!r) return null; const at = (x: number, y: number): Point => [clamp(Math.round((x * k + X0) * scale), 0, W), clamp(Math.round((y * k + Y0) * scale), 0, H)], { at: [X, Y], far: reach } = lampOf(r), way = r.branch.line.filter(([x, y]) => Math.hypot(x - X, y - Y) < reach * 2 + 9), wide = r.branch.from * 1.6 + 3, [x, y] = at(Math.min(r.x - r.half * 1.15, ...way.map((p) => p[0] - wide)), Math.min(r.y - r.tall * 1.25, ...way.map((p) => p[1] - wide))), [a, b] = at(Math.max(r.x + r.half * 1.15, ...way.map((p) => p[0] + wide)), Math.max(r.floor + r.half * 0.2, ...way.map((p) => p[1] + wide))); return a > x && b > y ? { x, y, w: a - x, h: b - y, data: new Uint8ClampedArray((a - x) * (b - y) * 4) } : null; });
  const [out, c] = sheet(W, H), day = new Uint8ClampedArray(W * ROWS * 4);
  // of the tube at hand, and of all of them
  const near = new Float32Array(size), mine = new Float32Array(size * 2), skins = new Uint8Array(size * 3), far = new Float32Array(size), lights = new Float32Array(size * 2), colors = new Uint8Array(size * 3), whose = new Uint8Array(size);
  const inside = ({ sheet: { ribs }, from }: Tube) => { const at = ribs.slice(Math.floor(from / RIB)).flatMap(({ a, b }) => [a, b]), xs = at.map(([x]) => x * k + X0), ys = at.map(([, y]) => y * k + Y0); return Math.max(...xs) > -9 && Math.min(...xs) < width + 9 && Math.max(...ys) > -9 && Math.min(...ys) < height + 40 * k; };
  const nets = tubes.map((tube) => (inside(tube) ? netOf(tube, order, scale) : NOTHING));
  for (let top = 0; top < H; top += ROWS) {
    const y0 = top * FINE, y1 = Math.min(H, top + ROWS) * FINE;
    far.fill(1); day.fill(0);
    nets.forEach(({ corners: P, faces, nf, top: high, bottom: low }, n) => {
      if (low < y0 || high > y1) return;
      near.fill(-1e9);
      let left = W2, right = 0;
      for (let f = 0; f < nf; f++) {
        const a = faces[f * 3] * EACH, b = faces[f * 3 + 1] * EACH, c = faces[f * 3 + 2] * EACH, ax = P[a], ay = P[a + 1], bx = P[b], by = P[b + 1], cx = P[c], cy = P[c + 1];
        const from = Math.max(y0, Math.ceil(Math.min(ay, by, cy))), to = Math.min(y1 - 1, Math.floor(Math.max(ay, by, cy)));
        if (to < from) continue;
        const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), x1 = Math.min(W2 - 1, Math.floor(Math.max(ax, bx, cx))), area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
        if (x1 < x0) continue;
        if (x0 < left) left = x0; if (x1 > right) right = x1;
        const du = (by - cy) / area, dv = (cy - ay) / area;
        for (let y = from; y <= to; y++) for (let x = x0, u = ((bx - x) * (cy - y) - (cx - x) * (by - y)) / area, v = ((cx - x) * (ay - y) - (ax - x) * (cy - y)) / area; x <= x1; x++, u += du, v += dv) {
          const w = 1 - u - v;
          if (u < -1e-4 || v < -1e-4 || w < -1e-4) continue;
          const i = (y - y0) * W2 + x, z = P[a + 2] * u + P[b + 2] * v + P[c + 2] * w;
          if (z <= near[i]) continue;
          near[i] = z;
          mine[i * 2] = P[a + 3] * u + P[b + 3] * v + P[c + 3] * w; mine[i * 2 + 1] = P[a + 4] * u + P[b + 4] * v + P[c + 4] * w;
          const m = P[a + 7] * u + P[b + 7] * v + P[c + 7] * w, U = P[a + 5] * u + P[b + 5] * v + P[c + 5] * w, t = (Math.min(skin.h - 1, ((P[a + 6] * u + P[b + 6] * v + P[c + 6] * w) * skin.h) | 0) * skin.w + (((U - Math.floor(U)) * skin.w) | 0)) * 4;
          if (m > 0) { const q = (1 - Math.min(1, m)) * 3, e = Math.min(2, q | 0), g = q - e; for (let l = 0; l < 3; l++) skins[i * 3 + l] = flesh[e][l] + (flesh[e + 1][l] - flesh[e][l]) * g; }
          else for (let l = 0; l < 3; l++) skins[i * 3 + l] = skin.points[t + l];
        }
      }
      // where two of them meet one looks through the nearer wall, for there is none
      for (let y = 0; y < y1 - y0; y++) for (let x = left; x <= right; x++) {
        const i = y * W2 + x;
        if (near[i] < -1e8 || near[i] >= far[i]) continue;
        far[i] = near[i]; whose[i] = n; lights[i * 2] = mine[i * 2]; lights[i * 2 + 1] = mine[i * 2 + 1];
        colors[i * 3] = skins[i * 3]; colors[i * 3 + 1] = skins[i * 3 + 1]; colors[i * 3 + 2] = skins[i * 3 + 2];
      }
    });
    for (let Y = top; Y < Math.min(H, top + ROWS); Y++) for (let X = 0; X < W; X++) {
      let count = 0, r = 0, g = 0, b = 0, R = 0, G = 0, B = 0, n = 0;
      for (let q = 0; q < FINE * FINE; q++) {
        const i = ((Y - top) * FINE + (q >> 1)) * W2 + X * FINE + (q & 1);
        if (far[i] >= 1) continue;
        const a = lights[i * 2], l = lights[i * 2 + 1], o = i * 3;
        count++; n = whose[i]; r += colors[o] * a; g += colors[o + 1] * a; b += colors[o + 2] * a; R += colors[o] * l; G += colors[o + 1] * l; B += colors[o + 2] * l;
      }
      if (!count) continue;
      const o = ((Y - top) * W + X) * 4, box = boxes[n];
      day[o] = (r / count) * hues.day[0]; day[o + 1] = (g / count) * hues.day[1]; day[o + 2] = (b / count) * hues.day[2]; day[o + 3] = (255 * count) / (FINE * FINE);
      if (!box || X < box.x || Y < box.y || X >= box.x + box.w || Y >= box.y + box.h) continue;
      const l = ((Y - box.y) * box.w + X - box.x) * 4;
      box.data[l] = (R / count) * PEAK; box.data[l + 1] = (G / count) * PEAK; box.data[l + 2] = (B / count) * PEAK; box.data[l + 3] = day[o + 3];
    }
    c.putImageData(new ImageData(day, W, ROWS), 0, top);
  }
  tidy();

  const px = 1 / k, put = (pen: OffscreenCanvasRenderingContext2D, x: number, y: number) => { pen.setTransform(k * scale, 0, 0, k * scale, X0 * scale - x, Y0 * scale - y); pen.lineCap = pen.lineJoin = "round"; };
  put(c, 0, 0);
  behind(c, order);
  const things = tubes.map((tube) => { const parts = new Parts(); propsOf(tube, parts, px); return parts; });
  tubes.forEach(({ lamp }, n) => drawParts(c, things[n], (p, up) => { const q = dayAt(order.plan, p, up) * 0.9 + (lamp ? 0.05 : 0); return [q * hues.day[0], q * hues.day[1], q * hues.day[2]]; }, px));
  const shines = tubes.flatMap(({ room, lamp }, n): Shine[] => {
    const box = boxes[n];
    boxes[n] = null;
    if (!room || !lamp || !box) return [];
    const [canvas, pen] = sheet(box.w, box.h);
    pen.putImageData(new ImageData(box.data, box.w, box.h), 0, 0); put(pen, box.x, box.y);
    drawParts(pen, things[n], (p, up) => { const q = lampAt(lamp, p, up) * PEAK * 1.1; return [q, q, q]; }, px);
    return [{ id: room.id, x: box.x, y: box.y, picture: pictureOf(canvas) }];
  });
  return { back: pictureOf(out), shines };
}
/** The most a color of a lamp is: its light is kept as many times brighter, and colored by the page. */
export const PEAK = 1.6;
/** Pictures no longer used go at once: they are most of the memory of the painting. */
const tidy = () => (globalThis as { gc?: () => void }).gc?.();

/** Behind all of it: the ground that goes back from the glass, with its grass, and the sky. */
function behind(c: Pen, { plan, width, height, scale, view: { k, x: X0, y: Y0 }, soil, light }: NestOrder): void {
  const left = -X0 / k, right = (width - X0) / k, up = -Y0 / k, tone = tones(light ? "light" : "dark"), high = GROUND * RISE, next = chance(77);
  const line = (by: number, back = false) => { const at: Point[] = []; for (let x = left - 6; x <= right + 6; x += 6) at.push([x, surface(plan, x) - by]); if (back) at.reverse(); for (const p of at) c.lineTo(...p); };
  c.globalCompositeOperation = "destination-over";
  if (plan.tree) {
    const deep = Math.min(height, Math.ceil((plan.base + 12) * k + Y0)), at = c.getTransform();
    if (deep > 0) {
      const [strip, pen] = sheet(width * scale, deep * scale);
      pen.setTransform(at); pen.lineCap = pen.lineJoin = "round";
      forest(pen, plan, width, left, right, up, light);
      c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(strip, 0, 0); c.setTransform(at);
      strip.width = strip.height = 0;
    }
    c.fillStyle = INSIDE.cut; c.fillRect(left, up, right - left, (height - Y0) / k - up);
    c.globalCompositeOperation = "source-over";
    return;
  }
  c.fillStyle = "rgba(20,8,0,.16)"; c.beginPath();
  for (let i = 0; i < width * 0.7; i++) { const x = next() * width, y = surface(plan, x) - next() * (high - 1), r = 0.5 + next() * 1; c.moveTo(x + r * 1.6, y); c.ellipse(x, y, r * 1.6, r * 0.7, 0, 0, TAU); }
  c.fill();
  const g = c.createLinearGradient(0, plan.base - high - 8, 0, plan.base), top = rgb(soilAt(soil, light, 0)), shade = (q: number) => `rgb(${top.map((v) => Math.round(clamp(v * q, 0, 255)))})`;
  g.addColorStop(0, shade(light ? 0.86 : 0.62)); g.addColorStop(1, shade(light ? 1.03 : 1.08));
  c.fillStyle = g; c.beginPath(); line(high); line(-1, true); c.fill();
  c.fillStyle = INSIDE.cut; c.beginPath(); line(0); c.lineTo(right + 6, (height - Y0) / k); c.lineTo(left - 6, (height - Y0) / k); c.fill();
  c.fillStyle = tone.sky; c.fillRect(left, up, right - left, (height - Y0) / k - up);
  c.globalCompositeOperation = "source-over";
  grass(c, plan, width, 7, high - 5, Math.round(width / 20), `rgba(${triple(tone.edge)},.4)`, 3, 1 / k);
  grass(c, plan, width, 10, high * 0.45, Math.round(width / 104), `rgba(${triple(tone.edge)},.4)`, 21, 1 / k);
}

// ---------------------------------------------------------------- what lies there
/** Few things, each with a reason: roots hold the roof, stones stayed when they dug, drops show where it is damp, and the garden is a sponge. */
function propsOf({ sheet: s, from, room, mound }: Tube, out: Parts, px: number): void {
  const next = chance(43 + (room ? room.seat * 17 : 0)), root = [150, 112, 74], stone = [122, 98, 80], end = s.length;
  const stoneAt = (d: number, v: number, r: number) => {
    const { p, along, over, up } = s.place(d, v), by = (q: V3, k: number): V3 => [q[0] * k, q[1] * k, q[2] * k];
    if (mound && insideOf(mound, p[0], p[2]) > -0.5) return;
    out.ball(add(p, up, r * 0.15), by(along, r * 1.35), by(over, r), by(up, r * 0.6), stone);
  };
  const rootAt = (d: number, v: number, wide: number, steps: number, way: V3, long: number) => {
    let p = s.point(d, v, true), w = way, r = wide;
    for (let i = 0; i < steps; i++) { const q = add(p, w, long * (0.8 + next() * 0.4)), thin = r * 0.8; out.rod(p, q, r, thin, root); if (i > 0 && next() < 0.45) out.rod(q, add(q, [(next() - 0.5) * long * 1.5, long * (0.7 + next() * 0.8), next() * long]), thin * 0.5, 0.2, root); p = q; r = thin; w = [w[0] + (next() - 0.5) * 0.7, w[1] + 0.12, w[2] + (next() - 0.5) * 0.3]; }
  };
  if (!room) {
    for (let d = from + 60; d < end - 40; d += 70 + next() * 90) stoneAt(d, 0.36 + next() * 0.28, 1.6 + next() * 3.4);
    for (let d = from + 46; d < end * 0.4; d += 60 + next() * 90) rootAt(d, next() < 0.5 ? 0.3 : 0.7, 0.9 + next() * 0.7, 3, [0.2 * (next() - 0.5), 1, 0.2], 6);
    return;
  }
  const g = room.half, high = s.point(end - g, 0.05, true)[1] > s.point(end - g, 0.95, true)[1], v = (up: number) => (high ? up : 1 - up);
  stoneAt(end - g * (0.34 + next() * 0.1), v(0.4), g * 0.045); stoneAt(end - g * 1.72, v(0.36), g * 0.034); stoneAt(end - g * 0.24, v(0.14), g * 0.03);
  for (const [d, wide, steps] of [[0.6 + next() * 0.3, 0.017, 5], [0.7 + next() * 0.3, 0.011, 4], [1.3 + next() * 0.4, 0.01, 3]]) rootAt(end - g * d, v(0.78 + next() * 0.06), g * wide, steps, [(next() - 0.5) * 0.7, 0.9, 0.2], g * 0.045);
  for (let i = 0; i < 6; i++) { const p = s.point(end - g * (0.3 + next() * 0.7), v(0.58 + next() * 0.24), true), r = g * (0.005 + next() * 0.006); out.ball(add(p, [0, 1, 1]), [r, 0, 0], [0, r * 1.5, 0], [0, 0, r], [206, 226, 232], 0); }
  if (!mound) return;
  const hole = rgb(GARDEN.hole), rim = GARDEN.fuzz.split(",").map(Number), size = (mound.half + mound.tall) / 2;
  for (let i = clamp(size * 6 * Math.min(2, 1 / px), 60, 380); i > 0; i--) {
    const a = next() * TAU, k = Math.sqrt(1 - next() ** 2) * 0.97, leaf = next() < 0.2 && k < 0.6, { p, along, over, up } = onMound(mound, Math.cos(a) * k, Math.sin(a) * k), r = Math.max(0.55 * px, size * (0.012 + next() ** 2 * 0.045)), long = 1 + next() * 0.7, t = next() * 3, x = add([along[0] * Math.cos(t), along[1] * Math.cos(t), along[2] * Math.cos(t)], over, Math.sin(t)), y = add([-along[0] * Math.sin(t), -along[1] * Math.sin(t), -along[2] * Math.sin(t)], over, Math.cos(t));
    // where the leaf is fresh it is greener
    for (const [wide, lift, color] of leaf ? [[r * 1.3, 0.1, GARDEN.deep[Math.floor(next() * 5)].split(",").map(Number)] as const] : [[r + Math.max(0.5 * px, r * 0.3), 0.05, rim] as const, [r, 0.3, hole] as const]) out.ball(add(p, up, lift), [x[0] * wide * long, x[1] * wide * long, x[2] * wide * long], [y[0] * wide, y[1] * wide, y[2] * wide], [up[0] * 0.2, up[1] * 0.2, up[2] * 0.2], color as number[], 0);
  }
}
