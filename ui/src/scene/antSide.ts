/** An ant from the side, as inside the nest. One species, one body plan: only size, head and what each does change. */
import { clamp, lerp, TAU, type Pen } from "./math.ts";
import { INSIDE, type Coat } from "./soils.ts";
import type { Body } from "./types.ts";
import { DUTY, STRIDE } from "./walk.ts";

type Caste = NonNullable<Body>;
/** Real proportions of a leafcutter. The gardener is drawn at 0.6 and not 0.45, or nobody would see it in a small chamber. */
export const SIZES: Record<Caste, number> = { scout: 0.96, carrier: 1, soldier: 1.4, gardener: 0.6 };

/** `size`: pixels for each of its 100 units, before SIZES. `phase`: steps walked by an ant of size 1; a larger one takes
 * fewer for the same ground. `dir`: the side it faces, or `yaw`, a turn of its body. `load`: how large what it carries is. */
export type SideAnt = {
  caste: Caste; coat: Coat; x: number; y: number; size: number; phase: number; t: number; seed: number;
  angle?: number; dir?: number; yaw?: number; still?: number; bow?: number; load?: number; line?: number; alpha?: number;
  /** Color of its leaf, as "r,g,b": another one where the ground is pale. */
  leaf?: string;
};

/** hip x, hip y, where the foot rests, side it reaches to, thigh, shin, foot, side it bends to, moment of the step. */
type Leg = [number, number, number, number, number, number, number, number, number];
type Shape = {
  neck: [number, number]; scale: number; tilt: number; head: Path2D; mark?: Path2D; eye: [number, number, number, number];
  jaw: { x: number; y: number; turn: number; path: Path2D };
  /** x, y, two lengths and two turns of the feelers, and how much they search. */
  feeler: [number, number, number, number, number, number]; searches: number;
  mouth: [number, number]; load: "leaf" | "fungus" | null;
};
const path = (d: string) => new Path2D(d);
const HIGH = 28; // of the body over the ground
const LEGS: Leg[] = [[11, 4, 41, 1, 18, 18, 11, 1, 0], [5, 5, -7, -0.6, 18, 17, 9, -1, 0.45], [-2, 4, -50, -1, 33, 32, 13, -1, 0.9]];
const BACK = path("M-17 1C-19-12-33-17-43-11C-52-5-54 5-47 9.5C-39 14-21 12-17 1Z"), BANDS = [-28, -37];
const WAIST = [path("M-19 1.5C-19-3-15.5-5.5-13-3.8C-11-2.5-11 3-13 4C-16 5-19 4-19 1.5Z"), path("M-12.5 1.5C-12-4-9.5-6-7.8-4C-6.5-2-6 2.5-7 3.6C-9 5-12.5 4-12.5 1.5Z")];
const CHEST = path("M-7.5 2.6C-8.4-1-7.6-4-5-6L-10.6-12.4L-1-8C1-8.6 2-9.4 3-10.4L3.8-17L7-12.8C8-13.2 9-13.4 10-13.4L12.8-21.5L15-12C17.4-11 18.8-9 19.4-7C20.4-3 19.4 2 16.4 4.2C10 7-1 7-7.5 2.6Z");
const CARRIER: Shape = {
  neck: [18.5, -5], scale: 1.06, tilt: 0.3, head: path("M0 0C-.6-3.6.4-6.6 2.2-8.8L-2.6-15.4L6-11.6C8-12.6 10-13 12-13C19.6-12.2 25-6.4 25-.2C25 5.6 20 8.8 13 8.8C6 8.8 1 6 0 0Z"),
  jaw: { x: 21, y: 3, turn: 0.06, path: path("M-1-3C6-3.6 12-1 13.4 4.6L10.6 4L9.2 6.2L7 4.8L4.6 6.4C1 6-1.2 4-1.6 1.2Z") }, eye: [14.6, -3.8, 1.7, 2.2],
  feeler: [17.5, -8.5, 17, 21, -1.02, 0.42], searches: 1, mouth: [29, 5], load: "leaf",
};
const SHAPES: Record<Caste, Shape> = {
  carrier: CARRIER,
  scout: { ...CARRIER, load: null, tilt: 0.12, feeler: [17.5, -8.5, 17, 21, -1.08, -0.42], searches: 1.9 },
  soldier: {
    neck: [17.4, -5.6], scale: 0.86, tilt: 0.4, mark: path("M-.6-2.4C5-3.6 10-3.8 15.6-3"),
    head: path("M-.6-2.4C-4.4-4.4-6.8-8.4-5.4-13C-3-19.6 5.6-21.6 14-19.6C24.4-17 34.8-9.6 36.6-1.4C37.2 5 31 9.8 22.6 12C13.4 14.2 3.4 14.2-.8 9.8C-4.2 6-3.6.4-.6-2.4Z"),
    jaw: { x: 32.4, y: 1.6, turn: 0, path: path("M-3-6.6C7-9 17.6-4.6 19.6 7L15.8 5.2L14.4 9L11 6.4L8.4 10L5.4 7.2C1 8.6-3.2 6-3.6 1.4Z") }, eye: [24.4, -7.6, 1.7, 2.1],
    feeler: [29.4, -9.4, 16, 19, -0.95, 0.4], searches: 1, mouth: [46, 3], load: null,
  },
  gardener: {
    neck: [18.5, -5], scale: 1.02, tilt: 0.26, head: path("M-.4-1C-1.4-7.6 1.6-12.6 6.4-14.4C14-16.6 23.4-11.6 25.2-3.4C26.2 4 20.8 9.6 13 9.8C5.6 9.8.4 6 -.4-1Z"),
    jaw: { x: 21.4, y: 3.4, turn: 0.1, path: path("M-1.2-3.2C4.6-4 9.6-1.8 10.6 3.2L8 3L6.6 5L4.6 4C1.8 5.6-1.2 4.4-1.6 1.2Z") }, eye: [14.4, -4.4, 2.1, 2.6],
    feeler: [17.4, -9.4, 14, 17, -0.95, 0.5], searches: 1, mouth: [27.5, 5], load: "fungus",
  },
};

