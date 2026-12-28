/** What lies in a nest seen by its parts: the leaves outside, the cut pieces, and the fungus garden of each chamber. */
import { chance, clamp, lerp, sheet, TAU, type Pen, type Point } from "./math.ts";
import { INSIDE } from "./soils.ts";

/** The greens of leaves. Each task has one, on the ground, on the way and in its chamber; it is a help, and never says a state. */
const GREENS = ["166,196,104", "118,186,140", "206,204,104", "132,176,178", "190,214,150", "142,168,84", "110,196,112"];
const GREENS_ON_PALE = ["98,130,52", "44,118,78", "128,118,20", "52,108,112", "106,136,60", "84,104,34", "38,124,46"];
export const greenOf = (id: number, light: boolean) => (light ? GREENS_ON_PALE : GREENS)[id % GREENS.length];

// ---------------------------------------------------------------- a leaf on the ground
/** 60 long, from its stem at 0 to its tip at the right. */
const LONG = 60, half = (x: number) => 15.5 * Math.sin(Math.PI * clamp(x / LONG, 0, 1) ** 0.78) ** 0.82;
type LeafShape = { blade: Path2D; veins: Path2D };
const leaves = new Map<number, LeafShape>();
/** `left`: 1 is whole. Ants cut it from the tip on, in round bites. */
function leafShape(left: number): LeafShape {
  const step = Math.round(clamp(left, 0, 1) * 30), had = leaves.get(step);
  if (had) return had;
  const end = step === 30 ? LONG : lerp(5, LONG - 5, step / 30), blade = new Path2D(), veins = new Path2D();
  blade.moveTo(0, 0);
  for (let x = 2; x <= end; x += 2) blade.lineTo(x, -half(x));
  const top = half(end);
  if (step < 30) for (let i = 0; i < 3; i++) { const a = lerp(-top, top, i / 3), b = lerp(-top, top, (i + 1) / 3); blade.quadraticCurveTo(end - 4 - top * 0.42, (a + b) / 2, end + (i === 1 ? -1.5 : 0), b); }
  for (let x = end; x >= 0; x -= 2) blade.lineTo(x, half(x) * 0.94);
  blade.closePath();
  const last = end - (step === 30 ? 2 : 7);
  veins.moveTo(-13, 3); veins.quadraticCurveTo(-5, 1, 0, 0); veins.lineTo(Math.max(1, last), 0);
  for (let x = 8; x < last - 6; x += 7.5) for (const s of [-1, 1]) { const reach = Math.min(9, last - x); veins.moveTo(x, 0); veins.quadraticCurveTo(x + reach * 0.4, s * half(x) * 0.5, x + reach, s * half(x + reach) * 0.84); }
  const made = { blade, veins };
  leaves.set(step, made);
  return made;
}
/** `x`, `y`: where its stem lies. `dir`: the side its tip shows to. `lit`: 0 waits, 1 is at work. */
export function drawLeaf(c: Pen, { x, y, dir, size, left, green, lit, turn = 0, back }: { x: number; y: number; dir: 1 | -1; size: number; left: number; green: string; lit: number; turn?: number; back: string }): void {
  const { blade, veins } = leafShape(left), place = c.getTransform();
  c.translate(x, y); c.scale(dir * size, size); c.rotate(-0.42 + turn);
  c.fillStyle = back; c.fill(blade);
  c.fillStyle = `rgba(${green},${lerp(0.34, 0.62, lit)})`; c.fill(blade);
  c.strokeStyle = `rgba(${green},${lerp(0.75, 1, lit)})`; c.lineWidth = lerp(1.1, 1.5, lit) / size; c.stroke(blade);
  c.strokeStyle = `rgba(${green},${lerp(0.5, 0.85, lit)})`; c.lineWidth = 0.9 / size; c.stroke(veins);
  c.setTransform(place);
}

