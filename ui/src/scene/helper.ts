/** One helper for the whole scene: it raises the land, paints the ground and digs the nests. One job at a time, the most urgent first. */
import type { Jobs } from "./helper.worker.ts";

/** What each job is for, the most urgent first. A newer one of the same kind takes the place of the one that waits. */
const ORDER = ["raise", "nest", "near", "far"] as const;
type Seat = (typeof ORDER)[number];
type Job = { kind: keyof Jobs; ask: unknown; done: (answer: never) => void; failed: (message: string) => void; tried: number };

export class Helper {
  #worker: Worker | null = null;
  #waiting = new Map<Seat, Job>();
  #busy: Job | null = null;
  /** The land as it was raised last: a new worker knows nothing of it. */
  #land: Job | null = null;

  ask<K extends keyof Jobs>(seat: Seat, kind: K, ask: Jobs[K][0], done: (answer: Jobs[K][1]) => void, failed: (message: string) => void): void {
    const job: Job = { kind, ask, done, failed, tried: 0 };
    this.#waiting.set(seat, job);
    if (kind === "raise") this.#land = job;
    this.#next();
  }
  /** Forgets what waits; what is being made is thrown away. */
  stop(): void {
    this.#waiting.clear();
    this.#busy = this.#land = null;
    this.#worker?.terminate();
    this.#worker = null;
  }
  #next(): void {
    if (this.#busy || !this.#waiting.size) return;
    if (!this.#worker && this.#land && !this.#waiting.has("raise")) this.#waiting.set("raise", this.#land);
    const seat = ORDER.find((s) => this.#waiting.has(s))!;
    this.#busy = this.#waiting.get(seat)!;
    this.#waiting.delete(seat);
    this.#worker ??= this.#start();
    this.#worker.postMessage([this.#busy.kind, this.#busy.ask]);
  }
  #start(): Worker {
    const worker = new Worker(new URL("./helper.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => { const job = this.#busy; this.#busy = null; this.#next(); (job?.done as ((answer: unknown) => void) | undefined)?.(data); };
    worker.onerror = (e) => {
      e.preventDefault();
      const message = e.message || "the helper did not start";
      // The page hears it as any error that nobody caught: ui/src/main.tsx. Node, in the tests, has no page.
      globalThis.dispatchEvent?.(new ErrorEvent("error", { message, filename: e.filename || "ui/src/scene/helper.ts", lineno: e.lineno, colno: e.colno }));
      this.#broke(message);
    };
    return worker;
  }
  /** A new worker, and the job once more; the second time it is given up, and said. */
  #broke(message: string): void {
    const job = this.#busy;
    this.#worker?.terminate();
    this.#worker = this.#busy = null;
    if (!job) return;
    if (job.tried++) {
      if (job === this.#land) this.#land = null;
      job.failed(message);
    } else {
      const seat = ORDER.find((s) => s === job.kind) ?? "near";
      if (!this.#waiting.has(seat)) this.#waiting.set(seat, job);
    }
    this.#next();
  }
}