const LEAF = path("M0 0C9-6 15-15 14-27C14-38 7-52-5-60C-14-57-20-60-28-52C-35-50-42-44-45-33C-41-20-30-9-17-4C-10-1-4 0 0 0Z");
function drawLeaf(c: Pen, px: number, cave: string, leaf = "166,196,104"): void {
  c.save();
  c.fillStyle = cave; c.fill(LEAF); c.fillStyle = `rgba(${leaf},.28)`; c.fill(LEAF);
  c.strokeStyle = `rgb(${leaf})`; c.lineWidth = px; c.stroke(LEAF);
  c.clip(LEAF); c.globalAlpha *= 0.6; c.lineWidth = px * 0.75;
  c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(-10, -26, -20, -58);
  for (let i = 0; i < 6; i++) { const y = -7 - i * 8.5, x = -2 - i * 2.9; c.moveTo(x, y); c.quadraticCurveTo(x + 9, y - 5, x + 20, y - 14); c.moveTo(x, y); c.quadraticCurveTo(x - 11, y - 1, x - 26, y - 10); }
  c.stroke();
  c.restore();
}
function drawFungus(c: Pen, px: number): void {
  c.fillStyle = "#ece4d0"; c.strokeStyle = INSIDE.cut; c.lineWidth = px * 0.6;
  for (const [x, y, r] of [[11.6, 0, 7.6], [4, 3.4, 4.8], [17.6, -5.4, 4.6], [14.4, 7.2, 5], [21, 2, 3.4], [7.6, -6.6, 3.8], [7, 9.4, 3.2]]) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.stroke(); }
}

