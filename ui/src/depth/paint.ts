/** What is painted once and never moves by itself: the skin of the cave, the soil at the glass, and for the painted version
 * the cave itself with its light. Runs in the helper of this page. */
import { chance, clamp, lerp, pictureOf, sheet, TAU, type Pen } from "../scene/math.ts";
import { strokeLevel } from "../scene/contours.ts";
import { distances } from "../scene/nestGround.ts";
import { GARDEN, INSIDE, inkOn, rgb, soilAt, SOILS, tones, triple } from "../scene/soils.ts";
import type { Soil } from "../scene/types.ts";
import { Parts } from "./body.ts";
import { add, BACK, DOOR, END, GARDEN_AT, GROUND, HIGH, light as lightAt, LIP, mesh, opening, place, point, seen, SKIN, type V3 } from "./cave.ts";
import { drawParts } from "./draw.ts";

/** The window, and how the world lies in it: a point of the world times `k`, moved by `x`, `y`, in points of the picture. */
export type View = { width: number; height: number; k: number; x: number; y: number };
export type Ask = { view: View; soil: Soil; light: boolean; /** Paint the cave too. */ whole: boolean };
export type Painted = { front: ImageBitmap; skin?: ImageBitmap; back?: ImageBitmap; warm?: ImageBitmap; red?: ImageBitmap; box: [x: number, y: number, w: number, h: number] };
/** Color of the day outside, and of the lamp when the chamber works and when it calls. */
export const colorsOf = (light: boolean) => ({ day: light ? [0.98, 0.95, 0.92] : [0.66, 0.62, 0.6], warm: [1.32, 0.96, 0.66], red: [1.6, 0.68, 0.44] });
export const REST = { x: 0, y: 0 };

