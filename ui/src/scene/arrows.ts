/** Who needs the person and is out of sight: a button at the edge of the window, with an arrow to it. */
import type { Rect } from "./camera.ts";
import { clamp, nearing } from "./math.ts";
import { signElement } from "./signs.ts";
import type { Plot } from "./types.ts";

type Arrow = { id: string; name: string; button: HTMLButtonElement; sign: SVGSVGElement; width: number; height: number; shown: number; x: number; y: number; turn: number };
const GAP = 6;

export class Arrows {
  #list: Arrow[] = [];
  #words: HTMLElement;
  #go: (id: string) => void;
  constructor(words: HTMLElement, go: (id: string) => void) { this.#words = words; this.#go = go; }

  /** `again`: the letters changed, so the sizes did too. */
  set(plots: Plot[], again: boolean): void {
    const want = plots.filter((p) => p.needs === "question");
    if (!again && want.length === this.#list.length && want.every((p, i) => p.id === this.#list[i].id && p.name === this.#list[i].name)) return;
    this.clear();
    this.#list = want.map(({ id, name }) => {
      const button = document.createElement("button"), words = document.createElement("span"), sign = signElement("arrow");
      button.type = "button";
      button.className = "scene-arrow";
      button.setAttribute("aria-label", `Ir até ${name}`);
      words.textContent = name;
      button.append(sign, words);
      button.addEventListener("click", () => { this.#go(id); button.blur(); });
      this.#words.append(button);
      return { id, name, button, sign, width: button.offsetWidth, height: button.offsetHeight, shown: 0, x: 0, y: 0, turn: 0 };
    });
  }
  clear(): void { for (const { button } of this.#list) button.remove(); this.#list = []; }

  /** Returns true while one still fades. */
  place([left, top, right, bottom]: Rect, where: (id: string) => [number, number], dt: number, still: boolean): boolean {
    const cx = (left + right) / 2, cy = (top + bottom) / 2, out: Arrow[] = [];
    let moves = false;
    for (const a of this.#list) {
      const [X, Y] = where(a.id), want = +(X < left + 8 || X > right - 8 || Y < top - 22 || Y > bottom + 6);
      if (still || Math.abs(want - a.shown) < 0.02) a.shown = want; else { a.shown += (want - a.shown) * nearing(dt, 12); moves = true; }
      a.button.style.visibility = a.shown > 0.02 ? "inherit" : "hidden";
      if (a.shown <= 0.02) continue;
      const dx = X - cx, dy = Y - cy, k = Math.min((right - cx) / Math.abs(dx || 1), (bottom - cy) / Math.abs(dy || 1), 1);
      a.x = clamp(cx + dx * k, left + a.width / 2, right - a.width / 2);
      a.y = clamp(cy + dy * k, top + a.height / 2, bottom - a.height / 2);
      a.turn = Math.atan2(Y - a.y, X - a.x);
      out.push(a);
    }
    out.sort((p, q) => p.y - q.y || p.x - q.x);
    out.forEach((q, i) => {
      for (const p of out.slice(0, i)) {
        if (Math.abs(p.x - q.x) >= (p.width + q.width) / 2 + GAP || Math.abs(p.y - q.y) >= p.height + GAP) continue;
        if (p.y + p.height + GAP + q.height / 2 <= bottom) q.y = p.y + p.height + GAP;
        else q.x = p.x + (q.x < p.x ? -1 : 1) * ((p.width + q.width) / 2 + GAP);
      }
      q.button.style.opacity = String(q.shown);
      q.button.style.transform = `translate(${Math.round(q.x - q.width / 2)}px,${Math.round(q.y - q.height / 2)}px)`;
      q.sign.style.transform = `rotate(${q.turn}rad)`;
    });
    return moves;
  }
}
