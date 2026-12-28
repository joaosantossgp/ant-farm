/** A: depth that is painted. The cave, its light and the soil at the glass are pictures made once; only the ants are drawn, with a pen. */
import { drawLeaf } from "../scene/garden.ts";
import { sheet } from "../scene/math.ts";
import { glow, shine } from "../scene/nestGround.ts";
import { INSIDE } from "../scene/soils.ts";
import { build, Parts } from "./body.ts";
import { dot, light, PILE_AT, place, RISE, seen, TO_EYE, type V3 } from "./cave.ts";
import { drawParts } from "./draw.ts";
import { colorsOf, PAD, REST, type Painted, type View } from "./paint.ts";
import { EDGE, grains, GREEN, LEAF_FOOT, MIDDLE, pile, shadeOf, type Mood, type Stage } from "./stage.ts";
import type { Swarm } from "./swarm.ts";

export class PaintedStage implements Stage {
  readonly canvas: HTMLCanvasElement;
  #c: CanvasRenderingContext2D;
  #view: View | null = null; #made: Painted | null = null; #colors = colorsOf(false);
  #parts = new Parts();
  #shade: OffscreenCanvas; #lamps = { hot: glow(INSIDE.hot), need: glow(INSIDE.need) };
  #edge = new Path2D();
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas; this.#c = canvas.getContext("2d", { alpha: false })!;
    EDGE.forEach(([x, y], i) => (i ? this.#edge.lineTo(x, y) : this.#edge.moveTo(x, y)));
    const [shade, c] = sheet(64, 64), g = c.createRadialGradient(32, 32, 4, 32, 32, 32);
    for (const [at, a] of [[0, 0.62], [0.45, 0.42], [1, 0]]) g.addColorStop(at, `rgba(12,5,2,${a})`);
    c.fillStyle = g; c.fillRect(0, 0, 64, 64); this.#shade = shade;
  }
  show(view: View, painted: Painted, pale: boolean): void {
    this.stop(); this.#view = view; this.#made = painted; this.#colors = colorsOf(pale);
    this.canvas.width = view.width; this.canvas.height = view.height;
  }
  stop(): void { for (const picture of [this.#made?.front, this.#made?.back, this.#made?.warm, this.#made?.red]) picture?.close(); this.#made = null; }

  frame(swarm: Swarm, { lean, lamp, need, edge, beat, light: pale }: Mood): void {
    const c = this.#c, made = this.#made, view = this.#view;
    if (!made || !view) return;
    const { k, x, y } = view, [bx, by] = made.box, { day, warm, red } = this.#colors, px = 1.05 / Math.min(1.4, k);
    // all that lies behind the glass moves together, so that no foot slides on the floor, and never more than the rim hides
    const dx = lean.x * 0.5 * k, dy = (lean.y + 14) * 0.25 * k, px0 = dx - PAD, py0 = dy - PAD;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = "copy";
    c.drawImage(made.back!, px0, py0);
    c.globalCompositeOperation = "lighter";
    if (lamp * (1 - need) > 0.01) { c.globalAlpha = lamp * (1 - need); c.drawImage(made.warm!, bx + px0, by + py0); }
    if (lamp * need > 0.01) { c.globalAlpha = lamp * need * (0.85 + 0.15 * beat); c.drawImage(made.red!, bx + px0, by + py0); }
    c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
    c.setTransform(k, 0, 0, k, x + dx, y + dy); c.lineCap = c.lineJoin = "round";

    const hue = [0, 1, 2].map((i) => (warm[i] * (1 - need) + red[i] * need) * lamp);
    // a little more light on who moves than on the soil: they are what one looks for
    const lit = (p: V3, up: V3) => { const [a, b] = light(p, up); return [0, 1, 2].map((i) => Math.min(1.12, 0.24 + a * 1.12 * day[i] + b * 1.1 * hue[i])); };
    const world = c.getTransform();
    for (const ant of swarm.ants) {
      const [m, f, l] = shadeOf(ant), [X, Y, s] = seen(m, REST), flat = (v: V3): [number, number] => [v[0] * s, v[1] * s + v[2] * RISE], [a, b] = flat(f), [d, e] = flat(l);
      c.transform(a / 32, b / 32, d / 32, e / 32, X, Y); c.drawImage(this.#shade, -32, -32); c.setTransform(world);
    }
    const parts = this.#parts, draw = (at: V3, up: V3, alone = false) => drawParts(c, parts, REST, lit, px, alone, at, up);
    parts.clear(); grains(parts, swarm); draw([0, 0, 0], [0, -1, 0], true);
    const heap = place(PILE_AT.d, PILE_AT.v), actors: { deep: number; draw: () => void }[] = swarm.ants.map((ant) => ({ deep: dot(ant.at, TO_EYE), draw: () => { parts.clear(); build(ant.pose(GREEN), parts); draw(ant.at, ant.up); } }));
    actors.push({ deep: dot(heap.p, TO_EYE), draw: () => { parts.clear(); pile(parts, swarm.things.pile); draw(heap.p, [0, -0.9, 0.4]); } });
    actors.push({ deep: dot(LEAF_FOOT, TO_EYE), draw: () => this.#leaf(swarm, pale) });
    actors.sort((a, b) => a.deep - b.deep);
    for (const actor of actors) actor.draw();

    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(made.front, 0, 0); c.setTransform(k, 0, 0, k, x, y);
    if (edge > 0.01) {
      const calls = need > 0.5;
      shine(c, calls ? this.#lamps.need : this.#lamps.hot, MIDDLE[0], MIDDLE[1], 400, edge * (calls ? 0.36 + 0.12 * beat : 0.26), pale);
      c.strokeStyle = `rgba(${calls ? INSIDE.need : INSIDE.hot},${edge})`; c.lineWidth = calls ? 5 : 3; c.stroke(this.#edge);
    }
  }
  #leaf({ things }: Swarm, pale: boolean): void {
    const [X, Y, s] = seen(LEAF_FOOT, REST), f = things.falls;
    drawLeaf(this.#c, { x: X - 62 * s + Math.sin(f * 9) * 20 * f, y: Y - 4 - f * f * 190, dir: 1, size: 2.1 * s, left: things.left, green: GREEN.join(), lit: 1, turn: 0.1 + Math.sin(f * 9) * 0.6 * f, back: pale ? "#f7f0e4" : "#17110d" });
  }
}
