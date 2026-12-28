/** Going closer, or back: what was seen grows out of one point and what comes grows into the window. */
import { lerp, sheet, soft } from "../scene/math.ts";

const TIME = 0.46;
export class Zoom {
  #was: OffscreenCanvas | null = null;
  #x = 0; #y = 0; #in = true; #t = 1;
  get on(): boolean { return this.#t < 1; }
  /** Keeps what `from` shows now. `x`, `y`: in its own points, where the closer look is. */
  start(from: HTMLCanvasElement, x: number, y: number, closer: boolean): void {
    this.drop();
    const [copy, c] = sheet(from.width, from.height);
    c.drawImage(from, 0, 0);
    this.#was = copy; this.#x = x; this.#y = y; this.#in = closer; this.#t = 0;
  }
  drop(): void { if (this.#was) this.#was.width = this.#was.height = 0; this.#was = null; this.#t = 1; }
  /** Draws both. `next` draws what comes, on the whole canvas, whose transform is 1. */
  paint(c: CanvasRenderingContext2D, dt: number, next: () => void): void {
    this.#t = Math.min(1, this.#t + dt / TIME);
    const was = this.#was, { width: W, height: H } = c.canvas, k = soft(this.#t, 0, 1);
    if (!was || this.#t >= 1) { this.drop(); next(); return; }
    const at = (scale: number, x: number, y: number) => c.setTransform(scale, 0, 0, scale, x * (1 - scale), y * (1 - scale));
    if (this.#in) {
      at(lerp(1, 3.4, k), this.#x, this.#y); c.drawImage(was, 0, 0);
      c.globalAlpha = soft(this.#t, 0.25, 0.9); at(lerp(0.5, 1, k), this.#x, this.#y); next();
    } else {
      at(1, 0, 0); next();
      c.globalAlpha = 1 - soft(this.#t, 0.1, 0.8); at(lerp(1, 0.4, k), W / 2, H / 2); c.drawImage(was, 0, 0);
    }
    c.globalAlpha = 1; at(1, 0, 0);
  }
}
