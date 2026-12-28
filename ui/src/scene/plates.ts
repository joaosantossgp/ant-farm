/** Words on the land as small pictures, each on a plate that any soil needs under it. Drawn once, then only moved. */
import { sheet, type Pen } from "./math.ts";
import { drawSign, type Sign } from "./signs.ts";
import { tones, triple } from "./soils.ts";
import type { Look, Plot } from "./types.ts";

export type Plate = { image: OffscreenCanvas; width: number; height: number };
type Part = { text: string; color: string; weight?: number } | { sign: Sign; color: string; filled?: boolean };
type Back = { fill: string; border?: string; radius?: number };
const RIM = 2;

/** What a project is doing, in the order of who needs the person. */
export type State = "need" | "failed" | "runs" | "quiet";
export const stateOf = (p: Plot): State => (p.needs === "question" ? "need" : p.needs === "failed" ? "failed" : p.running.length && !p.dim ? "runs" : "quiet");

export class Plates {
  #made = new Map<string, Plate>();
  #look: Look;
  #scale: number;
  #font: string;
  constructor(look: Look, scale: number, font: string) { this.#look = look; this.#scale = scale; this.#font = font; }

  #plate(parts: Part[], size: number, back: Back): Plate {
    const key = JSON.stringify([parts, size, back]), had = this.#made.get(key);
    if (had) return had;
    if (this.#made.size > 400) this.#made.clear();
    const font = (p: Part) => `${"weight" in p && p.weight ? p.weight : 400} ${size}px ${this.#font}`, [, pen] = sheet(1, 1);
    const widths = parts.map((p) => { if ("sign" in p) return size * 1.24; pen.font = font(p); return pen.measureText(p.text).width; });
    const gap = size * 0.4, side = size * 0.72, above = size * 0.24 * (0.6 + 0.4 * { tight: 0.76, normal: 1, wide: 1.3 }[this.#look.spacing]);
    const width = Math.ceil(widths.reduce((a, b) => a + b, 0) + gap * (parts.length - 1) + side * 2), height = Math.ceil(size * 1.45 + above * 2), k = this.#scale;
    const [image, c] = sheet((width + 2 * RIM) * k, (height + 2 * RIM) * k);
    c.scale(k, k); c.translate(RIM, RIM);
    c.beginPath(); c.roundRect(0.5, 0.5, width - 1, height - 1, back.radius ?? height / 2);
    c.fillStyle = back.fill; c.fill();
    if (back.border) { c.strokeStyle = back.border; c.lineWidth = 1; c.stroke(); }
    let x = side;
    parts.forEach((p, i) => {
      if ("sign" in p) drawSign(c, p.sign, x, height / 2 - size * 0.62, size * 1.24, p.color, p.filled);
      else { c.font = font(p); c.fillStyle = p.color; c.fillText(p.text, x, height / 2 + size * 0.345); }
      x += widths[i] + gap;
    });
    const plate = { image, width, height };
    this.#made.set(key, plate);
    return plate;
  }

  name(p: Plot): Plate {
    const T = tones(this.#look.mode), state = stateOf(p), line = `rgb(${triple(T.line)})`, color = { need: T.need, failed: T.failed, runs: T.hot, quiet: "" }[state];
    const sign = ({ need: "bell", failed: "alert", runs: "ant", quiet: null } as const)[state], name = shorten(p.name);
    const parts: Part[] = [{ text: name, color: state === "need" ? T.onNeed : state === "failed" ? T.failed : line, weight: state === "quiet" ? 400 : 600 }];
    if (sign) parts.unshift({ sign, color: state === "need" ? T.onNeed : color });
    if (state === "runs") parts.push({ text: String(p.running.length), color: `rgba(${triple(T.line)},0.8)` });
    return this.#plate(parts, this.#look.letter, { fill: state === "need" ? T.need : T.plate, border: color || `rgba(${triple(T.line)},0.45)` });
  }
  /** For the map in the corner. */
  small(p: Plot): Plate {
    const T = tones(this.#look.mode), color = { need: T.need, failed: T.failed, runs: T.line, quiet: T.line }[stateOf(p)];
    return this.#plate([{ text: shorten(p.name), color, weight: 600 }], this.#look.letter * 0.96, { fill: T.plate, radius: 5 });
  }
  star(on: boolean): Plate {
    const T = tones(this.#look.mode), line = triple(T.line);
    return this.#plate([{ sign: "star", color: `rgba(${line},0.85)`, filled: on }], this.#look.letter * 0.94, { fill: T.plate, border: `rgba(${line},0.3)` });
  }
  line(p: Plot): Plate | null {
    const T = tones(this.#look.mode);
    return p.needs && p.line ? this.#plate([{ text: shorten(p.line, 44), color: p.needs === "question" ? T.need : T.failed }], this.#look.letter, { fill: T.plate, radius: 6 }) : null;
  }
  /** `y` is the top of the plate, `x` its middle. Kept on whole points, so the letters stay sharp. */
  draw(c: Pen, { image, width }: Plate, x: number, y: number, alpha = 1): void {
    if (alpha < 0.01) return;
    const k = this.#scale;
    c.globalAlpha = alpha;
    c.drawImage(image, Math.round((x - width / 2 - RIM) * k) / k, Math.round((y - RIM) * k) / k, image.width / k, image.height / k);
    c.globalAlpha = 1;
  }
}
/** A long name is cut to about the room between two hills, or its neighbours would hide it from afar; the card and the list have all of it. */
const shorten = (text: string, most = 16) => { const letters = [...text]; return letters.length > most ? letters.slice(0, most - 1).join("").trimEnd() + "…" : text; };
