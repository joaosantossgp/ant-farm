/** What lies round a nest that is a tree (#248): a low strip of forest at dusk, soil in layers with stones and roots, and the haze over what is
 * farther behind the glass. All of it is drawn here, with no picture from elsewhere. Runs in the helper, once for each view. */
import { chance, clamp, lerp, sheet, TAU, type Pen, type Point } from "./math.ts";
import { surface, type NestOrder } from "./nestGround.ts";
import type { NestPlan } from "./nestPlaces.ts";
import { GROUND } from "./road.ts";
import { RISE } from "./cave.ts";
import { forestOf, MATTER, rgb, soilAt } from "./soils.ts";

// ---------------------------------------------------------------- the soil
/** Crumbs, on a tile that fits to itself at every side. Made once for as long as the helper lives. */
const SIDE = 256;
let crumbs: OffscreenCanvas | null = null;
function crumbsTile(): OffscreenCanvas {
  if (crumbs) return crumbs;
  const [canvas, c] = sheet(SIDE, SIDE), next = chance(61);
  for (let i = 0; i < 1500; i++) {
    const x = next() * SIDE, y = next() * SIDE, r = 0.5 + next() ** 3 * 3.4, turn = next() * 3;
    c.fillStyle = `rgba(${next() < 0.45 ? MATTER.pale : MATTER.dark},${0.05 + next() * 0.1})`;
    for (const X of [x, x - SIDE, x + SIDE]) for (const Y of [y, y - SIDE, y + SIDE]) { if (X < -9 || Y < -9 || X > SIDE + 9 || Y > SIDE + 9) continue; c.beginPath(); c.ellipse(X, Y, r * 1.4, r, turn, 0, TAU); c.fill(); }
  }
  return (crumbs = canvas);
}
/** Where each layer begins, from the grass (0) to the bottom (1), and how much darker it is than the bare soil. Never paler: names would stand out less. */
export const LAYERS: [from: number, darker: number][] = [[0.05, 0], [0.19, 0.14], [0.36, 0.05], [0.56, 0.17], [0.79, 0.08]];
type Ground = { plan: NestPlan; left: number; right: number; bottom: number; deepest: number };
const layerAt = ({ plan: { base }, deepest }: Ground, from: number, x: number) => base + from * (deepest - base) + Math.sin(x * 0.006 + from * 13) * 9 + Math.sin(x * 0.019 + from * 5) * 3.5;
/** Laid on the bare soil, before anything is dug. */
export function layers(c: Pen, ground: Ground): void {
  const { plan: { base }, left, right, bottom } = ground;
  // the first one is what rots under the leaves
  [[-0.1, 0.3], ...LAYERS].forEach(([from, darker], i) => {
    const line = (at: number) => { const points: Point[] = []; for (let x = left - 8; x <= right + 8; x += 8) points.push([x, layerAt(ground, at, x)]); return points; };
    c.fillStyle = `rgba(${MATTER.dark},${darker})`; c.beginPath();
    for (const p of [...line(from), ...line(LAYERS[i]?.[0] ?? 1.2).reverse()]) c.lineTo(...p);
    c.fill();
  });
  c.fillStyle = c.createPattern(crumbsTile(), "repeat")!; c.fillRect(left, base - 22, right - left, bottom - base + 22);
}
/** `width`: of the window, so that every view has the same ones. `farAt`: how far a point is from what was dug. */
export function stonesAndRoots(c: Pen, ground: Ground, width: number, color: (y: number) => string, farAt: (x: number, y: number) => number): void {
  const { plan, deepest } = ground, { base, mouth } = plan, depth = deepest - base, next = chance(83);
  const roots: [from: Point, to: Point, r: number][] = [];
  /** `many` steps of a root from there on, thinner at each; now and then a small one leaves it. */
  const grow = (x: number, y: number, a: number, r: number, many: number, twig: boolean) => {
    for (let n = many; n > 0; n--) {
      const X = x + Math.cos(a) * 8, Y = y + Math.sin(a) * 8;
      roots.push([[x, y], [X, Y], r]);
      if (!twig && next() < 0.34) grow(X, Y, a + (next() < 0.5 ? -1 : 1) * (0.5 + next() * 0.5), r * 0.5, 2 + next() * 4, true);
      x = X; y = Y; r *= twig ? 0.8 : 0.93; a = lerp(a, Math.PI / 2, 0.08) + (next() - 0.5) * 0.55;
    }
  };
  for (let i = Math.round(width / 34); i > 0; i--) { const x = next() * width, r = 0.8 + next() ** 2 * 3.6; if (Math.abs(x - mouth) > 60) grow(x, surface(plan, x) + 1, Math.PI / 2 + (next() - 0.5) * 0.9, r, 5 + next() * r * 8, false); }
  // the shade of all of them first, and then each over it, or one would see where the steps meet
  for (const [ink, wide, more, off] of [[`rgba(${MATTER.dark},.4)`, 2, 1.2, 0.8], [`rgb(${MATTER.root})`, 2, 0, 0], [`rgba(${MATTER.pale},.16)`, 0.7, 0, -0.5]] as const) {
    c.strokeStyle = ink;
    for (const [from, to, r] of roots) { c.lineWidth = r * wide + more; c.beginPath(); c.moveTo(from[0] + off, from[1] + off); c.lineTo(to[0] + off, to[1] + off); c.stroke(); }
  }
  for (let i = Math.round((width * depth) / 6500); i > 0; i--) {
    // most of them lie where one layer ends
    const x = next() * width, layer = LAYERS[Math.floor(next() * LAYERS.length)][0], y = next() < 0.6 ? layerAt(ground, layer, x) + (next() - 0.5) * 16 : base + 24 + next() * (depth - 30), r = 1.8 + next() ** 3 * 15, turn = next() * 3, flat = 0.6 + next() * 0.25, bumps = [next() * 6, next() * 6];
    if (y < base + 22 || farAt(x, y) < r * 1.4 + 9) continue;
    const at = c.getTransform(), edge = (grow: number, dx = 0, dy = 0) => { c.beginPath(); for (let k = 0; k < 20; k++) { const q = (k / 20) * TAU, e = r * grow * (1 + 0.1 * Math.sin(q * 2 + bumps[0]) + 0.07 * Math.sin(q * 3 + bumps[1])); c.lineTo(dx + Math.cos(q) * e * 1.3, dy + Math.sin(q) * e * flat); } c.closePath(); };
    c.translate(x, y); c.rotate((turn - 1.5) * 0.5);
    c.fillStyle = `rgba(${MATTER.dark},.42)`; edge(1.08, r * 0.14, r * 0.2); c.fill();
    c.fillStyle = color(y); edge(1); c.fill();
    const g = c.createLinearGradient(-r * 0.7, -r, r * 0.7, r); g.addColorStop(0, `rgba(${MATTER.stone},.42)`); g.addColorStop(0.55, `rgba(${MATTER.stone},.17)`); g.addColorStop(1, `rgba(${MATTER.dark},.34)`);
    c.fillStyle = g; c.fill();
    c.setTransform(at);
  }
}

