/** The ants of the page "Quem é quem", in their real proportions. The garden belongs to that page. */
import { drawAntSide, SIZES } from "./antSide.ts";
import { plainCoat, tones } from "./soils.ts";
import type { Body, Look } from "./types.ts";

/** `x`, `ground`: the middle of the ant and the ground under it, in pixels. `scale`: 1 is 100 pixels for a carrier.
 * `chosen`: 0 to 1, the one that stands out. `time`: in seconds. */
export type Figure = { work: NonNullable<Body>; x: number; ground: number; scale: number; chosen: number; time: number };

/** What each one is known by: the scout looks up, the gardener looks down at what it tends, the carrier has its leaf. */
export const drawFigure = (mode: Look["mode"]) => (c: CanvasRenderingContext2D, { work, x, ground, scale, chosen, time }: Figure): void => {
  const bow = work === "scout" ? -0.55 : work === "gardener" ? 0.25 + 0.25 * Math.sin(time * 0.8) : 0, leaf = mode === "light" ? "98,130,52" : undefined;
  drawAntSide(c, {
    caste: work, coat: plainCoat(mode, chosen), x: x + { carrier: -8, soldier: 10, scout: 0, gardener: 0 }[work], y: ground, size: scale, dir: 1, phase: 0.1 * SIZES[work], still: 1, bow,
    load: work === "carrier" ? 0.8 : 0, leaf, t: time, seed: { gardener: 1, carrier: 3, soldier: 5, scout: 7 }[work],
  }, tones(mode).plate);
};