// ---------------------------------------------------------------- the skin of the cave, laid flat
export function paintSkin(soil: Soil, light: boolean): OffscreenCanvas {
  const [W, H, G] = SKIN, [out, c] = sheet(W, H + G), next = chance(19), sx = W / (END - LIP), sy = H / 575, wet = rgb(SOILS[soil].wet), wide = END - LIP, tall = 575;
  const tone = (k: number, a = 1) => `rgba(${wet.map((x) => Math.round(clamp(x * k + 14, 0, 255)))},${a})`;
  const gx = GARDEN_AT.d - LIP, gy = GARDEN_AT.v * tall, gw = GARDEN_AT.half, gh = GARDEN_AT.across * tall;
  // what is soft is painted small and drawn large: a blur takes seconds here
  const [low, q] = sheet(W / 12, H / 12); q.setTransform(low.width / wide, 0, 0, low.height / tall, 0, 0);
  q.fillStyle = tone(1.02); q.fillRect(0, 0, wide, tall);
  for (let i = 0; i < 170; i++) { q.fillStyle = next() < 0.5 ? tone(0.62, 0.3) : tone(1.5, 0.2); q.beginPath(); q.ellipse(next() * wide, next() * tall, 10 + next() * 46, 6 + next() * 20, next() * 3, 0, TAU); q.fill(); }
  // it is damp at the bottom of the chamber
  q.fillStyle = "rgba(24,10,4,.5)"; q.beginPath(); q.ellipse(wide * 0.93, tall * 0.2, 120, 170, 0, 0, TAU); q.fill();
  // no light gets into the corners, nor under the garden
  q.strokeStyle = "rgba(14,6,2,.42)"; q.lineWidth = 24; q.beginPath(); for (let x = -20; x <= wide + 20; x += 20) q.lineTo(x, tall * (0.285 + 0.012 * Math.sin(x * 0.03))); q.stroke();
  q.fillStyle = "rgba(12,5,2,.8)"; q.beginPath(); q.ellipse(gx + 8, gy, gw + 17, gh + 19, 0, 0, TAU); q.fill();
  c.imageSmoothingQuality = "high"; c.drawImage(low, 0, 0, W, H); low.width = low.height = 0;
  c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip(); c.scale(sx, sy); c.lineCap = "round";
  // fine lines that go along, so that one sees it is round
  for (let i = 1; i < 15; i++) { c.strokeStyle = `rgba(${INSIDE.line},${i % 4 ? 0.19 : 0.32})`; c.lineWidth = 0.9; c.beginPath(); for (let x = 0; x <= wide; x += 7) c.lineTo(x, (tall * i) / 15 + Math.sin(x * 0.017 + i * 1.9) * 7 + Math.sin(x * 0.043 + i) * 2.4); c.stroke(); }
  for (let i = 0; i < 230; i++) { const r = 0.8 + next() * 1.4; c.fillStyle = next() < 0.5 ? "rgba(255,236,205,.3)" : "rgba(16,7,2,.5)"; c.beginPath(); c.ellipse(next() * wide, next() * tall, r * 1.5, r, next() * 3, 0, TAU); c.fill(); }
  // the garden: a pale sponge, greener where the leaf is fresh
  const flesh = c.createRadialGradient(gx - 24, gy + gh * 0.1, 4, gx, gy, gw);
  GARDEN.flesh.forEach((color, i) => flesh.addColorStop([0, 0.45, 0.8, 1][i], color));
  c.fillStyle = flesh; c.beginPath();
  c.ellipse(gx, gy, gw * 1.03, gh * 1.04, 0, 0, TAU); c.fill(); c.strokeStyle = INSIDE.cut; c.lineWidth = 1.6; c.stroke();
  // where the leaf is fresh it is greener; the holes are not painted here but lie on it, in `props`
  for (let i = 0; i < 60; i++) { const a = next() * TAU, k = Math.sqrt(next()) * 0.9; c.fillStyle = `rgba(${GARDEN.deep[Math.floor(next() * 5)]},.22)`; c.beginPath(); c.ellipse(gx + Math.cos(a) * gw * k, gy + Math.sin(a) * gh * k, 3 + next() * 9, 2 + next() * 4, next() * 3, 0, TAU); c.fill(); }
  c.restore();
  // the ground outside, from above
  c.save(); c.translate(0, H); c.beginPath(); c.rect(0, 0, W, G); c.clip();
  const top = rgb(soilAt(soil, light, 0)); c.fillStyle = `rgb(${top})`; c.fillRect(0, 0, W, G);
  for (let i = 0; i < 900; i++) { const x = next() * W, y = next() * G, r = 0.6 + next() * 1.6; c.fillStyle = next() < 0.5 ? "rgba(255,240,215,.2)" : "rgba(20,8,0,.24)"; c.beginPath(); c.ellipse(x, y, r * 1.5, r, 0, 0, TAU); c.fill(); }
  c.restore();
  return out;
}