// ---------------------------------------------------------------- the pieces in a chamber
const HEAP: [x: number, y: number, r: number, turn: number][] = [[0, 0, 6.6, 0.2], [10.5, 0.4, 5.8, 1.4], [-10.5, 0.2, 6, -0.8], [5.4, -8.4, 5.9, 0.7], [-5.6, -8, 6, 2.2], [16.6, 0.6, 4.6, 0.3], [-17, 0.8, 4.7, 1.9], [0.4, -15, 5.2, -0.4]];
/** Cut out in one round bite: a bow, and the bay of the bite before. */
const PIECE = new Path2D("M-1 .35C-1.05-.55-.35-1.1 .35-1C1-.85 1.2-.1 .95 .55C.5 .25-.45 .3-1 .35Z"), VEIN = new Path2D("M-.75 .15Q0-.15 .8-.6M-.15 0L-.35-.7M.3-.22L.3-.8");
const mix = (a: string, b: string, k: number) => { const [p, q] = [a, b].map((s) => s.split(",").map(Number)); return p.map((v, i) => Math.round(lerp(v, q[i], k))).join(); };
const PULP = "236,228,208";
/** `much`: how much of the leaf is there. `chewed`: 0 fresh pieces, 1 one pale ball. The middle of its foot is on x, y. */
export function drawPile(c: Pen, x: number, y: number, size: number, much: number, chewed: number, green: string, alpha = 1): void {
  const count = Math.max(1, Math.round(much * HEAP.length)), close = clamp(chewed * 1.15 - 0.15, 0, 1), color = mix(green, PULP, clamp(chewed * 1.2, 0, 0.9)), place = c.getTransform();
  c.globalAlpha = alpha;
  c.translate(x, y - 6.4 * size); c.scale(size, size);
  for (let i = count - 1; i >= 0; i--) {
    const [px, py, r, turn] = HEAP[i], at = c.getTransform(), R = lerp(r, r * 0.74, close);
    c.translate(px * (1 - close * 0.52), py * (1 - close * 0.46) + close * 1.5); c.rotate(turn); c.scale(R, R);
    c.strokeStyle = INSIDE.cut; c.lineWidth = 2 / R; c.stroke(PIECE);
    c.fillStyle = `rgb(${color})`; c.fill(PIECE);
    if (close < 0.7) { c.strokeStyle = `rgba(26,16,10,${0.55 * (1 - close)})`; c.lineWidth = 0.9 / R; c.stroke(VEIN); }
    c.setTransform(at);
  }
  c.setTransform(place);
  c.globalAlpha = 1;
}

// ---------------------------------------------------------------- the garden
/** Half its width, and its height, in a chamber `room` half wide: quick at first, and then ever slower. It is never so small that nothing is there. */
export const gardenSize = (room: number, delivered: number) => { const k = 1 - Math.exp(-delivered / 45); return { half: Math.max(17, room * lerp(0.24, 0.48, k)), height: Math.max(13, room * lerp(0.17, 0.66, k)) }; };
type Size = ReturnType<typeof gardenSize>;
/** Its top, `u` from -1 to 1 across. */
const crown = ({ height }: Size, u: number, seed: number) => height * Math.max(0, 1 - Math.abs(u) ** 2.6) ** 0.62 * (1 + 0.07 * Math.sin(u * 7 + seed) + 0.05 * Math.sin(u * 15 + seed * 2));
/** The way over its back, for who tends it. */
export const backOf = (size: Size, seed: number): Point[] => Array.from({ length: 25 }, (_, i): Point => { const u = lerp(-0.94, 0.94, i / 24); return [u * size.half, -crown(size, u, seed) + 1.5]; });
/** Where the grain of the n-th task lies, from the middle of its foot. The place stays when more come. */
export function grainAt(size: Size, seed: number, n: number): Point {
  const u = (((n * 0.618 + seed * 0.13) % 1) * 2 - 1) * 0.86, deep = (n * 0.377 + 0.2) % 1;
  return [u * size.half, -crown(size, u, seed) * lerp(0.97, 0.4, deep * deep)];
}
/** As many grains as an eye can count; from there on only the recent ones are drawn, and the garden is what grew. */
export const COUNTED = 24;
const NEWEST = 14;

/** A sponge, as the garden of these ants is: one pale mass full of holes, with the white fuzz of the fungus round it, greener at
 * the top, where the leaf is fresh, and brown at the foot, where it is spent. */
