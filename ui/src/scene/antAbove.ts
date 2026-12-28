/** An ant seen from above, on the land: heart-shaped head wider than the body, spines on the back, a waist of two knots,
 * bent feelers. 84 units long, facing +x. Three feet always hold the ground, and they do not slide: the step is counted
 * by the way walked. */
import { lerp, TAU, type Pen } from "./math.ts";

const BODY = [
  "M-16.5 0C-16.8-5.6-21-10.4-28.6-10.6C-37-10.6-43.6-5.6-44.6 0C-43.6 5.6-37 10.6-28.6 10.6C-21 10.4-16.8 5.6-16.5 0Z",
  "M-16.8 0C-16.8-3-14.8-4.6-12.8-4.4C-11-4-10.4-2.2-10.4 0C-10.4 2.2-11 4-12.8 4.4C-14.8 4.6-16.8 3-16.8 0Z",
  "M-11 0C-11-2-9.6-3-8-2.8C-6.6-2.4-6.2-1.2-6.2 0C-6.2 1.2-6.6 2.4-8 2.8C-9.6 3-11 2-11 0Z",
  "M-7-2.2L-10.6-6L-4.4-3.4C-2.4-3.2-1-3.4 0-3.8L-.4-7.4L3.4-4.8C4.4-5.2 5.2-5.4 6.2-5.6L7-10.2L10-5.6C12-4.8 13.4-2.6 13.4 0C13.4 2.6 12 4.8 10 5.6L7 10.2L6.2 5.6C5.2 5.4 4.4 5.2 3.4 4.8L-.4 7.4L0 3.8C-1 3.4-2.4 3.2-4.4 3.4L-10.6 6L-7 2.2Z",
].map((d) => new Path2D(d));
const HEAD = new Path2D("M14.6 0C13.4-1.6 11.6-3.4 10.8-6L7.8-8.4L11.6-9.6C14.4-12.6 20-13 24.4-10.4C28.4-8 31-4.6 31.4 0C31 4.6 28.4 8 24.4 10.4C20 13 14.4 12.6 11.6 9.6L7.8 8.4L10.8 6C11.6 3.4 13.4 1.6 14.6 0Z");
const JAW = new Path2D("M29.4-5.4C34-6.2 38.6-4 39.6-.4L37-1L35.8 .3L34-1L32-.2L30-1.4Z");
const LEAF = new Path2D("M0 1C7-9 7-24-3-33C-14-34-25-28-29-18C-24-14-22-9-22-4C-14-4-6-2 0 1Z");
/** hip x, hip y, knee x, knee y, foot x, foot y, moment of the step. */
const LEGS = [[9, 4, 21, 19, 38, 30, 0], [3, 4.6, 4, 25, -1, 45, 0.5], [-3, 3.6, -15, 23, -46, 41, 0.04]];
const STEP = 9, HOLD = 0.6, CYCLE = (2 * STEP) / HOLD;

/** `thread`: the color of legs, feelers and outline, which this soil lets read. `sharp`: 0 to 1, the legs come when there
 * is room for them. `walked`: pixels. `head`: size of the head. */
export type AboveAnt = {
  x: number; y: number; angle: number; size: number; color: string; thread: string; cut: string; sharp: number;
  leaf: string | null; walked: number; still: number; t: number; seed: number; head: number; alpha: number;
};

export function drawAntAbove(c: Pen, a: AboveAnt): void {
  const { size: s, head: h, still } = a, p = a.walked / (CYCLE * s), px = 1 / s, t = a.t + a.seed * 3.7;
  c.save();
  c.translate(a.x, a.y); c.rotate(a.angle + Math.sin(p * TAU) * 0.03); c.scale(s, s);
  c.globalAlpha *= a.alpha; c.lineCap = c.lineJoin = "round"; c.strokeStyle = a.thread;
  const alpha = c.globalAlpha; // no `save` inside: it keeps more than a kilobyte each time, and ants are drawn all the time
  if (a.sharp > 0) {
    c.globalAlpha = alpha * a.sharp;
    c.lineWidth = Math.max(1.8, px * 0.72); c.beginPath();
    for (const g of [-1, 1]) LEGS.forEach(([hx, hy, kx, ky, fx, fy, moment], i) => {
      const u = (((p + moment + (g > 0 ? 0.5 : 0)) % 1) + 1) % 1, k = (u - HOLD) / (1 - HOLD), d = (u < HOLD ? lerp(STEP, -STEP, u / HOLD) : lerp(-STEP, STEP, k * k * (3 - 2 * k))) * (1 - still);
      c.moveTo(hx, hy * g); c.lineTo(kx + d * 0.42, ky * g); c.lineTo(fx + d - (i ? 5 : -4) * 0.6, (fy - 5) * g); c.lineTo(fx + d, fy * g);
    });
    c.stroke();
    c.lineWidth = Math.max(1.3, px * 0.6); c.beginPath();
    for (const g of [-1, 1]) {
      const q = t * (2.4 + still) + (g > 0 ? 2 : 0), e = 0.95 + Math.sin(q) * 0.16 - still * 0.2, f = 0.2 + Math.sin(q * 1.3 + 0.8) * 0.28 + still * 0.25;
      const x0 = 12 + 15 * h, y0 = 5.4 * h, x1 = x0 + Math.cos(e) * 15, y1 = y0 + Math.sin(e) * 15;
      c.moveTo(x0, y0 * g); c.lineTo(x1, y1 * g); c.lineTo(x1 + Math.cos(f) * 19, (y1 + Math.sin(f) * 19) * g);
    }
    c.stroke();
    c.globalAlpha = alpha;
  }
  const onHead = (draw: () => void) => { const place = c.getTransform(); c.translate(12, 0); c.scale(h, h); c.translate(-12, 0); draw(); c.setTransform(place); };
  const both = (draw: () => void) => { draw(); c.scale(1, -1); draw(); c.scale(1, -1); };
  c.lineWidth = px * 1.3; for (const q of BODY) c.stroke(q);
  onHead(() => { c.stroke(HEAD); both(() => c.stroke(JAW)); });
  c.fillStyle = a.color; for (const q of BODY) c.fill(q);
  onHead(() => { both(() => c.fill(JAW)); c.fill(HEAD); });
  c.lineWidth = px * 0.5; c.strokeStyle = a.cut; c.globalAlpha = alpha * 0.55; c.beginPath(); c.moveTo(-10.5, -3); c.lineTo(-10.5, 3); c.moveTo(12, -4); c.lineTo(12, 4); c.stroke(); c.globalAlpha = alpha;
  if (a.leaf) {
    c.translate(36, 0); c.rotate(-0.42 + Math.sin(p * TAU - 0.6) * 0.06); c.scale(1.05, 0.92);
    c.lineWidth = px * 1.5; c.strokeStyle = a.thread; c.stroke(LEAF); c.fillStyle = a.leaf; c.fill(LEAF);
    c.lineWidth = px * 0.8; c.globalAlpha *= 0.75; c.strokeStyle = a.cut; c.beginPath(); c.moveTo(0, 1); c.quadraticCurveTo(-8, -10, -16, -30);
    if (s > 0.6) { c.moveTo(-5, -7); c.lineTo(-20, -9); c.moveTo(-10, -16); c.lineTo(1, -23); }
    c.stroke();
  }
  c.restore();
}
