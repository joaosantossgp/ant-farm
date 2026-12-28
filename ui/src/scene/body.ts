/** The body of an ant in space, as a few balls and rods, which `draw.ts` draws as ellipses and lines.
 * 100 units from the end of the gaster to the jaws; x forward, y to its left, z up from where its feet stand. */
import { add, between, cross, dot, long, sub, TO_EYE, unit, type V3 } from "./cave.ts";
import { INSIDE, rgb } from "./soils.ts";
import type { Body } from "./types.ts";

/** Balls: center, three axes as long as their radius, color. Rods: from, to, radius at each end, color. `line`: 1 has an outline. */
export const BALL = 16, ROD = 12;
export class Parts {
  balls = new Float32Array(BALL * 256); rods = new Float32Array(ROD * 512); nb = 0; nr = 0;
  clear(): void { this.nb = this.nr = 0; }
  ball(c: V3, x: V3, y: V3, z: V3, color: number[], line = 1): void {
    if ((this.nb + 1) * BALL > this.balls.length) { const more = new Float32Array(this.balls.length * 2); more.set(this.balls); this.balls = more; }
    const o = this.nb++ * BALL, b = this.balls;
    for (let i = 0; i < 3; i++) { b[o + i] = c[i]; b[o + 3 + i] = x[i]; b[o + 6 + i] = y[i]; b[o + 9 + i] = z[i]; b[o + 12 + i] = color[i] / 255; }
    b[o + 15] = line;
  }
  rod(a: V3, b: V3, r0: number, r1: number, color: number[], line = 1): void {
    if ((this.nr + 1) * ROD > this.rods.length) { const more = new Float32Array(this.rods.length * 2); more.set(this.rods); this.rods = more; }
    const o = this.nr++ * ROD, q = this.rods;
    for (let i = 0; i < 3; i++) { q[o + i] = a[i]; q[o + 3 + i] = b[i]; q[o + 8 + i] = color[i] / 255; }
    q[o + 6] = r0; q[o + 7] = r1; q[o + 11] = line;
  }
}

export type Kind = NonNullable<Body>;
/** Real proportions of a leafcutter, where they are shown side by side and on the land. The gardener is 0.6 and not 0.45, or nobody would see it. */
export const SIZES: Record<Kind, number> = { scout: 0.96, carrier: 1, soldier: 1.4, gardener: 0.6 };
/** x, y of the hip; where the foot rests; the two long parts of the leg; its half of the tripod. */
type Leg = { hip: [number, number]; rest: [number, number]; thigh: number; shin: number; set: 0 | 1 };
const side = (hip: [number, number], rest: [number, number], thigh: number, shin: number, set: 0 | 1): Leg[] => [{ hip, rest, thigh, shin, set }, { hip: [hip[0], -hip[1]], rest: [rest[0], -rest[1]], thigh, shin, set: (1 - set) as 0 | 1 }];
/** Front, middle and hind, left and right. Left front, right middle and left hind step together. */
export const LEGS = [...side([13, 5], [33, 22], 20, 23, 0), ...side([5, 5.5], [6, 35], 22, 25, 1), ...side([-3, 5], [-33, 28], 27, 31, 0)];
/** From the feet to the middle of the body. */
export const STANDS = 15;

/** All that a body needs to be drawn. `front`, `left`, `up`: its own directions. */
export type Pose = {
  kind: Kind; color: number[]; size: number; at: V3; front: V3; left: V3; up: V3; feet: V3[]; t: number; seed: number;
  /** -1 looks up, 1 has its mouth on the ground. */
  bow: number; turn: number;
  /** Where each feeler points to, when it has met somebody; `clean`: 0 to 1, a front leg draws the feeler through. */
  greet: V3 | null; clean: number;
  load: "leaf" | "bits" | "waste" | null; green: number[]; sway: number;
  /** Near enough for the spines to be seen. */
  fine: boolean;
};
const CUT = rgb(INSIDE.cut), dim = (c: number[], k: number) => c.map((x) => x * k);

