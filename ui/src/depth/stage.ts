/** What the painted version and the 3D one share: what lies in the picture beside the ants, where shadows fall, and the edge that says the state. */
import { chance, lerp, TAU } from "../scene/math.ts";
import { GARDEN } from "../scene/soils.ts";
import { STANDS, type Parts } from "./body.ts";
import { add, DOOR, dot, END, HOLE, LAMP, LEAF_AT, opening, PILE_AT, place, sub, SUN, unit, type Eye, type V3 } from "./cave.ts";
import { grain, type Painted, type View } from "./paint.ts";
import type { Ant, Swarm } from "./swarm.ts";

export const GREEN = GARDEN.greens[1].split(",").map(Number);
/** `need`: 0 the light of work, 1 the call for the person. `edge`: how much the line of the chamber shows. */
export type Mood = { lean: Eye; lamp: number; need: number; edge: number; beat: number; light: boolean };
export interface Stage { readonly canvas: HTMLCanvasElement; show(view: View, painted: Painted, light: boolean): void; frame(swarm: Swarm, mood: Mood): void; stop(): void }

const HEAP = (() => { const next = chance(12); return Array.from({ length: 14 }, (_, i) => { const row = i < 7 ? 0 : i < 11 ? 1 : 2, many = [7, 4, 3][row], n = i - [0, 7, 11][row]; return { x: (n - (many - 1) / 2) * 13 + (next() - 0.5) * 7, y: (next() - 0.5) * (26 - row * 8), z: 4 + row * 8.5, a: next() * TAU, tilt: (next() - 0.5) * 0.9, r: 10 + next() * 4 }; }); })();
/** The pieces that wait for the garden, and the grains laid while one looks. */
export function pile(out: Parts, much: number): void {
  const { p, along, over, up } = place(PILE_AT.d, PILE_AT.v);
  for (const h of HEAP.slice(0, much)) {
    const f = unit(add(add([along[0] * Math.cos(h.a), along[1] * Math.cos(h.a), along[2] * Math.cos(h.a)], over, Math.sin(h.a)), up, h.tilt)), rise = unit(add(add(over, up, 0.75), along, (h.tilt * 0.8))), side = unit(add(rise, f, -dot(rise, f))), n: V3 = [f[1] * side[2] - f[2] * side[1], f[2] * side[0] - f[0] * side[2], f[0] * side[1] - f[1] * side[0]];
    out.ball(add(add(add(p, along, h.x), over, h.y), up, h.z), [f[0] * h.r * 1.3, f[1] * h.r * 1.3, f[2] * h.r * 1.3], [side[0] * h.r, side[1] * h.r, side[2] * h.r], [n[0] * 1.4, n[1] * 1.4, n[2] * 1.4], GREEN);
    const c = add(add(add(p, along, h.x), over, h.y), up, h.z + 1.8); out.rod(add(c, f, -h.r), add(c, f, h.r), 0.7, 0.5, GREEN.map((x) => x * 0.55), 0);
  }
}
export function grains(out: Parts, swarm: Swarm): void { for (const { d, v, age } of swarm.things.laid) grain(out, d, v, 1 + 0.9 * Math.max(0, 1 - age / 3)); }

/** The shade of an ant on what it stands on, away from the light that is nearest: middle, and two half axes. */
export function shadeOf(a: Ant): [V3, V3, V3] {
  const S = a.size, away = a.d > HOLE ? unit(sub(a.at, LAMP)) : unit([-SUN[0], -SUN[1], -SUN[2]]), flat = add(away, a.up, -dot(away, a.up));
  const wide = a.load === "leaf" ? 1.25 : 1;
  return [add(add(a.at, a.up, -(STANDS - 1.6) * S), flat, 11 * S), [a.front[0] * 50 * S, a.front[1] * 50 * S, a.front[2] * 50 * S], [a.left[0] * 27 * S * wide, a.left[1] * 27 * S * wide, a.left[2] * 27 * S * wide]];
}
/** Where the leaf lies outside, in the world. */
export const LEAF_FOOT = (() => { const { p } = place(LEAF_AT.d + 8, LEAF_AT.v + 0.1); return p; })();
/** The line round the chamber at the glass. */
export const EDGE = opening(DOOR - 6);
export const MIDDLE: [number, number] = [lerp(place(DOOR, 0).p[0], place(END - 9, 0).p[0], 0.5), 372];