// ---------------------------------------------------------------- what lies there: roots, stones, drops, crumbs
export function grain(out: Parts, d: number, v: number, bright: number): void { const { p, up } = place(d, v), r = 3.7; out.ball(add(p, up, 1.6), [r, 0, 0], [0, r, 0], [0, 0, r], [255 * bright, 246 * bright, 220 * bright]); }
/** Few things, each with a reason: roots hold the roof, stones stayed when they dug, drops show where it is damp, crumbs the way. */
export function props(out: Parts): void {
  const next = chance(43), root = [150, 112, 74], stone = [122, 98, 80];
  const from = (d: number, v: number, wide: number, steps: number, way: V3) => {
    let p = point(d, v, true), w = way, r = wide;
    for (let i = 0; i < steps; i++) { const q = add(p, w, 11 + next() * 5), thin = r * 0.8; out.rod(p, q, r, thin, root); if (i > 0 && next() < 0.45) out.rod(q, add(q, [(next() - 0.5) * 22, 9 + next() * 12, next() * 14], 1), thin * 0.5, 0.4, root); p = q; r = thin; w = [w[0] + (next() - 0.5) * 0.7, w[1] + 0.12, w[2] + (next() - 0.5) * 0.3]; }
  };
  from(DOOR + 330, 0.8, 4.2, 6, [0.35, 0.9, 0.2]); from(DOOR + 352, 0.78, 2.8, 4, [-0.2, 0.9, 0.2]); from(DOOR + 172, 0.86, 2.4, 3, [0.1, 1, 0]);
  for (const [d, v, r] of [[DOOR - 130, 0.52, 13], [DOOR - 104, 0.58, 7], [DOOR + 236, 0.5, 11], [END - 120, 0.42, 14], [LIP + 128, 0.55, 9], [END - 92, 0.16, 8], [DOOR + 16, 0.36, 6]]) {
    const { p, along, over, up } = place(d, v);
    out.ball(add(p, up, r * 0.15), [along[0] * r * 1.35, along[1] * r * 1.35, along[2] * r * 1.35], [over[0] * r, over[1] * r, over[2] * r], [up[0] * r * 0.6, up[1] * r * 0.6, up[2] * r * 0.6], stone);
  }
  for (let i = 0; i < 9; i++) { const p = point(END - 60 - next() * 150, 0.56 + next() * 0.28, true), r = 1.6 + next() * 1.9; out.ball(add(p, [0, 1, 1]), [r, 0, 0], [0, r * 1.5, 0], [0, 0, r], [206, 226, 232], 0); }
  // the garden is a sponge: its holes, with a pale rim
  const hole = rgb(GARDEN.hole), rim = GARDEN.fuzz.split(",").map(Number);
  for (let i = 0; i < 330; i++) {
    const a = next() * TAU, k = Math.sqrt(1 - next() ** 2) * 0.98, { p, along, over, up } = place(GARDEN_AT.d + Math.cos(a) * k * GARDEN_AT.half, GARDEN_AT.v + Math.sin(a) * k * GARDEN_AT.across), r = 1.3 + next() ** 2 * 4.6, long = 1 + next() * 0.7, t = next() * 3, x = add([along[0] * Math.cos(t), along[1] * Math.cos(t), along[2] * Math.cos(t)], over, Math.sin(t)), y = add([-along[0] * Math.sin(t), -along[1] * Math.sin(t), -along[2] * Math.sin(t)], over, Math.cos(t));
    for (const [wide, lift, color] of [[r + 1, 0.2, rim], [r, 1.2, hole]] as const) out.ball(add(p, up, lift), [x[0] * wide * long, x[1] * wide * long, x[2] * wide * long], [y[0] * wide, y[1] * wide, y[2] * wide], [up[0] * 0.3, up[1] * 0.3, up[2] * 0.3], color as number[], 0);
  }
  // one grain for each task delivered, the recent ones brighter
  for (let i = 0; i < 31; i++) { const a = next() * TAU, r = Math.sqrt(next()) * 0.8; grain(out, GARDEN_AT.d + Math.cos(a) * r * GARDEN_AT.half, GARDEN_AT.v + Math.sin(a) * r * GARDEN_AT.across, i > 25 ? 1 : 0.8); }
  for (let i = 0; i < 110; i++) {
    const d = lerp(LIP - 330, DOOR + 96, next()), v = 0.05 + next() * 0.17, { p, along, over, up } = place(d, v), r = 1.1 + next() * 1.7, green = GARDEN.greens[Math.floor(next() * 3)].split(",").map(Number);
    out.ball(add(p, up, 0.6), [along[0] * r * 1.5, along[1] * r * 1.5, along[2] * r * 1.5], [over[0] * r, over[1] * r, over[2] * r], [up[0] * 0.8, up[1] * 0.8, up[2] * 0.8], green, 0);
  }
}
/** A blade of grass and its shade, at the back of the ground and at the glass. */
export function grass(c: Pen, z: number, many: number, ink: string, a: number, seed: number, flat = false): void {
  const next = chance(seed); c.strokeStyle = `rgba(${ink},${a})`; c.lineWidth = 1; c.beginPath();
  for (let i = 0; i < many; i++) {
    const at: V3 = [-300 + next() * 2000, GROUND, z - next() * 12], [x, y] = flat ? at : seen(at, REST), k = 0.8 + next() * 0.7;
    if (z === 0 && x > 850 && x < 1240) continue;
    for (let j = 0; j < 4; j++) { c.moveTo(x + j * 2.4, y); c.quadraticCurveTo(x + j * 2.4 + (next() - 0.5) * 3, y - 8 * k, x + j * 2.4 + (j - 1.5) * 5 + (next() - 0.5) * 5, y - (11 + next() * 10) * k); }
  }
  c.stroke();
}

