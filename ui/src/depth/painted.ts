/** A: depth that is painted. The cave, its light and the soil at the glass are pictures made once; only the ants are drawn, with a pen. */
import { drawLeaf } from "../scene/garden.ts";
import { sheet, type Pen } from "../scene/math.ts";
import { glow, shine } from "../scene/nestGround.ts";
import { INSIDE } from "../scene/soils.ts";
import { build, Parts } from "./body.ts";
import { dot, light, PILE_AT, place, RISE, seen, TO_EYE, type V3 } from "./cave.ts";
import { drawBody, drawParts } from "./draw.ts";
import { colorsOf, PAD, REST, type Painted, type View } from "./paint.ts";
import { EDGE, grains, GREEN, LEAF_FOOT, MIDDLE, pile, shadeOf, type Mood, type Stage } from "./stage.ts";
import type { Swarm } from "./swarm.ts";

/** Points of the picture in a side of what is drawn again at once. */
const TILE = 32;

export class PaintedStage implements Stage {
  readonly canvas: HTMLCanvasElement;
  #c: CanvasRenderingContext2D;
  #view: View | null = null; #made: Painted | null = null; #colors = colorsOf(false);
  #parts = new Parts();
  #shade: OffscreenCanvas; #lamps = { hot: glow(INSIDE.hot), need: glow(INSIDE.need) };
  #edge = new Path2D();
  #ground = document.createElement("canvas"); #over = new OffscreenCanvas(1, 1); #under = new OffscreenCanvas(1, 1); #behind = ""; #glass = ""; #still = ""; #were = new Uint8Array(0);
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas; this.#c = canvas.getContext("2d", { alpha: false })!;
    EDGE.forEach(([x, y], i) => (i ? this.#edge.lineTo(x, y) : this.#edge.moveTo(x, y)));
    const [shade, c] = sheet(64, 64), g = c.createRadialGradient(32, 32, 4, 32, 32, 32);
    for (const [at, a] of [[0, 0.62], [0.45, 0.42], [1, 0]]) g.addColorStop(at, `rgba(12,5,2,${a})`);
    c.fillStyle = g; c.fillRect(0, 0, 64, 64); this.#shade = shade;
  }
  show(view: View, painted: Painted, pale: boolean): void {
    this.stop(); this.#glass = this.#still = this.#behind = ""; this.#view = view; this.#made = painted; this.#colors = colorsOf(pale);
    // no ant comes below the chamber: what is there lies on a canvas of its own, and the window does not put it together again at every frame
    const low = Math.min(view.height, Math.ceil(500 * view.k + view.y));
    this.canvas.width = this.#under.width = this.#ground.width = view.width; this.canvas.height = this.#under.height = low; this.#ground.height = view.height;
    this.canvas.style.height = `${(low / view.height) * 100}%`; this.#ground.dataset.ready = ""; this.canvas.before(this.#ground);
  }
  stop(): void { for (const picture of [this.#made?.front, this.#made?.back, this.#made?.warm, this.#made?.red]) picture?.close(); this.#made = null; this.#over.width = this.#over.height = this.#under.width = this.#under.height = this.#ground.width = this.#ground.height = 0; }

  frame(swarm: Swarm, { lean, lamp, need, edge, light: pale }: Mood): void {
    const c = this.#c, made = this.#made, view = this.#view;
    if (!made || !view) return;
    const { k, x, y, width: W } = view, H = this.canvas.height, [bx, by] = made.box, { day, warm, red } = this.#colors, px = 1.05 / Math.min(1.4, k), { left, falls, pile: heaped, laid } = swarm.things, step = (v: number) => Math.round(v * 50) / 50;
    // all that lies behind the glass moves together, so that no foot slides on the floor, and never more than the rim hides
    const dx = Math.round(lean.x * 0.5 * k), dy = Math.round((lean.y + 14) * 0.25 * k), px0 = dx - PAD, py0 = dy - PAD, lights = [step(lamp * (1 - need)), step(lamp * need)], glass = [step(edge), need > 0.5].join();
    if (glass !== this.#glass) { this.#glass = glass; for (const to of [this.#over, this.#ground]) this.#front(to, step(edge), need > 0.5, pale); }

    // only where an ant is, or was, is anything drawn again
    const still = [dx, dy, lights, glass, left, falls, heaped, laid.length].join(), columns = Math.ceil(W / TILE), rows = Math.ceil(H / TILE), now = new Uint8Array(columns * rows);
    for (const ant of swarm.ants) {
      const [X, Y, s] = seen(ant.at, REST), high = ant.load === "leaf" ? 82 : 32, wide = (n: (v: V3) => number) => (68 * Math.abs(n(ant.front)) + 54 * Math.abs(n(ant.left)) + high * Math.abs(n(ant.up))) * ant.size * s * k, rx = wide((q) => q[0]), ry = wide((q) => q[1] + q[2] * RISE), u = X * k + x + dx, v = Y * k + y + dy;
      for (let j = Math.max(0, Math.floor((v - ry) / TILE)); j <= Math.min(rows - 1, Math.floor((v + ry) / TILE)); j++) for (let i = Math.max(0, Math.floor((u - rx) / TILE)); i <= Math.min(columns - 1, Math.floor((u + rx) / TILE)); i++) now[j * columns + i] = 1;
    }
    const all = still !== this.#still || this.#were.length !== now.length, runs: [number, number, number, number][] = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) { if (!all && !now[j * columns + i] && !this.#were[j * columns + i]) continue; const from = i; while (i < columns && (all || now[j * columns + i] || this.#were[j * columns + i])) i++; runs.push([from * TILE, j * TILE, Math.min(W, i * TILE) - from * TILE, Math.min(H, (j + 1) * TILE) - j * TILE]); }
    this.#still = still; this.#were = now;

    const behind = [dx, dy, lights].join();
    if (behind !== this.#behind) {
      this.#behind = behind; const u = this.#under.getContext("2d", { alpha: false })!;
      u.globalAlpha = 1; u.globalCompositeOperation = "source-over"; u.drawImage(made.back!, px0, py0);
      u.globalCompositeOperation = "lighter";
      for (const [n, picture] of [made.warm!, made.red!].entries()) if (lights[n]) { u.globalAlpha = lights[n]; u.drawImage(picture, bx + px0, by + py0); }
    }
    c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = false;
    const again = new Path2D();
    for (const [X, Y, w, h] of runs) { again.rect((X - x - dx) / k, (Y - y - dy) / k, w / k, h / k); c.drawImage(this.#under, X, Y, w, h, X, Y, w, h); }
    c.imageSmoothingEnabled = true;
    c.setTransform(k, 0, 0, k, x + dx, y + dy); c.lineCap = c.lineJoin = "round";

    const hue = [0, 1, 2].map((i) => (warm[i] * (1 - need) + red[i] * need) * lamp);
    // a little more light on who moves than on the soil: they are what one looks for
    const lit = (p: V3, up: V3) => { const [a, b] = light(p, up); return [0, 1, 2].map((i) => Math.min(1.12, 0.24 + a * 1.12 * day[i] + b * 1.1 * hue[i])); };
    const world = c.getTransform();
    for (const ant of swarm.ants) {
      const [m, f, l] = shadeOf(ant), [X, Y, s] = seen(m, REST), flat = (v: V3): [number, number] => [v[0] * s, v[1] * s + v[2] * RISE], [a, b] = flat(f), [d, e] = flat(l);
      c.transform(a / 32, b / 32, d / 32, e / 32, X, Y); c.drawImage(this.#shade, -32, -32); c.setTransform(world);
    }
    // an ant is whole inside of what is drawn again; what lies still may not be, and is cut there
    const parts = this.#parts, inside = (draw: () => void) => { c.save(); c.clip(again); draw(); c.restore(); };
    parts.clear(); grains(parts, swarm); inside(() => drawParts(c, parts, REST, lit, px, true));
    const heap = place(PILE_AT.d, PILE_AT.v), actors: { deep: number; draw: () => void }[] = swarm.ants.map((ant) => ({ deep: dot(ant.at, TO_EYE), draw: () => { parts.clear(); build(ant.pose(GREEN), parts); drawBody(c, parts, REST, lit, px, ant.at, ant.up); } }));
    actors.push({ deep: dot(heap.p, TO_EYE), draw: () => { parts.clear(); pile(parts, heaped); inside(() => drawParts(c, parts, REST, lit, px, false, heap.p, [0, -0.9, 0.4])); } });
    actors.push({ deep: dot(LEAF_FOOT, TO_EYE), draw: () => inside(() => this.#leaf(swarm, pale)) });
    actors.sort((a, b) => a.deep - b.deep);
    for (const actor of actors) actor.draw();

    c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = false;
    for (const [X, Y, w, h] of runs) c.drawImage(this.#over, X, Y, w, h, X, Y, w, h);
  }
  /** The glass: the soil, and the light and the line of the chamber on it. */
  #front(to: OffscreenCanvas | HTMLCanvasElement, edge: number, calls: boolean, pale: boolean): void {
    const { width, k, x, y } = this.#view!, c = to.getContext("2d") as Pen;
    to.width = width; to.height = to === this.#over ? this.canvas.height : this.#view!.height;
    c.drawImage(this.#made!.front, 0, 0);
    if (!edge) return;
    c.setTransform(k, 0, 0, k, x, y); c.lineCap = c.lineJoin = "round";
    shine(c, calls ? this.#lamps.need : this.#lamps.hot, MIDDLE[0], MIDDLE[1], 400, edge * (calls ? 0.42 : 0.26), pale);
    c.strokeStyle = `rgba(${calls ? INSIDE.need : INSIDE.hot},${edge})`; c.lineWidth = calls ? 5 : 3; c.stroke(this.#edge);
  }
  #leaf({ things }: Swarm, pale: boolean): void {
    const [X, Y, s] = seen(LEAF_FOOT, REST), f = things.falls;
    drawLeaf(this.#c, { x: X - 62 * s + Math.sin(f * 9) * 20 * f, y: Y - 4 - f * f * 190, dir: 1, size: 2.1 * s, left: things.left, green: GREEN.join(), lit: 1, turn: 0.1 + Math.sin(f * 9) * 0.6 * f, back: pale ? "#f7f0e4" : "#17110d" });
  }
}
