/** The ants of the page "Quem é quem", in their real proportions. The garden belongs to that page. */
import { build, LEGS, Parts, SIZES, STANDS } from "./body.ts";
import { add, cross, unit, type V3 } from "./cave.ts";
import { drawBody } from "./draw.ts";
import { GARDEN, plainCoat, rgb } from "./soils.ts";
import type { Body, Look } from "./types.ts";

/** `x`, `ground`: the middle of the ant and the ground under it, in pixels. `scale`: 1 is 100 pixels for a carrier.
 * `chosen`: 0 to 1, the one that stands out. `time`: in seconds. */
export type Figure = { work: NonNullable<Body>; x: number; ground: number; scale: number; chosen: number; time: number };

const parts = new Parts(), up: V3 = [0, -1, 0], front = unit([1, 0, 0.42]), left = cross(up, front);
/** What each one is known by: the scout looks up, the gardener looks down at what it tends, the carrier has its leaf. */
export const drawFigure = (mode: Look["mode"]) => (c: CanvasRenderingContext2D, { work, x, ground, scale, chosen, time }: Figure): void => {
  const size = scale * SIZES[work], seed = { gardener: 1, carrier: 3, soldier: 5, scout: 7 }[work], foot: V3 = [x + { carrier: -8, soldier: 10, scout: 0, gardener: 0 }[work] * size, ground - 6 * size, 0];
  parts.clear();
  build({
    kind: work, color: rgb(plainCoat(mode, chosen).color), size, at: add(foot, up, STANDS * size), front, left, up, t: time, seed, sway: 0.08 * Math.sin(time), turn: 0.2 * Math.sin(time * 0.6 + seed), greet: null, clean: 0, fine: true,
    feet: LEGS.map(({ rest: [a, b] }) => add(add(foot, front, a * size), left, b * size)), bow: work === "scout" ? -0.6 : work === "gardener" ? 0.5 + 0.3 * Math.sin(time * 0.8) : 0,
    load: work === "carrier" ? "leaf" : null, green: (mode === "light" ? GARDEN.deep : GARDEN.greens)[0].split(",").map(Number),
  }, parts);
  c.lineCap = c.lineJoin = "round";
  drawBody(c, parts, [1, 1, 1], 0.9, add(foot, up, STANDS * size));
};