// ---------------------------------------------------------------- the haze
/** Over what is `back` behind the glass, the ants there included: darker, and its lines softer. It begins a little way into the branch, not in the main
 * tunnel. `shapes`: what is open of that branch and its chambers. */
export function haze(c: Pen, { plan, width, height, scale, view: { k, x: X0, y: Y0 }, soil, light }: NestOrder, shapes: Point[][], back: number): void {
  // half of the points are enough, and make it soft
  const s = scale / 2, [veil, pen] = sheet(width * s, height * s), side = Math.sign(shapes[0][Math.floor(shapes[0].length / 4)][0] - plan.mouth) || 1, ys = shapes.flat().map(([, y]) => y), deep = (Math.min(...ys) + Math.max(...ys)) / 2;
  pen.setTransform(k * s, 0, 0, k * s, X0 * s, Y0 * s); pen.lineJoin = "round"; pen.lineWidth = 3;
  pen.fillStyle = pen.strokeStyle = `rgb(${rgb(soilAt(soil, light, clamp((deep - plan.base) / (plan.height - plan.base), 0, 1))).map((v) => Math.round(v * 0.5))})`;
  for (const shape of shapes) { pen.beginPath(); for (const p of shape) pen.lineTo(...p); pen.closePath(); pen.fill(); pen.stroke(); }
  const from = plan.mouth + side * 24, g = pen.createLinearGradient(from, 0, from + side * 70, 0);
  g.addColorStop(0, "#000"); g.addColorStop(1, "transparent");
  pen.globalCompositeOperation = "destination-out"; pen.fillStyle = g; pen.fillRect(...(side > 0 ? [plan.mouth - 60, plan.base - 90, 154, plan.height * 2] : [plan.mouth - 94, plan.base - 90, 154, plan.height * 2]) as [number, number, number, number]);
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 0.36 * back; c.drawImage(veil, 0, 0, Math.round(width * scale), Math.round(height * scale)); c.globalAlpha = 1;
  veil.width = veil.height = 0;
}