/** The knee, from the two lengths between `a` and `b`, on the side of `to`. */
function knee(a: V3, b: V3, l0: number, l1: number, to: V3): V3 {
  const way = sub(b, a), n = long(way), d = Math.max(Math.abs(l0 - l1) * 1.02 + 0.01, Math.min(n, (l0 + l1) * 0.995)), m = (l0 * l0 - l1 * l1 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l0 * l0 - m * m)), x = unit(way);
  return add(add(a, x, m), unit(add(to, x, -dot(to, x))), h);
}

export function build(q: Pose, out: Parts): void {
  const { size: s, front, left, up, color, kind, t } = q, big = kind === "soldier" ? 1.42 : kind === "gardener" ? 1.12 : 1, legs = dim(color, 0.86), seed = q.seed * 7.3;
  const breath = Math.sin(t * 1.7 + seed) * 0.4, at = (x: number, y: number, z: number): V3 => add(add(add(q.at, front, x * s), left, y * s), up, z * s);
  const axes = (f: V3, u: V3, x: number, y: number, z: number): [V3, V3, V3] => { const l = cross(u, f); return [[f[0] * x * s, f[1] * x * s, f[2] * x * s], [l[0] * y * s, l[1] * y * s, l[2] * y * s], [u[0] * z * s, u[1] * z * s, u[2] * z * s]]; };
  const tip = (k: number): [V3, V3] => { const f = unit(add(front, up, k)); return [f, unit(add(up, f, -dot(up, f)))]; };

  // from the end of the body to the neck; the gaster hangs a little and lifts when the head goes down
  const [bf, bu] = tip(0.16 - q.bow * 0.12 + Math.sin(t * 1.1 + seed) * 0.02);
  out.ball(at(-35, 0, 1.5 + breath), ...axes(bf, bu, 16.5, 12.4, 12), color);
  for (const x of [-30, -39]) out.ball(at(x, 0, 1.8 + breath), ...axes(bf, bu, 0.9, x < -35 ? 12 : 12.4, x < -35 ? 11.6 : 12.1), dim(color, 0.6), 0);
  out.ball(at(-16, 0, 0), ...axes(front, up, 3.6, 4.4, 4.2), color);
  out.ball(at(-10, 0, 0.6), ...axes(front, up, 3, 3.2, 4.4), color);
  out.ball(at(-1, 0, 0), ...axes(front, up, 8.6, 5, 5.2), color);
  out.ball(at(10.5, 0, 1.6), ...axes(front, up, 9, 6.6, 6.8), color);
  if (q.fine) for (const [x, y, z, X, Y, Z] of [[13, 4, 6, 14.5, 8, 14.5], [4, 3, 6, 3, 6.6, 13], [-5, 2.6, 4, -11, 6, 10]]) for (const g of [1, -1]) out.rod(at(x, y * g, z), at(X, Y * g, Z), 1.7 * s, 0.4 * s, color);

  // the head, on a neck that turns and nods
  const lift = q.load === "leaf" ? 0.34 : 0, nod = -q.bow * 0.62 + lift - 0.16 + Math.sin(t * 0.9 + seed) * 0.05, hf = unit(add(add(front, up, nod), left, q.turn)), hu = unit(add(up, hf, -dot(up, hf))), hl = cross(hu, hf), neck = at(18.5, 0, 1.5);
  const head = (x: number, y: number, z: number): V3 => add(add(add(neck, hf, x * s * big), hl, y * s * big), hu, z * s * big);
  const skull = (x: number, y: number, z: number): [V3, V3, V3] => axes(hf, hu, x * big, y * big, z * big);
  for (const g of [1, -1]) out.ball(head(5, 5.4 * g, 1.4), ...skull(7.4, 6.6, 7), color);
  out.ball(head(10.5, 0, 0.4), ...skull(10, 9.6, 7.6), color);
  for (const g of [1, -1]) {
    out.ball(head(11.5, 8.6 * g, 2), ...skull(2.1, 1.5, 2), CUT, 0);
    const bite = 0.35 + 0.12 * Math.sin(t * 2 + seed) * (q.load ? 0.2 : 1) + (q.bow > 0.6 ? 0.22 * Math.sin(t * 9) : 0), jf = unit(add(hf, hl, -g * bite)), jl = cross(hu, jf);
    const j = head(20.5, 4.4 * g, -2.4), [x, , z] = skull(6.4, 1, 1.9);
    out.ball(add(j, jf, 0), [jf[0] * long(x), jf[1] * long(x), jf[2] * long(x)], [jl[0] * 2.7 * s * big, jl[1] * 2.7 * s * big, jl[2] * 2.7 * s * big], z, dim(color, 0.62));
    if (q.fine) out.rod(head(0, 7 * g, 6), head(-3.4, 9 * g, 10), 1.5 * s * big, 0.4 * s, color);
  }

  // feelers: they sweep, one and then the other, and touch who is met
  for (const [i, g] of [1, -1].entries()) {
    const a = head(13, 5 * g, 5), p = t * (2.3 + 0.7 * Math.sin(t * 0.37 + seed)) + seed + i * 2.4, cleaned = i === 0 ? q.clean : 0;
    let end = head(31 + Math.sin(p * 1.3) * 5, (15 + Math.sin(p) * 9) * g, -5 + Math.cos(p * 1.1) * 7 - q.bow * 5);
    if (q.greet) end = add(q.greet, up, Math.sin(t * 17 + i * 2) * 3.5 * s);
    if (cleaned) end = between(end, head(24, 1.5 * g, -5), cleaned);
    const l0 = 17 * s * Math.sqrt(big), l1 = 22 * s * Math.sqrt(big), way = sub(end, a), n = long(way), e = n > (l0 + l1) * 0.97 ? add(a, way, ((l0 + l1) * 0.97) / n) : end, k = knee(a, e, l0, l1, unit(add(hu, hl, g * 0.9)));
    out.rod(a, k, 1.25 * s, 1.05 * s, legs); out.rod(k, e, 1.05 * s, 1.25 * s, legs);
  }

  // legs, from the hip to the foot that holds the ground
  LEGS.forEach((leg, i) => {
    const g = Math.sign(leg.hip[1]), hip = at(leg.hip[0], leg.hip[1], -3.4);
    let foot = q.feet[i];
    if (i === 0 && q.clean) foot = between(foot, head(24 + Math.sin(t * 9) * 4, 3, -7), q.clean);
    const out0 = unit(add(add(left, front, 0), up, 0)), to = unit(add(add(up, out0, g * 0.55), front, i < 2 ? 0.35 : i > 3 ? -0.4 : 0));
    const back = sub(hip, foot), flat = unit(add(back, up, -dot(back, up))), ankle = add(add(foot, up, 4.6 * s), flat, 6.5 * s), k = knee(hip, ankle, leg.thigh * s, leg.shin * s, to);
    out.rod(hip, k, 2.5 * s, 1.75 * s, legs); out.rod(k, ankle, 1.75 * s, 1.05 * s, legs); out.rod(ankle, foot, 1.05 * s, 0.85 * s, legs);
  });

  if (q.load === "leaf") { // held upright over the back, and it sways
    const u = unit(add(add(up, front, -0.42), left, q.sway)), f = unit(add(front, u, -dot(front, u))), l = cross(u, f), c = add(head(23, 0, 2), u, 23 * s), w = 1.3 * s;
    out.ball(c, [u[0] * 25 * s, u[1] * 25 * s, u[2] * 25 * s], [f[0] * 18 * s, f[1] * 18 * s, f[2] * 18 * s], [l[0] * w, l[1] * w, l[2] * w], q.green);
    // the veins of the side one sees
    const o = add(c, l, (dot(l, TO_EYE) > 0 ? 1.8 : -1.8) * s), vein = dim(q.green, 0.55);
    out.rod(add(o, u, -22 * s), add(o, u, 22 * s), 0.7 * s, 0.5 * s, vein, 0);
    for (const y of [-10, 2, 12]) for (const h of [1, -1]) out.rod(add(o, u, y * s), add(add(o, u, (y + 8) * s), f, h * 11 * s), 0.5 * s, 0.35 * s, vein, 0);
  } else if (q.load) {
    const bits = q.load === "bits", color = bits ? q.green.map((v, i) => (v + [236, 228, 208][i]) / 2) : [122, 92, 62], r = bits ? 6.6 : 4.4;
    for (const [x, y, z, k] of [[25, 0, -2, 1.3], [29, 4, 0, 0.9], [29, -4, -1, 1], [27, 1, 4, 0.8]]) out.ball(head(x, y, z), ...axes(hf, hu, r * k, r * k, bits ? 1.3 : r * k * 0.9), color);
  }
}
