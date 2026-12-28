/** All of the land in a corner: the soils, what goes on in each project, and the part that the window shows.
 * It lives while the page gives it a canvas. */
import type { Camera, Eye, Rect } from "./camera.ts";
import { sizeOf } from "./crowd.ts";
import { Loop } from "./loop.ts";
import { clamp, seedOf, TAU, type Point } from "./math.ts";
import { stateOf, type Plates } from "./plates.ts";
import { caveOf, INSIDE, LIT, tones, triple } from "./soils.ts";
import type { Look, Plot } from "./types.ts";

/** What the land lends. `ground`: all of it seen from afar, the picture that it keeps anyway. */
export type Lent = {
  hills: { plot: Plot; to: Point; rings: Path2D[] }[]; camera: Camera; look: Look; scale: number; plates: Plates; lit: string | null;
  ground: (Eye & { width: number; height: number; image: ImageBitmap }) | null;
};
type Hand = { lend(): Lent; inside(): string | null; pick(id: string | null): void; enter(id: string): void };

export class LandMap {
  readonly loop = new Loop(() => (this.#canvas && !this.#hand.lend().camera.still ? 1 : 0), (dt) => this.#paint(dt));
  #hand: Hand;
  #canvas: HTMLCanvasElement | null = null;
  #listening = new AbortController();
  #eye: Eye = { x: 0, y: 0, z: 1 };
  #width = 0;
  #height = 0;
  /** The ground of the land made small, once for each picture of it. */
  #small = document.createElement("canvas");
  #from = "";
  #image: ImageBitmap | null = null;
  #t = 0;

  constructor(hand: Hand) { this.#hand = hand; }
  on(canvas: HTMLCanvasElement | null): void {
    this.off();
    if (!canvas) return;
    this.#canvas = canvas;
    canvas.ariaHidden = "true"; // the list says the same in words
    this.#listening = new AbortController();
    const { signal } = this.#listening, at = (e: MouseEvent) => { const r = canvas.getBoundingClientRect(); return this.#find(((e.clientX - r.left) * this.#width) / r.width, ((e.clientY - r.top) * this.#height) / r.height); };
    canvas.addEventListener("pointermove", (e) => { const id = at(e); canvas.style.cursor = id === null ? "" : "pointer"; this.#hand.pick(id); this.loop.wake(); }, { signal });
    canvas.addEventListener("pointerleave", () => { this.#hand.pick(null); this.loop.wake(); }, { signal });
    canvas.addEventListener("click", (e) => { const id = at(e); if (id !== null) this.#hand.enter(id); }, { signal });
    // before the land hears them, and after the parts of the page: with the map open the arrows go from project to project
    document.addEventListener("keydown", (e) => this.#key(e), { signal });
    this.#paint(0);
    this.loop.start();
  }
  off(): void {
    if (!this.#canvas) return;
    this.loop.stop();
    this.#listening.abort();
    this.#canvas = this.#image = null;
    this.#from = "";
    this.#small.width = this.#small.height = 0;
    this.#hand.pick(null);
  }

  #place([x, y]: Point): Point { return [this.#width / 2 + (x - this.#eye.x) * this.#eye.z, this.#height / 2 + (y - this.#eye.y) * this.#eye.z]; }
  #find(X: number, Y: number): string | null {
    let best: string | null = null, least = 34;
    for (const { plot, to } of this.#hand.lend().hills) { const [x, y] = this.#place(to), d = Math.hypot(X - x, Y - y); if (d < least) [least, best] = [d, plot.id]; }
    return best;
  }
  #key(e: KeyboardEvent): void {
    const way = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, Point>)[e.key], { hills, lit } = this.#hand.lend();
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !hills.length || (e.target as Element).closest?.(`input,textarea,select,[role=dialog],[role=listbox],[contenteditable]${e.key === "Enter" ? ",button,a" : ""}`)) return;
    if (way) this.#hand.pick(this.#beside(way, lit ?? this.#hand.inside()));
    else if (e.key === "Enter" && lit !== null) this.#hand.enter(lit);
    else return;
    e.preventDefault();
    this.loop.wake();
  }
  /** The next project in that direction, or the same one at the end of the land. */
  #beside([dx, dy]: Point, id: string | null): string {
    const { hills } = this.#hand.lend(), from = hills.find((h) => h.plot.id === id) ?? hills[0];
    let best = from, least = Infinity;
    for (const h of hills) {
      const x = h.to[0] - from.to[0], y = h.to[1] - from.to[1], along = x * dx + y * dy, d = along + 2.2 * (Math.abs(x * dy) + Math.abs(y * dx));
      if (along * this.#eye.z > 2 && d < least) [least, best] = [d, h];
    }
    return best.plot.id;
  }

  /** As wide as fits beside the list, and as tall as the land asks for. */
  #size(canvas: HTMLCanvasElement, { camera, scale, ground, look }: Lent): void {
    const [a, b, c, d] = camera.box, width = clamp(camera.width - camera.margin.left - 54, 300, 470), z = width / (c - a + 40), height = Math.round((d - b + 40) * z), from = [a, b, c, d, width, scale, look.mode].join();
    if (from === this.#from && ground?.image === this.#image) return;
    this.#from = from;
    this.#image = ground?.image ?? null;
    this.#eye = { x: (a + c) / 2, y: (b + d) / 2, z };
    this.#width = width; this.#height = height;
    for (const one of [canvas, this.#small]) { one.width = Math.round(width * scale); one.height = Math.round(height * scale); }
    Object.assign(canvas.style, { display: "block", width: `${width}px`, height: `${height}px` });
    const p = this.#small.getContext("2d", { alpha: false })!;
    p.fillStyle = tones(look.mode).ground;
    p.fillRect(0, 0, width * scale, height * scale);
    if (!ground) return;
    const s = z / ground.z, [x, y] = this.#place([ground.x, ground.y]);
    p.imageSmoothingQuality = "high";
    p.drawImage(ground.image, (x - (ground.width * s) / 2) * scale, (y - (ground.height * s) / 2) * scale, ground.width * s * scale, ground.height * s * scale);
  }
  #paint(dt: number): void {
    const canvas = this.#canvas, lent = this.#hand.lend(), { hills, camera, look, scale: k, plates, lit } = lent, light = look.mode === "light", T = tones(look.mode), inside = this.#hand.inside();
    if (!canvas) return;
    if (!camera.still) this.#t += dt;
    this.#size(canvas, lent);
    const c = canvas.getContext("2d", { alpha: false })!, { x, y, z } = this.#eye, W = this.#width, H = this.#height;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.#small, 0, 0);
    c.setTransform(k * z, 0, 0, k * z, (W / 2 - x * z) * k, (H / 2 - y * z) * k);
    const all = hills.map((h) => { const [X, Y] = this.#place(h.to); return { ...h, state: stateOf(h.plot), X, Y, r: 2 + sizeOf(h.plot) * 0.045 }; });
    for (const { plot, state, rings } of all) {
      if (state === "quiet") continue;
      c.fillStyle = state === "need" ? `rgba(${triple(T.need)},${0.3 + 0.1 * Math.sin(this.#t * 2.4 + (seedOf(plot.id) % 7))})` : `rgba(${state === "failed" ? INSIDE.failed : light ? LIT : triple(T.hot)},0.18)`;
      for (const ring of rings) c.fill(ring);
    }
    c.setTransform(k, 0, 0, k, 0, 0);
    const oval = (X: number, Y: number, a: number, b: number) => { c.beginPath(); c.ellipse(X, Y, a, b, 0.3, 0, TAU); };
    for (const { plot, state, X, Y, r } of all) {
      const color = { need: INSIDE.need, failed: INSIDE.failed, runs: INSIDE.hot, quiet: "" }[state];
      oval(X, Y, r, r * 0.78); c.fillStyle = color ? `rgb(${color})` : caveOf(plot.soil); c.fill(); c.strokeStyle = `rgba(${T.ink},.9)`; c.lineWidth = 1; c.stroke();
      if (plot.id === lit || plot.id === inside) { oval(X, Y, r + 5, (r + 5) * 0.85); c.lineWidth = 1.7; c.strokeStyle = `rgb(${T.ink})`; c.stroke(); }
    }
    if (inside === null) { // the part that the window shows
      const { eye, width, height } = camera, [X, Y] = this.#place([eye.x - width / 2 / eye.z, eye.y - height / 2 / eye.z]);
      c.strokeStyle = `rgba(${T.ink},.7)`; c.lineWidth = 1; c.strokeRect(Math.round(X) + 0.5, Math.round(Y) + 0.5, Math.round((width / eye.z) * z), Math.round((height / eye.z) * z));
    }
    const rank = (h: (typeof all)[number]) => (h.plot.id === lit ? 0 : h.plot.id === inside ? 1 : h.state === "need" ? 2 : h.state === "failed" ? 3 : 9), taken: Rect[] = [];
    for (const h of all.filter((q) => rank(q) < 9).sort((a, b) => rank(a) - rank(b))) {
      const plate = plates.small(h.plot), half = plate.width / 2, X = clamp(h.X, half + 6, W - half - 6);
      const spot = [h.Y + h.r + 4, h.Y - h.r - plate.height - 4].map((top): Rect => [X - half, top, X + half, top + plate.height])
        .find((b) => b[1] > 0 && b[3] < H && !taken.some((u) => u[0] < b[2] && u[2] > b[0] && u[1] < b[3] && u[3] > b[1]));
      if (spot) { taken.push(spot); plates.draw(c, plate, X, spot[1]); }
    }
  }
}