/** 100 units long, facing right, feet on y. Lines keep their width in pixels at any size. */
export function drawAntSide(c: Pen, a: SideAnt, cave: string): void {
  const S = SHAPES[a.caste], scale = SIZES[a.caste], s = a.size * scale, color = a.coat.color, px = (a.line ?? 1.2) / s;
  const t = a.t + a.seed * 7.3, p = a.phase / scale, still = a.still ?? 0, bow = a.bow ?? 0;
  // turned towards us or away: the far side comes closer to the near one, and wide parts get narrow
  const turned = a.yaw !== undefined, cos = turned ? Math.cos(a.yaw!) : 1, sin = turned ? Math.sin(a.yaw!) : 0, across = (x: number, z: number) => x * cos + z * sin;
  // `save` keeps more than a kilobyte each time, and ants are drawn all the time: only a clip, and the ant itself, use it.
  const part = (x: number, thin: number, draw: () => void) => {
    const place = c.getTransform();
    if (turned) { c.translate(x * cos, 0); c.scale((cos < 0 ? -1 : 1) * lerp(thin, 1, Math.abs(cos)), 1); c.translate(-x, 0); }
    draw();
    c.setTransform(place);
  };
  const by = -HIGH + bow * HIGH * 0.2 + Math.sin(p * TAU * 2) * 0.7 + Math.sin(t * 1.7) * 0.35 * still;
  const tilt = S.tilt + bow * 0.36 + Math.sin(t * 0.9) * 0.05 + Math.sin(p * TAU) * 0.03 + still * Math.sin(t * 2.3) * 0.07, neck = [S.neck[0], by + S.neck[1]];
  const onHead = (x: number, y: number) => [neck[0] + (x * Math.cos(tilt) - y * Math.sin(tilt)) * S.scale, neck[1] + (x * Math.sin(tilt) + y * Math.cos(tilt)) * S.scale];

  c.save();
  c.translate(a.x, a.y); c.rotate(a.angle ?? 0); c.scale((turned ? 1 : a.dir ?? 1) * s, s);
  c.globalAlpha *= a.alpha ?? 1; c.lineCap = c.lineJoin = "round";
  const alpha = c.globalAlpha;
  // The shine is the outline moved down and clipped to the part: only the back catches light.
  const shape = (q: Path2D, more?: () => void) => {
    c.fillStyle = color; c.fill(q); c.strokeStyle = INSIDE.cut; c.lineWidth = px * 0.9; c.stroke(q);
    if (!more && !a.coat.shine) return;
    c.save(); c.clip(q); more?.();
    if (a.coat.shine) { c.translate(0, px * 0.9); c.strokeStyle = a.coat.shine; c.lineWidth = px * 1.1; c.stroke(q); }
    c.restore();
  };
  const thick = Math.max(px * 1.1, 1.05), halo = thick * 1.35 + px * 1.7 * Math.min(1, s / 0.46);
  const leg = ([hx, hy, rest, out, thigh, shin, foot, bend, moment]: Leg, far = false) => {
    const u = (((p + moment + (far ? 0.5 : 0)) % 1) + 1) % 1;
    let fx, fy = 0;
    if (u < DUTY) fx = lerp(STRIDE, -STRIDE, u / DUTY);
    else { const k = (u - DUTY) / (1 - DUTY); fx = lerp(-STRIDE, STRIDE, k * k * (3 - 2 * k)); fy = -Math.sin(k * Math.PI) * 7.5; }
    // the knee, from the two lengths between the hip and the ankle
    const tx = rest + fx + (far ? 3 : 0), ty = fy - (far ? 1 : 0), kx = tx - out * foot * 0.86, ky = ty - foot * 0.5, X = hx + (far ? 2 : 0), Y = by + hy;
    const dx = kx - X, dy = ky - Y, n = Math.hypot(dx, dy) || 1, d = clamp(n, Math.abs(thigh - shin) + 0.5, thigh + shin - 0.5), m = (thigh * thigh - shin * shin + d * d) / (2 * d), h = Math.sqrt(Math.max(0, thigh * thigh - m * m));
    const nx = X + (dx / n) * m + bend * (dy / n) * h, ny = Y + (dy / n) * m - bend * (dx / n) * h, g = far ? -1 : 1;
    const hip = [across(X, 4 * g), Y], knee = [across(nx, 17 * g), ny], ankle = [across(kx, 21 * g), ky], toe = [across(tx, 25 * g), ty + sin * g * 1.5];
    const upper = (from: number) => {
      c.beginPath(); c.moveTo(lerp(hip[0], knee[0], from), lerp(hip[1], knee[1], from) - (from && !turned ? 0.9 : 0));
      if (turned) c.lineTo(knee[0], knee[1]); else c.quadraticCurveTo((X + nx) / 2 + bend * 1.2, (Y + ny) / 2 - 1.6, nx, ny);
    };
    if (far) c.globalAlpha = alpha * 0.45;
    else { c.strokeStyle = INSIDE.cut; c.lineWidth = halo; upper(0.25); c.lineTo(ankle[0], ankle[1]); c.stroke(); }
    c.strokeStyle = color; c.lineWidth = thick * 1.35; upper(0); c.stroke();
    c.lineWidth = thick; c.beginPath(); c.moveTo(knee[0], knee[1]); c.lineTo(ankle[0], ankle[1]);
    if (turned) c.lineTo(toe[0], toe[1]);
    c.stroke();
    if (!turned) { c.lineWidth = thick * 0.7; c.beginPath(); c.moveTo(ankle[0], ankle[1]); c.quadraticCurveTo(ankle[0] + (toe[0] - ankle[0]) * 0.35, toe[1] - 1, toe[0], toe[1]); c.stroke(); }
    c.globalAlpha = alpha;
  };
  const feeler = (far: boolean) => {
    const [ax, ay, l1, l2, r1, r2] = S.feeler, [x, y] = onHead(ax, ay), q = t * (2.6 + still * 2.2) + (far ? Math.PI : 0), down = S.searches > 1 ? bow : 0, g = far ? -1 : 1;
    const one = r1 + down * 1.25 + (Math.sin(q) * 0.16 + Math.sin(q * 0.43) * 0.12) * S.searches + (far ? 0.14 : 0), two = r2 + down * 1.5 + Math.sin(q * 1.3 + 0.8) * 0.3 + still * 0.18;
    const ex = x + Math.cos(one) * l1, ey = y + Math.sin(one) * l1, fx = ex + Math.cos(two) * l2, fy = Math.min(ey + Math.sin(two) * l2, -1);
    if (far) c.globalAlpha = alpha * 0.45;
    c.strokeStyle = color; c.lineWidth = Math.max(px, 1.3);
    c.beginPath(); c.moveTo(across(x, 4 * g), y); c.lineTo(across(ex, 12 * g), ey); c.quadraticCurveTo(across(lerp(ex, fx, 0.5), 16 * g), lerp(ey, fy, 0.5) - 2.4, across(fx, 19 * g), fy); c.stroke();
    c.globalAlpha = alpha;
  };
  const trunk = () => {
    const place = c.getTransform();
    c.translate(0, by);
    part(-35, 0.74, () => {
      c.translate(-17, 1); c.rotate(Math.sin(p * TAU * 2 - 0.7) * 0.02); c.scale(0.88, 0.88); c.translate(17, -1);
      shape(BACK, () => {
        c.strokeStyle = INSIDE.cut; c.globalAlpha = alpha * 0.6; c.lineWidth = px * 0.8; c.beginPath();
        for (const x of BANDS) { c.moveTo(x + 5, -20); c.quadraticCurveTo(x - 5, 0, x + 5, 16); }
        c.stroke(); c.globalAlpha = alpha;
      });
    });
    part(-13, 0.8, () => WAIST.forEach((q) => shape(q)));
    part(6, 0.62, () => shape(CHEST));
    c.setTransform(place);
  };
  const skull = () => part(neck[0] + 9, 0.8, () => {
    c.translate(neck[0], neck[1]); c.rotate(tilt); c.scale(S.scale, S.scale);
    const place = c.getTransform();
    c.translate(S.jaw.x, S.jaw.y); c.rotate(S.jaw.turn + Math.sin(t * 1.9) * 0.05 * (a.load ? 0.2 : 1)); shape(S.jaw.path); c.setTransform(place);
    shape(S.head, S.mark && (() => { c.strokeStyle = INSIDE.cut; c.lineWidth = px * 0.8; c.stroke(S.mark!); }));
    c.fillStyle = INSIDE.cut; c.beginPath(); c.ellipse(...S.eye, 0.15, 0, TAU); c.fill();
  });
  const [front, middle, hind] = LEGS;
  feeler(true); leg(front, true); leg(middle, true); leg(hind, true);
  if (a.load && S.load) {
    const [x, y] = onHead(...S.mouth), z = a.load;
    part(x, 0.16, () => {
      c.translate(x, y); c.rotate(-0.12 + Math.sin(p * TAU * 2 - 0.9) * 0.045 + Math.sin(t * 1.3) * 0.03); c.scale(z, z);
      if (S.load === "leaf") drawLeaf(c, px / z, cave, a.leaf); else drawFungus(c, px / z);
    });
  }
  if (sin < -0.02) { skull(); trunk(); } else { trunk(); skull(); }
  leg(middle); leg(hind); leg(front); feeler(false);
  c.restore();
}