// ---------------------------------------------------------------- the forest
/** One plant: a few fronds that bend out, each with its small leaves in pairs. */
function fern(c: Pen, x: number, y: number, size: number, next: () => number): void {
  const many = 5 + Math.floor(next() * 3);
  for (let i = 0; i < many; i++) {
    const lean = (((i + 0.5) / many) * 2 - 1) * 1.05 + (next() - 0.5) * 0.25, long = size * (0.8 + next() * 0.35), end: Point = [x + Math.sin(lean) * long * 1.1, y - Math.cos(lean) * long * 0.72], bend: Point = [x + Math.sin(lean) * long * 0.4, y - long * 0.95];
    const on = (t: number): Point => [(1 - t) ** 2 * x + 2 * t * (1 - t) * bend[0] + t * t * end[0], (1 - t) ** 2 * y + 2 * t * (1 - t) * bend[1] + t * t * end[1]];
    c.moveTo(x, y); c.quadraticCurveTo(...bend, ...end);
    for (let t = 0.2; t < 0.98; t += 0.055) {
      const p = on(t), q = on(t + 0.02), L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, dx = (q[0] - p[0]) / L, dy = (q[1] - p[1]) / L, reach = long * 0.24 * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.2)) ** 0.8;
      for (const s of [-1, 1]) { c.moveTo(...p); c.lineTo(p[0] + (dx * 0.5 - dy * s) * reach, p[1] + (dy * 0.5 + dx * s) * reach + reach * 0.12); }
    }
  }
}
/** A dry leaf that lies flat. */
function litter(c: Pen, x: number, y: number, r: number, turn: number, color: string): void {
  const dx = Math.cos(turn) * r, dy = Math.sin(turn) * r * 0.4, wx = -Math.sin(turn) * r * 0.8, wy = Math.cos(turn) * r * 0.4;
  c.fillStyle = color; c.beginPath(); c.moveTo(x - dx, y - dy); c.quadraticCurveTo(x + wx, y + wy, x + dx, y + dy); c.quadraticCurveTo(x - wx, y - wy, x - dx, y - dy); c.fill();
  c.strokeStyle = `rgba(${MATTER.dark},.5)`; c.lineWidth = 0.6; c.beginPath(); c.moveTo(x - dx, y - dy); c.lineTo(x + dx, y + dy); c.stroke();
}
/** The strip behind the glass, over all the width of the window: dusk in both modes, and darker than a chamber with its lamp. `up`: where the window begins. */
export function forest(c: Pen, plan: NestPlan, width: number, left: number, right: number, up: number, light: boolean): void {
  const { base, mouth } = plan, high = GROUND * RISE, tone = forestOf(light), next = chance(91), top = (x: number) => surface(plan, x);
  const line = (by: number) => { c.beginPath(); for (let x = left - 6; x <= right + 6; x += 6) c.lineTo(x, top(x) - by); };
  const sky = c.createLinearGradient(0, base - 120, 0, base - high); sky.addColorStop(0, tone.high); sky.addColorStop(1, tone.low);
  c.fillStyle = sky; c.fillRect(left - 6, up, right - left + 12, base + 20 - up);
  for (let i = Math.round(width / 58); i > 0; i--) {
    const x = next() * width, w = 5 + next() ** 2 * 26, lean = (next() - 0.5) * 14, g = c.createLinearGradient(x - w, 0, x + w, 0), dark = rgb(tone.trunk), a = 0.35 + next() * 0.55;
    g.addColorStop(0, `rgba(${dark},0)`); g.addColorStop(0.4, `rgba(${dark},${a})`); g.addColorStop(0.6, `rgba(${dark},${a})`); g.addColorStop(1, `rgba(${dark},0)`);
    c.fillStyle = g; c.beginPath(); c.moveTo(x - w + lean, up); c.lineTo(x + w + lean, up); c.lineTo(x + w * 1.15, base); c.lineTo(x - w * 1.15, base); c.fill();
  }
  c.lineWidth = 1; c.strokeStyle = tone.far; c.beginPath();
  for (let i = Math.round(width / 26); i > 0; i--) { const x = next() * width; fern(c, x, top(x) - high + 2, 15 + next() * 17, next); }
  c.stroke();
  const floor = c.createLinearGradient(0, base - high - 8, 0, base); floor.addColorStop(0, tone.floor[0]); floor.addColorStop(1, tone.floor[1]);
  c.fillStyle = floor; line(high); c.lineTo(right + 6, base + 20); c.lineTo(left - 6, base + 20); c.fill();
  for (let i = Math.round(width / 5); i > 0; i--) {
    // smaller farther away
    const x = next() * width, far = next(), y = top(x) - 1 - far * (high - 2), r = lerp(5.5, 2.4, far) * (0.7 + next() * 0.6);
    if (next() < 0.36) { c.fillStyle = tone.moss[Math.floor(next() * 2)]; c.beginPath(); c.ellipse(x, y, r * 2.6, r * 0.75, 0, 0, TAU); c.fill(); }
    else litter(c, x, y, r, next() * TAU, tone.litter[Math.floor(next() * 3)]);
  }
  c.lineWidth = 1.2; c.strokeStyle = tone.near; c.beginPath();
  for (let i = Math.round(width / 74); i > 0; i--) { const x = next() * width; if (Math.abs(x - mouth) > 84) fern(c, x, top(x) - high * (0.5 + next() * 0.4), 19 + next() * 16, next); }
  c.stroke();
  // the loose soil they brought out
  for (let i = 0; i < 260; i++) { const a = (next() + next() - 1) * 96, x = mouth + a, y = top(x) - next() * high * 0.7 * Math.exp(-((a / 60) ** 2)), r = 0.8 + next() ** 2 * 2.4; c.fillStyle = `rgba(${next() < 0.5 ? tone.heap : MATTER.dark},${0.35 + next() * 0.4})`; c.beginPath(); c.ellipse(x, y, r * 1.3, r, 0, 0, TAU); c.fill(); }
  c.globalCompositeOperation = "destination-out"; line(-1); c.lineTo(right + 6, base + 60); c.lineTo(left - 6, base + 60); c.fill(); c.globalCompositeOperation = "source-over";
}
/** Moss and a few dry leaves at the glass, low, so that nobody who walks there is hidden. */
export function moss(c: Pen, plan: NestPlan, width: number, light: boolean): void {
  const tone = forestOf(light), next = chance(12);
  for (let x = 0; x < width; x += 2 + next() * 4) {
    const r = 1.4 + next() * 2.4, near = Math.abs(x - plan.mouth);
    if (near < 40 || Math.sin(x * 0.021) + Math.sin(x * 0.053 + 1) < -0.5) continue;
    c.fillStyle = tone.moss[Math.floor(next() * 2)]; c.beginPath(); c.ellipse(x, surface(plan, x) + 1.4, r * 1.5, r, 0, 0, TAU); c.fill();
  }
  for (let i = Math.round(width / 60); i > 0; i--) { const x = next() * width; if (Math.abs(x - plan.mouth) > 50) litter(c, x, surface(plan, x) + 1, 3 + next() * 3, next() * 0.8 - 0.4, tone.litter[Math.floor(next() * 3)]); }
}
