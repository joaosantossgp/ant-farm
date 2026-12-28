/** The few sums everything here shares. */
export const TAU = Math.PI * 2;
export type Point = [number, number];
export type Pen = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (x: number, low: number, high: number) => Math.max(low, Math.min(high, x));
/** 0 before `a`, 1 after `b`, soft at both ends. */
export const soft = (x: number, a: number, b: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** The share of the way left that is walked in `dt` seconds, the same at any pace of the frames. */
export const nearing = (dt: number, speed: number) => 1 - Math.exp(-dt * speed);

/** Chance that repeats: the same seed gives the same numbers. */
export function chance(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** A number for a name, the same in every window (FNV-1a). */
export function seedOf(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** The picture on a sheet that nobody needs any more. Its memory goes now, and not when the browser gets to it. */
export function pictureOf(canvas: OffscreenCanvas): ImageBitmap {
  const picture = canvas.transferToImageBitmap();
  canvas.width = canvas.height = 0;
  return picture;
}
/** A sheet to draw on out of sight. `read`: its points are read back. */
export function sheet(width: number, height: number, read = false): [OffscreenCanvas, OffscreenCanvasRenderingContext2D] {
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)));
  return [canvas, canvas.getContext("2d", { willReadFrequently: read })!];
}
