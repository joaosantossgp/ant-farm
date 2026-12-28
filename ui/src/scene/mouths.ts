/** The mouth of a nest from above, for the land of one earth (#68): a hollow like a chamber, lit by what works in it. */
import { clamp, lerp, soft, TAU, type Pen } from "./math.ts";
import { glow, shine } from "./nestGround.ts";
import type { State } from "./plates.ts";
import { caveOf, flame, INSIDE, soilAt } from "./soils.ts";
import type { Soil } from "./types.ts";

const LIGHTS = { need: INSIDE.need, failed: INSIDE.failed, runs: INSIDE.hot, quiet: "" };
const discs = new Map<string, OffscreenCanvas>();
const disc = (color: string) => { let d = discs.get(color); if (!d) discs.set(color, (d = glow(color))); return d; };
/** Never quite round, and each its own. */
function hole(X: number, Y: number, m: number, turn: number): Path2D {
  const path = new Path2D(), n = m > 12 ? 40 : 20;
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, e = 1 + 0.07 * Math.sin(a * 2 + turn) + 0.045 * Math.sin(a * 3 + turn * 2.7) + 0.02 * Math.sin(a * 5 + turn), x = X + Math.cos(a) * m * e, y = Y + Math.sin(a) * m * 0.79 * e; if (i) path.lineTo(x, y); else path.moveTo(x, y); }
  path.closePath();
  return path;
}
export type Mouth = { X: number; Y: number; m: number; turn: number; state: State; soil: Soil; light: boolean; ink: string; /** 0 to 1, of the one that calls. */ beat: number; shown: number };
/** What leaves a hollow falls on the earth around it. Before all mouths, so that no light lies over a hollow. */
export function spill(c: Pen, { X, Y, m, state, light, beat, shown }: Mouth): void {
  if (state === "quiet") return;
  const need = state === "need", strength = need ? (0.7 + beat * 0.3) * (light ? 0.7 : 0.95) : state === "failed" ? 0.55 : light ? 0.5 : 0.62;
  shine(c, disc(LIGHTS[state]), X, Y, (m * 3.3 + 14) * (need ? 1.2 + beat * 0.12 : 1), strength * shown, light);
}
export function hollow(c: Pen, { X, Y, m, turn, state, soil, light, ink, shown }: Mouth): void {
  const path = hole(X, Y, m, turn), color = LIGHTS[state], wide = soft(m, 7, 17), called = state === "need" ? 2.6 + m * 0.14 : state === "failed" ? 2 + m * 0.08 : 0;
  c.globalAlpha = shown; c.lineJoin = "round";
  if (called) { c.strokeStyle = flame(soilAt(soil, light, 0)); c.lineWidth = (called + 1.2) * 2; c.stroke(path); }
  c.strokeStyle = `rgb(${ink})`; c.lineWidth = 2.6; c.stroke(path);
  c.fillStyle = caveOf(soil); c.fill(path);
  // it goes down in steps: each narrower, darker and a little lower than the one before
  if (wide > 0) for (const [at, a] of [[0.74, 0.34], [0.47, 0.2]]) { const step = hole(X + m * 0.05, Y + m * (1 - at) * 0.34, m * at, turn + 1); c.fillStyle = "rgba(0,0,0,.34)"; c.fill(step); c.strokeStyle = `rgba(${INSIDE.line},${a * wide})`; c.lineWidth = 0.9; c.stroke(step); }
  if (color) {
    const g = c.createRadialGradient(X + m * 0.05, Y + m * 0.24, 0, X, Y, m * 1.05), k = lerp(0.95, state === "runs" ? 0.8 : 0.7, wide);
    g.addColorStop(0, `rgba(${color},${k})`); g.addColorStop(0.45, `rgba(${color},${k * lerp(0.8, 0.42, wide)})`); g.addColorStop(1, `rgba(${color},${lerp(0.55, 0.1, wide)})`);
    c.fillStyle = g; c.fill(path);
    c.strokeStyle = `rgb(${color})`; c.lineWidth = clamp(m * 0.13, 1, 2.8); c.stroke(hole(X, Y, m - 0.6 - c.lineWidth / 2, turn));
  }
  c.globalAlpha = 1;
}

/** Dust that floats in the light, and now and then a leaf in the wind: where each one is follows from the time alone. */
export function drift(c: Pen, t: number, width: number, height: number, light: boolean): void {
  const flat = (v: number, side: number) => ((v % side) + side) % side;
  c.fillStyle = light ? "rgba(120,80,40,.42)" : "rgba(255,226,170,.5)";
  for (let i = 0; i < 26; i++) {
    const deep = 0.5 + ((i * 0.377) % 1), x = flat(i * 397.3 + t * 9 * deep + 24 * Math.sin(t * 0.23 + i), width + 40) - 20, y = flat(i * 211.7 + t * 3.4 * deep + 15 * Math.sin(t * 0.31 + i * 2), height + 40) - 20;
    c.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.4 + i * 1.7)); c.beginPath(); c.arc(x, y, 0.7 + deep * 0.8, 0, TAU); c.fill();
  }
  const u = (t % 19) / 9;
  if (u < 1) {
    const x = lerp(-30, width + 30, u), y = height * (0.24 + 0.3 * ((Math.floor(t / 19) * 0.618) % 1)) + 46 * Math.sin(u * 7) + u * 90, a = 0.6 * Math.sin(u * 11), s = 7;
    c.globalAlpha = 1;
    for (const [dx, dy, color] of [[9, 13, "rgba(12,5,0,.3)"], [0, 0, light ? "#7f8f45" : "#8b9c55"]] as const) { c.fillStyle = color; c.beginPath(); const X = x + dx, Y = y + dy, p = (l: number, w: number): [number, number] => [X + Math.cos(a) * l * s - Math.sin(a) * w * s, Y + Math.sin(a) * l * s + Math.cos(a) * w * s]; c.moveTo(...p(-1, 0)); c.quadraticCurveTo(...p(0, -0.9 * Math.abs(Math.cos(u * 15)) - 0.2), ...p(1, 0)); c.quadraticCurveTo(...p(0, 0.8 * Math.abs(Math.cos(u * 15)) + 0.2), ...p(-1, 0)); c.fill(); }
  }
  c.globalAlpha = 1;
}
