/** The seven soils, wet in the dark mode and dry in the light one, and every color that has to be read on them. */
import type { Look, Soil } from "./types.ts";

type Earth = { name: string; wet: string; dry: string };
export const SOILS: Record<Soil, Earth> = {
  "terra-roxa": { name: "Terra roxa", wet: "#703921", dry: "#c58467" },
  cerrado: { name: "Cerrado", wet: "#875432", dry: "#dea27c" },
  "barro-amarelo": { name: "Barro amarelo", wet: "#7b5a2a", dry: "#d1a874" },
  massape: { name: "Massapê", wet: "#4e4740", dry: "#9a938a" },
  "terra-preta": { name: "Terra preta", wet: "#363029", dry: "#8b827a" },
  areia: { name: "Areia", wet: "#705d46", dry: "#dfc7ad" },
  varzea: { name: "Várzea", wet: "#5f6158", dry: "#aeb0a6" },
};
/** A soil nobody knows is drawn as the plainest of them. */
const earth = (soil: Soil): Earth => (Object.hasOwn(SOILS, soil) ? SOILS[soil] : SOILS.massape);

export const rgb = (hex: string) => hex.match(/\w\w/g)!.map((x) => parseInt(x, 16));
/** "r,g,b", to put an opacity after it. */
export const triple = (hex: string) => rgb(hex).join(",");
const hexOf = (v: number[]) => "#" + v.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, "0")).join("");
const linear = (x: number) => ((x /= 255) <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
const curved = (u: number) => 255 * (u <= 0.0031308 ? 12.92 * u : 1.055 * u ** (1 / 2.4) - 0.055);
/** The same hue with `k` times the light. */
const lit = (hex: string, k: number) => hexOf(rgb(hex).map((x) => curved(Math.min(1, linear(x) * k))));
const mix = (a: string, b: string, t: number) => { const to = rgb(b); return hexOf(rgb(a).map((x, i) => x + (to[i] - x) * t)); };
const times = (hex: string, k: number) => hexOf(rgb(hex).map((x) => x * k));
const brightness = (hex: string) => rgb(hex).reduce((sum, x, i) => sum + linear(x) * [0.2126, 0.7152, 0.0722][i], 0);
export const contrast = (a: string, b: string) => { const x = brightness(a), y = brightness(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

/** How much light is left at each depth, from the grass (0) to the bottom (1). */
const DEPTH = {
  dark: [[0, 1], [0.15, 1], [0.34, 0.6], [0.66, 0.38], [1, 0.26]],
  light: [[0, 1], [0.15, 1], [0.34, 0.82], [0.66, 0.66], [1, 0.52]],
};
export function soilAt(soil: Soil, light: boolean, depth: number): string {
  const steps = DEPTH[light ? "light" : "dark"], { wet, dry } = earth(soil);
  let i = 1;
  while (i < steps.length - 1 && depth > steps[i][0]) i++;
  const [a, u] = steps[i - 1], [b, v] = steps[i];
  return lit(light ? dry : wet, u + (v - u) * Math.max(0, Math.min(1, (depth - a) / (b - a))));
}

const FLAMES = ["#ff8a65", "#ff9d7d", "#ffb39a", "#ffc9b6", "#a32a0e", "#8c210a", "#741a07", "#5c1304", "#460d02"];
/** "Needs you": the same red orange, as light or as dark as this ground asks for. */
export const flame = (ground: string) => FLAMES.find((h) => contrast(h, ground) >= 3.2) ?? FLAMES.reduce((a, b) => (contrast(a, ground) > contrast(b, ground) ? a : b));
/** The line that draws on the ground: contours, edges, grass. */
export const inkOn = (ground: string) => (contrast("#f2e2c8", ground) > contrast("#24160d", ground) ? "#f2e2c8" : "#24160d");

/** Of a leaf that waits, and of the ones they carry on dark ground. */
export const LEAF = "#8fb04e";

/** What lives in a chamber keeps the dark of the inside of the ground in both modes. */
export const INSIDE = { line: "232,212,184", cut: "#1a100a", hot: "255,184,92", need: "255,138,101", failed: "236,84,62" };
/** The light inside a nest, as red, green and blue: the day that comes in, and the lamp of a chamber that works, calls for the person, or failed. */
export const colorsOf = (light: boolean) => ({ day: light ? [1.04, 1, 0.96] : [0.74, 0.69, 0.66], runs: [1.32, 0.96, 0.66], waits: [1.6, 0.8, 0.56], failed: [1.5, 0.42, 0.32] });
/** Leaves and gardens of a nest. `greens`: one for each task, on the ground, on the way and in its chamber; `deep` is for a pale ground.
 * It is a help, and never says a state. `flesh`: of a garden, from its top to its foot. */
export const GARDEN = {
  greens: ["166,196,104", "118,186,140", "206,204,104", "132,176,178", "190,214,150", "142,168,84", "110,196,112"],
  deep: ["98,130,52", "44,118,78", "128,118,20", "52,108,112", "106,136,60", "84,104,34", "38,124,46"],
  pale: "236,228,208", flesh: ["#dfe3c2", "#efe6cd", "#dcc8a0", "#a98a5f"], fuzz: "255,250,236", hole: "#4a321d", vein: "26,16,10",
  grain: "#e9d9ae", fresh: "#fff6dc", rim: "rgba(60,38,20,.85)",
};
/** In the soil of a nest that is a tree. */
export const MATTER = { pale: "255,232,196", dark: "14,6,2", stone: "206,192,172", root: "104,76,50" };
/** The strip of forest over it, at dusk in both modes, a little lighter over a pale soil: as light as it can be and stay darker than a chamber with its
 * lamp in the darkest soil, and its floor as light as the darkest ant allows. `heap`: the loose soil at the mouth. */
const FOREST = { high: "#0c110c", low: "#19201a", trunk: "#080b08", far: "#1f2e1b", near: "#33481f", moss: ["#283816", "#35491b"], litter: ["#46301d", "#573a20", "#33251a"], floor: ["#17150d", "#1b150c"] };
export const forestOf = (light: boolean) => { const of = (hex: string) => lit(hex, light ? 1.33 : 1.07); return { high: of(FOREST.high), low: of(FOREST.low), trunk: of(FOREST.trunk), far: of(FOREST.far), near: of(FOREST.near), moss: FOREST.moss.map(of), litter: FOREST.litter.map(of), floor: FOREST.floor.map(of), heap: triple(of("#5a3b24")) }; };
/** Over a hill lit in the light mode: brighter than the light inside, or a pale ground would swallow it. */
export const LIT = "255,236,170";
export const caveOf = (soil: Soil) => { const { wet } = earth(soil); return lit(wet, 0.055 / Math.max(0.35, brightness(wet) * 9)); };

const SCREEN = {
  dark: { ground: "#1f1711", plate: "#15100b", line: "#ecd8bc", hot: "#ffb85c", need: "#ff8a65", failed: "#ff9a86", onNeed: "#241a13", sky: "#17110d", ink: "242,226,200", edge: "#ecd8bc" },
  light: { ground: "#f1e8da", plate: "#fffaf1", line: "#38261a", hot: "#8a4200", need: "#a02c10", failed: "#a5281a", onNeed: "#fff8ec", sky: "#f7f0e4", ink: "36,22,13", edge: "#24160d" },
};
/** The colors around the ground: the plates of the words, the sky, the line of the surface. */
export const tones = (mode: Look["mode"]) => SCREEN[mode];
export type Tones = ReturnType<typeof tones>;

/** The darkest and the lightest step of a soil where ants walk. */
const steps = (soil: Soil, light: boolean): [string, string] => { const low = groundOf(soil, light); return [low, times(low, light ? 1.034 ** 8 : 1.066 ** 8)]; };
/** The lowest ground of the land. */
export const groundOf = (soil: Soil, light: boolean) => (light ? lit(earth(soil).dry, 0.84) : lit(earth(soil).wet, 0.72));
const known = new Map<string, string>();
/** The same hue, as light or as dark as this soil asks for: at least 3 to 1 on every step an ant walks on. */
export function readable(color: string, soil: Soil, light: boolean): string {
  const key = [color, soil, light].join();
  let found = known.get(key);
  if (!found) {
    const [a, b] = steps(soil, light), end = light ? "#1a0d06" : "#fff4e2";
    found = end;
    for (let i = 24; i >= 0; i--) { const h = mix(color, end, i / 24); if (Math.min(contrast(h, a), contrast(h, b)) >= 3.15) found = h; }
    known.set(key, found);
  }
  return found;
}

/** The body says the AI. `shine`: a light edge on the back. The name is free text of the records, so it is looked for inside. */
export type Coat = { color: string; shine?: string };
const COATS: [RegExp, Coat][] = [
  [/claude|anthropic/i, { color: "#d2703f" }],
  [/codex|gpt|openai/i, { color: "#8d8a94", shine: "#d6d3dc" }],
  [/gemini|google/i, { color: "#f0d894" }],
  [/local|ollama|llama|qwen|mistral/i, { color: "#b8354e", shine: "#ea98a6" }],
];
/** Where the ants are shown for their bodies, no AI is meant: earth color, and paler the ones that are not chosen (`chosen` 0 to 1). */
export function plainCoat(mode: Look["mode"], chosen: number): Coat { return { color: mix(SCREEN[mode].plate, mode === "light" ? "#a9633d" : "#c4946a", 0.5 + 0.5 * chosen) }; }
const NEUTRAL: Coat = { color: "#c4b4a0" };
/** One nobody knows is neutral. */
export const coatOf = (ai: string | null): Coat => (ai && COATS.find(([name]) => name.test(ai))?.[1]) || NEUTRAL;
