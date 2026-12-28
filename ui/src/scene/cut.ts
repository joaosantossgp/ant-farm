/** The way in and out: the ground is cut along the line of the surface, like a drawer. One part slides up, the other down,
 * and the inside rises between them. It runs by the clock, so it cannot stop half way, and it can turn round at any moment. */
import type { Eye } from "./camera.ts";
import type { Land } from "./land.ts";
import { Loop } from "./loop.ts";
import { clamp } from "./math.ts";
import type { Nest } from "./nest.ts";
import { tones, triple } from "./soils.ts";
import type { Look } from "./types.ts";

/** Seconds. After a wait for the nest the ground opens faster, never under the second number, to be inside in time. */
const LASTS = [0.4, 0.24] as const, IN_TIME = 0.56;
/** A nest that takes longer than this to dig says so with a ring that beats around its mouth, in milliseconds. */
const PATIENCE = 180;

export class Cut {
  /** The project whose nest the person is in, or goes into. The cut is only the picture of the way. */
  inside: string | null = null;
  look: Look | null = null;
  #land: Land;
  #nest: Nest;
  #stage: HTMLElement;
  /** The land stands still while the ground opens: one picture of it is enough. */
  #photo = document.createElement("canvas");
  #way: { t: number; to: 0 | 1; X: number; Y: number; lasts: number } | null = null;
  #want: { id: string; since: number } | null = null;
  /** Where the land was looked at from before the person went in; null: all of it. */
  #eye: Eye | null = null;
  /** Whose nest the cut that goes on shows. */
  #closing: string | null = null;
  #ahead = 0;
  #loop = new Loop(() => (this.#way ? 2 : 0), (dt) => this.#step(Math.min(0.034, dt)));