// ---------------------------------------------------------------- the soil at the glass, with what was dug left out
export function trail(c: Pen | Path2D, points: [number, number][]): void { points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); }
export function paintFront({ view: { width: W, height: H, k, x, y }, soil, light }: Ask): OffscreenCanvas {
  const [out, c] = sheet(W, H), left = -x / k, right = (W - x) / k, bottom = (H - y) / k, tall = bottom - GROUND, at = (Y: number) => soilAt(soil, light, clamp((Y - GROUND) / tall, 0, 1)), ink = triple(inkOn(at(GROUND))), next = chance(5);
  c.setTransform(k, 0, 0, k, x, y); c.lineCap = c.lineJoin = "round";
  const deep = c.createLinearGradient(0, GROUND, 0, bottom);
  for (let i = 0; i <= 20; i++) deep.addColorStop(i / 20, soilAt(soil, light, i / 20));
  c.fillStyle = deep; c.fillRect(left, GROUND, right - left, tall);
  // the lines of the nest of today: at equal distance from what was dug
  const g = 3, w = Math.ceil((right - left) / g) + 2, h = Math.ceil((bottom + 40) / g) + 2, [low, m] = sheet(w, h, true), hole = opening();
  m.setTransform(1 / g, 0, 0, 1 / g, -left / g, 40 / g); m.fillStyle = "#fff"; m.beginPath(); trail(m, hole); m.fill();
  const far = distances(m.getImageData(0, 0, w, h).data, w, h, g), level = (i: number) => 13 + i * 17 + i * i * 1.1, paint = m.createImageData(w, h);
  for (let i = 0; i < far.length; i++) { const a = 1 - Math.min(1, far[i] / 250), shade = Math.exp(-far[i] / 11); const up = Math.max(0, a - 0.5) * (light ? 0.31 : 0.17), down = Math.max(0, 0.5 - a) * (light ? 0.2 : 0.27) + shade * 0.4, all = up + down || 1; paint.data.set([lerp(20, 255, up / all), lerp(8, 240, up / all), lerp(1, 215, up / all), all * 255], i * 4); }
  m.setTransform(1, 0, 0, 1, 0, 0); m.putImageData(paint, 0, 0);
  c.save(); c.beginPath(); c.rect(left, GROUND, right - left, tall); c.clip();
  c.drawImage(low, left - g / 2, -40 - g / 2, w * g, h * g); low.width = low.height = 0;
  for (let i = 0; i < 1500; i++) { const r = 0.5 + next() * 1.4; c.fillStyle = next() < 0.5 ? "rgba(255,240,215,.13)" : "rgba(20,8,0,.2)"; c.beginPath(); c.ellipse(lerp(left, right, next()), GROUND + 6 + next() * tall, r * 1.5, r, next() * 3, 0, TAU); c.fill(); }
  c.translate(left, -40);
  for (let n = 0; n < 10; n++) { c.strokeStyle = `rgba(${ink},${0.25 * (1 - n / 11) * (n % 4 ? 0.7 : 1.2)})`; c.lineWidth = n % 4 ? 0.9 : 1.15; strokeLevel(c, far, w, h, g, level(n)); }
  c.translate(-left, 40);
  for (const [d, a] of [[0.2, 0.42], [0.62, 0.3]]) { const Y = GROUND + d * tall; c.strokeStyle = `rgba(${ink},${a})`; c.lineWidth = 1; c.setLineDash([9, 5]); c.beginPath(); for (let X = left; X <= right; X += 8) c.lineTo(X, Y + Math.sin(X * 0.008 + d * 9) * 9 + Math.sin(X * 0.023 + d * 4) * 3); c.stroke(); c.setLineDash([]); }
  // stones in the cut: lit at the upper left, with a shade at the lower right
  for (let i = 0; i < 26; i++) {
    const X = lerp(left, right, next()), Y = GROUND + 36 + next() * (tall - 50), r = 3 + next() ** 2 * 15, j = clamp(Math.floor((Y + 40) / g), 0, h - 1) * w + clamp(Math.floor((X - left) / g), 0, w - 1);
    if (far[j] < r + 16) continue;
    const t = next() * 3, base = at(Y);
    c.fillStyle = "rgba(14,6,2,.4)"; c.beginPath(); c.ellipse(X + 2.4, Y + 3.2, r * 1.3, r * 0.9, t, 0, TAU); c.fill();
    c.fillStyle = base; c.beginPath(); c.ellipse(X, Y, r * 1.3, r * 0.9, t, 0, TAU); c.fill(); c.fillStyle = "rgba(205,190,170,.26)"; c.fill(); c.strokeStyle = `rgba(${ink},.5)`; c.lineWidth = 0.9; c.stroke();
    c.fillStyle = "rgba(255,244,222,.16)"; c.beginPath(); c.ellipse(X - r * 0.36, Y - r * 0.3, r * 0.66, r * 0.4, t, 0, TAU); c.fill();
  }
  // small roots under the grass
  for (let i = 0; i < 17; i++) {
    let X = lerp(left, right, next()), Y = GROUND, a = Math.PI / 2 + (next() - 0.5) * 0.7, r = 1.5 + next() * 2.2;
    if (Math.abs(X - 960) < 120) continue;
    for (let n = 4 + next() * 9; n > 0; n--) { const A = X + Math.cos(a) * 13, B = Y + Math.sin(a) * 13; c.strokeStyle = "rgba(18,8,3,.45)"; c.lineWidth = r + 1.4; c.beginPath(); c.moveTo(X + 1, Y + 1); c.lineTo(A + 1, B + 1); c.stroke(); c.strokeStyle = "rgba(196,158,112,.62)"; c.lineWidth = r; c.beginPath(); c.moveTo(X, Y); c.lineTo(A, B); c.stroke(); if (next() < 0.4) { c.lineWidth = r * 0.45; c.beginPath(); c.moveTo(A, B); c.lineTo(A + (next() - 0.5) * 26, B + 8 + next() * 12); c.stroke(); } X = A; Y = B; r *= 0.86; a += (next() - 0.5) * 0.8; }
  }
  c.restore();
  c.globalCompositeOperation = "destination-out"; c.beginPath(); trail(c, hole); c.fill(); c.globalCompositeOperation = "source-over";
  // the thickness of the soil at the glass: the side that looks to the light is lit
  const inner = opening(LIP, 8);
  for (let i = 1; i < hole.length; i++) {
    const [a, b, p, q] = [hole[i - 1], hole[i], inner[i], inner[i - 1]], dx = p[0] - b[0], dy = p[1] - b[1], n = Math.hypot(dx, dy) || 1, l = clamp((dx * -0.6 + dy * -0.8) / n, 0, 1), Y = Math.max(GROUND, b[1]);
    if (Math.min(a[1], b[1]) < GROUND - 1) continue;
    c.fillStyle = `rgb(${rgb(at(Y)).map((v) => Math.round(clamp(v * (0.42 + l * 0.95), 0, 255)))})`; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.lineTo(...p); c.lineTo(...q); c.closePath(); c.fill(); c.strokeStyle = c.fillStyle; c.lineWidth = 0.7; c.stroke();
  }
  c.save(); c.beginPath(); c.rect(left, GROUND - 0.5, right - left, tall); c.clip();
  c.strokeStyle = `rgb(${INSIDE.line})`; c.lineWidth = 1.7; c.beginPath(); trail(c, hole); c.stroke(); c.restore();
  const line = triple(tones(light ? "light" : "dark").edge), low0 = hole[0][0], high0 = hole.find(([, Y], i) => i > hole.length / 2 && Y <= GROUND + 2)?.[0] ?? low0;
  c.strokeStyle = `rgba(${line},.85)`; c.lineWidth = 1.2; c.beginPath(); c.moveTo(left, GROUND); c.lineTo(high0, GROUND); c.moveTo(low0, GROUND); c.lineTo(right, GROUND); c.stroke();
  grass(c, 0, 34, line, 0.55, 8);
  return out;
}

