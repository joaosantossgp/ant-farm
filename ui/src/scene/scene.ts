/** All of the drawing in one box of the page: the land, the nest, and the way between them. */
import "./scene.css";

import { Cut } from "./cut.ts";
import { Helper } from "./helper.ts";
import { Land } from "./land.ts";
import { LandMap } from "./map.ts";
import { Nest } from "./nest.ts";
import type { Chamber, LandEvents, LandView, Look, NestEvents, NestView, Plot } from "./types.ts";

export class Scene {
  readonly land: LandView;
  readonly nest: NestView;
  #land: Land;
  #nest: Nest;
  #cut: Cut;
  #map: LandMap;
  #helper = new Helper();
  #listening = new AbortController();
  #sizes: ResizeObserver;
  #parts: HTMLElement[];

  /** `stage` is empty and has a size of its own. Its `data-at` says where the person is: "land", "cut", "opening" or "nest". */
  constructor(stage: HTMLElement, events: { land: LandEvents; nest: NestEvents }) {
    const part = <K extends "canvas" | "div">(tag: K, name: string) => { const el = document.createElement(tag); el.className = name; stage.append(el); return el; };
    const land = part("canvas", "scene-land"), nest = part("canvas", "scene-nest"), landWords = part("div", "scene-words scene-land-words"), nestWords = part("div", "scene-words scene-nest-words");
    // a picture for the eye: the list of projects says the same in words
    land.ariaHidden = nest.ariaHidden = "true";
    this.#parts = [land, nest, landWords, nestWords];
    this.land = this.#land = new Land(land, landWords, events.land, this.#helper);
    this.nest = this.#nest = new Nest(nest, nestWords, events.nest, this.#helper);
    this.#cut = new Cut(this.#land, this.#nest, stage);
    this.#map = new LandMap({ lend: () => this.#land.lend(), inside: () => this.#cut.inside, pick: (id) => this.#land.pick(id), enter: (id) => events.land.onEnter?.(id) });
    this.#land.onPaint = () => this.#map.loop.wake();
    const { signal } = this.#listening;
    stage.classList.add("scene");
    stage.addEventListener("wheel", (e) => { if (!this.#land.away) return; e.preventDefault(); this.#land.wheeled = performance.now(); this.#nest.turn(e.deltaY); }, { signal, passive: false });
    // the machine let go of the pictures: all of them again
    let again = 0;
    for (const [canvas, on] of [[land, events.land], [nest, events.nest]] as const) {
      let lost = 0;
      // it mostly comes back by itself; when it does not, the view would stay blank without a word
      canvas.addEventListener("contextlost", () => { lost = window.setTimeout(() => { if (!signal.aborted) on.onFail?.("the canvas was lost and did not come back"); }, 1500); }, { signal });
      canvas.addEventListener("contextrestored", () => { clearTimeout(lost); clearTimeout(again); again = window.setTimeout(() => { this.#land.again(); this.#nest.again(); this.#cut.refresh(); }, 60); }, { signal });
    }
    this.#sizes = new ResizeObserver(() => {
      const width = Math.round(stage.clientWidth), height = Math.round(stage.clientHeight), scale = Math.min(2, window.devicePixelRatio || 1);
      if (!width || !height) return; // minimized, or not shown
      this.#cut.settle();
      this.#land.size(width, height, scale);
      this.#nest.size(width, height, scale);
      this.#cut.refresh();
    });
    this.#sizes.observe(stage);
  }
  /** Tells both views at once. `inside`: the project whose nest is open or about to be, with its tasks. */
  show(plots: Plot[], look: Look, inside: { plot: Plot; chambers: Chamber[] } | null): void {
    this.#cut.look = look;
    this.#land.show(plots, look);
    if (this.#cut.inside !== null && !plots.some((plot) => plot.id === this.#cut.inside)) this.#cut.leave(); // the project is gone
    if (inside) this.#nest.show(inside.plot, inside.chambers, look);
    this.#cut.refresh();
    this.#map.loop.wake();
  }
  /** Draws all of the land, small, on a canvas of the page, until it is given null. The map sets the size of the canvas. A
   * click enters a project, and the arrows and Enter are for the map while it is there. */
  map(canvas: HTMLCanvasElement | null): void { this.#map.on(canvas); }
  /** Goes into the nest of a project that `show` was given. */
  enter(id: string): void { this.#cut.enter(id); }
  leave(): void { this.#cut.leave(); }
  stop(): void {
    this.#listening.abort();
    this.#sizes.disconnect();
    this.#map.off();
    this.#cut.stop();
    this.#land.stop();
    this.#nest.stop();
    this.#helper.stop();
    for (const el of this.#parts) el.remove();
  }
}
