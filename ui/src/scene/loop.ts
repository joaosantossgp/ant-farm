/** The clock of a view. 0: nothing moves, so nothing is drawn until `wake`. 1: only the ants walk, half of the frames.
 * 2: the whole view moves, every frame. */
export type Pace = 0 | 1 | 2;

export class Loop {
  #frame = 0;
  #last = 0;
  #pace: () => Pace;
  #draw: (dt: number) => void;
  #on = false;
  constructor(pace: () => Pace, draw: (dt: number) => void) { this.#pace = pace; this.#draw = draw; }
  get on(): boolean { return this.#on; }
  start(): void { this.#on = true; this.wake(); }
  stop(): void { this.#on = false; cancelAnimationFrame(this.#frame); this.#frame = 0; }
  /** Something changed: at least one frame more. */
  wake(): void { if (this.#on && !this.#frame) this.#frame = requestAnimationFrame(this.#step); }
  #step = (now: number) => {
    this.#frame = 0;
    const pace = this.#pace(), passed = now - this.#last;
    if (pace !== 1 || passed >= 30) {
      this.#last = now;
      this.#draw(Math.max(0.001, Math.min(0.05, passed / 1000)));
    }
    if (this.#pace()) this.wake();
  };
}