export function paintGarden(size: Size, delivered: number, recent: number, seed: number, scale: number): OffscreenCanvas {
  const pad = 8, W = (size.half + pad) * 2, H = size.height * 1.15 + pad * 2, [canvas, c] = sheet(W * scale, H * scale), next = chance(seed * 53 + 9);
  c.scale(scale, scale); c.translate(W / 2, H - pad); c.lineCap = c.lineJoin = "round";
  // the edge goes in and out as a cauliflower does
  const lumps = Math.max(5, Math.round(size.half / 6)), body = new Path2D(), top = (u: number): Point => [u * size.half, -crown(size, u, seed)];
  body.moveTo(-size.half, 0);
  for (let i = 0; i < lumps; i++) {
    const p = top(lerp(-1, 1, i / lumps)), q = top(lerp(-1, 1, (i + 1) / lumps)), dx = q[0] - p[0], dy = q[1] - p[1], out = 0.3 + next() * 0.2;
    body.bezierCurveTo(p[0] + dx * 0.12 + dy * out, p[1] + dy * 0.12 - dx * out, q[0] - dx * 0.12 + dy * out, q[1] - dy * 0.12 - dx * out, q[0], q[1]);
  }
  body.closePath();
  c.strokeStyle = "rgba(255,250,236,.55)"; c.lineWidth = 0.7; c.beginPath();
  for (let i = 0; i < size.half * 2.4; i++) { const u = next() * 1.9 - 0.95, [x, y] = top(u), a = -Math.PI / 2 + u * 1.1 + (next() - 0.5) * 0.9, l = 4 + next() * 3.4; c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); }
  c.stroke();
  const flesh = c.createLinearGradient(0, -size.height, 0, 0);
  for (const [at, color] of [[0, "#dfe3c2"], [0.35, "#efe6cd"], [0.7, "#dcc8a0"], [1, "#a98a5f"]] as const) flesh.addColorStop(at, color);
  c.strokeStyle = INSIDE.cut; c.lineWidth = 2.4; c.stroke(body);
  c.fillStyle = flesh; c.fill(body);
  c.save(); c.clip(body);
  const gap = clamp(size.half * 0.16, 6.2, 9.5);
  for (let row = 0; row * gap * 0.82 < size.height * 1.1; row++) for (let x = -size.half - gap; x < size.half + gap; x += gap) {
    const X = x + (row % 2) * gap * 0.5 + (next() - 0.5) * gap * 0.55, Y = -3 - row * gap * 0.82 + (next() - 0.5) * gap * 0.5, r = gap * (0.13 + next() ** 1.4 * 0.27), long = 1 + next() * 0.9, turn = (next() - 0.5) * 1.6 + X / size.half, leaf = next();
    if (leaf < 0.3 && -Y > size.height * 0.5) { // what was brought last is still green
      c.fillStyle = `rgba(${GREENS_ON_PALE[Math.floor(next() * 5)]},.75)`; c.beginPath(); c.ellipse(X, Y, r * 1.3, r * 0.8, turn, 0, TAU); c.fill();
      continue;
    }
    c.fillStyle = "rgba(255,253,242,.6)"; c.beginPath(); c.ellipse(X + 0.7, Y + 1, r * long + 0.9, r + 0.9, turn, 0, TAU); c.fill();
    c.fillStyle = "#4a321d"; c.beginPath(); c.ellipse(X, Y, r * long, r, turn, 0, TAU); c.fill();
  }
  c.restore();
  const fresh = Math.min(recent, NEWEST);
  for (let n = delivered > COUNTED ? delivered - fresh : 0; n < delivered; n++) drawGrain(c, ...grainAt(size, seed, n), n >= delivered - fresh ? 1 : 0);
  return canvas;
}
/** One finished task. `fresh`: 1 when it is recent. */
export function drawGrain(c: Pen, x: number, y: number, fresh: number, glow = 0): void {
  const r = lerp(2.7, 3.3, fresh) + glow * 1.6;
  if (fresh) { c.fillStyle = `rgba(${INSIDE.hot},${0.28 + glow * 0.3})`; c.beginPath(); c.arc(x, y, r + 2.4 + glow * 9, 0, TAU); c.fill(); }
  c.fillStyle = fresh ? "#fff6dc" : "#e9d9ae"; c.strokeStyle = "rgba(60,38,20,.85)"; c.lineWidth = 0.9;
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.stroke();
}