// ---------------------------------------------------------------- the cave with its light, point by point, once
function paintCave({ view: { width: W, height: H, k, x, y }, soil, light }: Ask, box: Painted["box"]): [ImageBitmap, ImageBitmap, ImageBitmap] {
  const { points, faces } = mesh(4), skin = paintSkin(soil, light), sw = skin.width, sh = skin.height, tex = skin.getContext("2d")!.getImageData(0, 0, sw, sh).data, n = points.length / 8, P = new Float32Array(n * 5);
  skin.width = skin.height = 0; tidy();
  // twice as fine as the picture, in bands so that it takes little memory
  const N = 2, W2 = W * N, ROWS = 64;
  for (let i = 0; i < n; i++) { const o = i * 8, p: V3 = [points[o], points[o + 1], points[o + 2]], [X, Y] = seen(p, REST), [day, lamp] = lightAt(p, [points[o + 3], points[o + 4], points[o + 5]]); P.set([(X * k + x) * N, (Y * k + y) * N, p[2], Math.min(1.02, day), lamp], i * 5); }
  const colors = colorsOf(light), parts = new Parts(), [lx, ly, lw, lh] = box, byDay = new Uint8ClampedArray(W * H * 4), byLamp = new Uint8ClampedArray(lw * lh * 4);
  const near = new Float32Array(W2 * ROWS * N), rgbs = new Uint8ClampedArray(W2 * ROWS * N * 3), lights = new Float32Array(W2 * ROWS * N * 2), day = [0, 0, 0], lamp = [0, 0, 0];
  for (let top = 0; top < H; top += ROWS) {
    const from = top * N, to = Math.min(H, top + ROWS) * N; near.fill(-1e9);
    for (let f = 0; f < faces.length; f += 3) {
      const [a, b, c] = [faces[f] * 5, faces[f + 1] * 5, faces[f + 2] * 5], y0 = Math.max(from, Math.floor(Math.min(P[a + 1], P[b + 1], P[c + 1]))), y1 = Math.min(to - 1, Math.ceil(Math.max(P[a + 1], P[b + 1], P[c + 1])));
      const area = y1 < y0 ? 0 : (P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[c] - P[a]) * (P[b + 1] - P[a + 1]);
      if (!area) continue;
      const [A, B, C] = [faces[f] * 8 + 6, faces[f + 1] * 8 + 6, faces[f + 2] * 8 + 6], x0 = Math.max(0, Math.floor(Math.min(P[a], P[b], P[c]))), x1 = Math.min(W2 - 1, Math.ceil(Math.max(P[a], P[b], P[c])));
      for (let Y = y0; Y <= y1; Y++) for (let X = x0; X <= x1; X++) {
        const u = ((P[b] - X) * (P[c + 1] - Y) - (P[c] - X) * (P[b + 1] - Y)) / area, v = ((P[c] - X) * (P[a + 1] - Y) - (P[a] - X) * (P[c + 1] - Y)) / area, w = 1 - u - v;
        if (u < -0.001 || v < -0.001 || w < -0.001) continue;
        const i = (Y - from) * W2 + X, z = P[a + 2] * u + P[b + 2] * v + P[c + 2] * w;
        if (z <= near[i]) continue;
        near[i] = z;
        const t = (Math.min(sh - 1, ((points[A + 1] * u + points[B + 1] * v + points[C + 1] * w) * sh) | 0) * sw + Math.min(sw - 1, ((points[A] * u + points[B] * v + points[C] * w) * sw) | 0)) * 4;
        rgbs[i * 3] = tex[t]; rgbs[i * 3 + 1] = tex[t + 1]; rgbs[i * 3 + 2] = tex[t + 2];
        lights[i * 2] = P[a + 3] * u + P[b + 3] * v + P[c + 3] * w; lights[i * 2 + 1] = P[a + 4] * u + P[b + 4] * v + P[c + 4] * w;
      }
    }
    for (let Y = top; Y < Math.min(H, top + ROWS); Y++) for (let X = 0; X < W; X++) {
      let count = 0; day.fill(0); lamp.fill(0);
      for (let q = 0; q < N * N; q++) { const i = ((Y - top) * N + (q >> 1)) * W2 + X * N + (q & 1); if (near[i] < -1e8) continue; count++; for (let e = 0; e < 3; e++) { day[e] += rgbs[i * 3 + e] * lights[i * 2]; lamp[e] += rgbs[i * 3 + e] * lights[i * 2 + 1]; } }
      if (!count) continue;
      const o = (Y * W + X) * 4, inside = X >= lx && Y >= ly && X < lx + lw && Y < ly + lh, l = ((Y - ly) * lw + X - lx) * 4;
      for (let e = 0; e < 3; e++) { byDay[o + e] = (day[e] / count) * colors.day[e]; if (inside) byLamp[l + e] = lamp[e] / count; }
      byDay[o + 3] = (255 * count) / (N * N); if (inside) byLamp[l + 3] = byDay[o + 3];
    }
  }
  props(parts); tidy();
  const layer = (which: "day" | "warm" | "red"): ImageBitmap => {
    const [bx, by, bw, bh] = which === "day" ? [0, 0, W, H] : box, [out, c] = sheet(bw, bh), image = c.createImageData(bw, bh), to = image.data, hue = colors[which], l = which === "day" ? 0 : 1;
    if (which === "day") to.set(byDay); else for (let i = 0; i < to.length; i += 4) { for (let e = 0; e < 3; e++) to[i + e] = byLamp[i + e] * hue[e]; to[i + 3] = byLamp[i + 3]; }
    c.putImageData(image, 0, 0);
    c.setTransform(k, 0, 0, k, x - bx, y - by); c.lineCap = "round";
    if (which === "day") {
      const { sky, edge } = tones(light ? "light" : "dark"); c.globalCompositeOperation = "destination-over"; c.fillStyle = INSIDE.cut; c.fillRect(-x / k, GROUND, W / k, H / k); c.fillStyle = sky; c.fillRect(-x / k, -y / k, W / k, H / k); c.globalCompositeOperation = "source-over";
      grass(c, -BACK, 60, triple(edge), 0.4, 3); grass(c, -BACK * 0.55, 13, triple(edge), 0.4, 21);
    }
    drawParts(c, parts, REST, (p, up) => { const q = lightAt(p, up)[l] * 1.1, dim = l ? 0 : 0.24; return [q * hue[0] + dim, q * hue[1] + dim, q * hue[2] + dim]; }, 1, true);
    const picture = pictureOf(out); tidy(); return picture;
  };
  return [layer("day"), layer("warm"), layer("red")];
}

/** Where the light of the chamber falls. */
const boxOf = ({ width, height, k, x, y }: View): Painted["box"] => { const a = Math.max(0, Math.floor(120 * k + x)), b = Math.max(0, Math.floor(178 * k + y)), c = Math.min(width, Math.ceil(1060 * k + x)), d = Math.min(height, Math.ceil((HIGH - 110) * k + y)); return [a, b, c - a, d - b]; };
/** Pictures no longer used go at once: they are most of the memory of the painting. The window asks for `gc` in `ant_farm/__main__.py`. */
const tidy = () => (globalThis as { gc?: () => void }).gc?.();
/** The cave is painted a little larger than the window, for it moves behind the glass. */
export const PAD = 16;
export function paint(ask: Ask): Painted {
  const { width, height, k, x, y } = ask.view, behind = { ...ask, view: { width: width + PAD * 2, height: height + PAD * 2, k, x: x + PAD, y: y + PAD } }, box = boxOf(behind.view), front = pictureOf(paintFront(ask));
  tidy();
  if (!ask.whole) return { front, box, skin: pictureOf(paintSkin(ask.soil, ask.light)) };
  const [back, warm, red] = paintCave(behind, box);
  return { front, box, back, warm, red };
}