  constructor(land: Land, nest: Nest, stage: HTMLElement) {
    this.#land = land; this.#nest = nest; this.#stage = stage;
    nest.onReady = () => { if (this.#want && nest.isReady(this.#want.id)) this.#open(this.#want.id); };
    nest.onBroken = () => this.#giveUp();
    land.waits = () => this.#want !== null;
    land.after = () => {
      const want = this.#want, late = want ? performance.now() - want.since : 0;
      if (!want) return;
      if (late > PATIENCE) land.ring(want.id, late / 1000);
      land.loop.wake();
    };
    this.#rest();
  }
  get #still(): boolean { return this.look?.motion === "little"; }
  /** After `nest.show` of the same project. */
  enter(id: string): void {
    if (this.inside === id) return;
    this.#want = { id, since: performance.now() };
    if (this.#nest.isReady(id)) this.#open(id); else this.#land.loop.wake();
  }
  leave(): void {
    this.#giveUp();
    const id = this.inside, land = this.#land;
    if (id === null) return;
    this.inside = null;
    if (this.#way) { this.#way.to = 0; return; }
    land.camera.jump(land.camera.back(this.#eye));
    if (this.#still) return this.#rest();
    this.#portrait(1);
    this.#begin(id, 0);
  }
  /** The end of the way, at once. */
  settle(): void { if (this.#way) this.#rest(); }
  stop(): void { clearTimeout(this.#ahead); this.#want = null; this.#loop.stop(); this.#photo.width = this.#photo.height = 0; }

  #giveUp(): void { this.#want = null; if (this.inside === null && !this.#way) this.#nest.close(); }
  #open(id: string): void {
    const land = this.#land, { camera } = land, from = this.inside;
    const waited = this.#want ? (performance.now() - this.#want.since) / 1000 : 0;
    this.#want = null;
    land.letGo();
    if (this.#way && from === null && this.#closing === id) { this.inside = id; this.#way.to = 1; return; } // still closing: it opens again from where it is
    this.#way = null;
    this.#loop.stop();
    if (from === null) this.#eye = camera.isWhole ? null : { ...camera.ahead() }; // from one nest to another, the person comes out over the second
    else { const h = land.placeOf(id); if (h) this.#eye = camera.center(h[0], h[1], Math.max(this.#eye?.z ?? 0, camera.whole().z)); }
    camera.jump(from === null ? camera.eye : camera.back(this.#eye));
    this.inside = id;
    land.away = true;
    this.#nest.open();
    if (from !== null || this.#still) return this.#rest();
    this.#portrait(0);
    this.#begin(id, 1, clamp(IN_TIME - waited, LASTS[1], LASTS[0]));
  }
  /** `dt`: time for the land to settle first, when it was not on the screen. */
  #portrait(dt: number): void { if (dt) this.#land.portrait(this.#photo, dt); this.#land.portrait(this.#photo, 0); }
  #begin(id: string, to: 0 | 1, lasts: number = LASTS[0]): void {
    const at = this.#land.where(id);
    if (!at) return this.#rest(); // the project is not there any more
    this.#closing = id;
    this.#way = { t: 1 - to, to, X: at[0], Y: at[1], lasts: this.#land.isSide ? lasts * 1.6 : lasts };
    clearTimeout(this.#ahead);
    this.#land.loop.stop();
    this.#nest.loop.stop();
    this.#stage.dataset.at = "cut";
    this.#land.seen = true;
    this.#loop.start();
  }
  /** Stands still on one side or the other. */
  #rest(): void {
    const land = this.#land, nest = this.#nest;
    this.#way = this.#closing = null;
    this.#loop.stop();
    clearTimeout(this.#ahead);
    if (this.inside === null) {
      this.#photo.width = this.#photo.height = 0;
      if (!this.#want) nest.close();
      land.away = false;
      land.seen = true;
      this.#stage.dataset.at = "land";
      land.loop.start();
      return;
    }
    this.#stage.dataset.at = "nest";
    land.loop.stop();
    land.seen = false;
    nest.loop.start();
    if (!this.#still) this.#prepare(500);
  }
  /** The land the person will come back to is made ready while they look at the nest, so the way out does not wait. */
  #prepare(wait: number): void {
    clearTimeout(this.#ahead);
    this.#ahead = window.setTimeout(() => { this.#land.camera.jump(this.#land.camera.back(this.#eye)); this.#portrait(1); }, wait);
  }
  /** After another look, size or land: nobody else paints it while the person is inside. */
  refresh(): void { if (this.inside !== null && !this.#way && this.#land.isStale) this.#prepare(100); }
  #step(dt: number): void {
    const way = this.#way;
    if (!way) return;
    way.t = clamp(way.t + ((way.to ? 1 : -1) * dt) / way.lasts, 0, 1);
    if (way.t === way.to) return this.#rest();
    this.#nest.paint(dt);
    this.#draw(way.t * way.t * (3 - 2 * way.t), way.X, way.Y);
    if (way.to && way.t > 0.8) this.#stage.dataset.at = "opening"; // the names come in with the last of it
  }
  #draw(e: number, X: number, Y: number): void {
    const { canvas, camera: { width: W, height: H } } = this.#land, c = canvas.getContext("2d", { alpha: false })!, ground = this.#nest.ground;
    if (!ground || !this.look) return;
    if (this.#land.isSide) return this.#closer(c, e, X, Y, ground.at(ground.mouth), canvas.width / W);
    const k = canvas.width / W, my = ground.at(ground.mouth), line = triple(tones(this.look.mode).line);
    const edge = (dy: number) => { c.beginPath(); for (let x = -4; x <= W + 4; x += 8) c.lineTo(x, ground.at(clamp(x - X + ground.mouth, 0, W)) - my + Y + dy); };
    drawAside(c, this.#nest.canvas, (X - ground.mouth) * (1 - e) * k, ((Y - my) * (1 - e) + H * 0.32 * e * (1 - e)) * k);
    c.setTransform(k, 0, 0, k, 0, 0);
    for (const [side, dy] of [[-1, -(Y + 40) * e], [1, (H - Y + 40) * e]]) {
      const end = side < 0 ? -9 : H + 9;
      c.save();
      edge(dy); c.lineTo(W + 4, end); c.lineTo(-4, end); c.closePath();
      c.save(); c.translate(0, side < 0 ? 5 : -5); c.fillStyle = `rgba(10,4,0,${0.34 * Math.min(1, e * 6)})`; c.fill(); c.restore();
      c.clip();
      c.drawImage(this.#photo, 0, Math.round(dy * k) / k, W, H);
      c.restore();
      edge(dy); c.strokeStyle = `rgba(${line},${0.85 * Math.min(1, e * 6)})`; c.lineWidth = 1.2; c.stroke();
    }
  }
  /** From the hills into the nest of one of them: it comes closer until the mouths are one over the other, and only then the
   * nest shows, whole: smaller than the window, its edges would be seen. */
  #closer(c: CanvasRenderingContext2D, e: number, X: number, Y: number, mouthY: number, k: number): void {
    const { width: W, height: H } = this.#land.camera, mouth = this.#nest.ground!.mouth, there = clamp(e / 0.55, 0, 1), x = X + (mouth - X) * there, y = Y + (mouthY - Y) * there, near = 5.5 ** e;
    c.setTransform(k, 0, 0, k, 0, 0);
    c.fillStyle = tones(this.look!.mode).sky; c.fillRect(0, 0, W, H);
    c.drawImage(this.#photo, x - X * near, y - Y * near, W * near, H * near);
    c.globalAlpha = clamp((e - 0.55) / 0.35, 0, 1);
    if (e > 0.55) c.drawImage(this.#nest.canvas, 0, 0, W, H);
    c.globalAlpha = 1;
  }
}

/** A picture moved aside; its edges are drawn out over the holes. */
function drawAside(c: CanvasRenderingContext2D, image: HTMLCanvasElement, moveX: number, moveY: number): void {
  const dx = Math.round(moveX), dy = Math.round(moveY), w = image.width, h = image.height, ax = Math.abs(dx), ay = Math.abs(dy);
  const sx = dx > 0 ? 0 : w - 1, sy = dy > 0 ? 0 : h - 1, x = dx > 0 ? 0 : w - ax, y = dy > 0 ? 0 : h - ay;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(image, dx, dy);
  if (ax) c.drawImage(image, sx, 0, 1, h, x, dy, ax, h);
  if (ay) c.drawImage(image, 0, sy, w, 1, dx, y, w, ay);
  if (ax && ay) c.drawImage(image, sx, sy, 1, 1, x, y, ax, ay);
}
