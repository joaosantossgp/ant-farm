/** Which words show on the land, and where: names by how near it is seen, never one over another, and the boxes of the cards. */
import { NEAR, type Rect } from "./camera.ts";
import { clamp, lerp, nearing, soft, type Pen } from "./math.ts";
import type { Plates, State } from "./plates.ts";
import type { Plot } from "./types.ts";

/** What a hill remembers of its words from one frame to the next. */
export type Words = {
  /** How much of the name and of the line under it shows; how far the card is open, and to which side. */
  name: number; line: number; card: number; side: 1 | -1;
  /** Where the pointer finds them, in pixels. */
  nameAt: Rect | null; starAt: Rect | null; cardAt: Rect | null;
  box: HTMLElement | null;
};
export const noWords = (): Words => ({ name: 0, line: 0, card: 0, side: 1, nameAt: null, starAt: null, cardAt: null, box: null });
export type Named = { plot: Plot; words: Words; X: number; Y: number; mouth: number; shown: number; state: State };
type Scene = { plates: Plates; z: number; room: number; width: number; height: number; top: number; ink: string; lit: string | null; stars: boolean; still: boolean; dt: number; /** The names stand over the mouths: under them are the nests. */ above?: boolean };

const over = (a: Rect, b: Rect) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const RANK: Record<State, number> = { need: 0, failed: 1, runs: 2, quiet: 3 };

/** `room`: pixels between two hills. Who has a star gets a place first, then who needs the person. Returns true while something still fades. */
export function drawWords(c: Pen, hills: Named[], s: Scene): boolean {
  const near = soft(s.z, ...NEAR), middle = soft(s.room, 205, 262), far = soft(s.room, 92, 128), names: Rect[] = [], cards: Rect[] = [], { plates } = s;
  let moves = false;
  const ease = (from: number, to: number, speed: number) => {
    if (s.still || Math.abs(to - from) < 0.004) return to;
    moves = true;
    return from + (to - from) * nearing(s.dt, speed);
  };
  const order = [...hills].sort((a, b) => +(b.plot.id === s.lit) - +(a.plot.id === s.lit) || +(b.plot.star !== null) - +(a.plot.star !== null) || RANK[a.state] - RANK[b.state] || (a.plot.id < b.plot.id ? -1 : 1));
  for (const { plot, words: w, X, Y, mouth, shown, state } of order) {
    const lit = plot.id === s.lit, name = plates.name(plot), wide = near > 0.02 && w.box ? w.box.offsetWidth : 0, tall = wide ? w.box!.offsetHeight : 0, has = wide > 0 && tall > 0;
    // near, the name goes up to the head of the card, beside the mouth
    const top = s.above ? Y - 30 - tall : clamp(Y - (tall - name.height - 5) / 2, s.top + name.height, Math.max(s.top + name.height, s.height - 80 - tall)), side = X + mouth + 28 + wide > s.width ? -1 : 1;
    if (w.card < 0.01) w.side = side;
    const left = s.above ? X - wide / 2 : w.side > 0 ? X + mouth + 20 : X - mouth - 20 - wide, card: Rect = [left, top - name.height - 5, left + wide, top + tall];
    const fits = has && near > 0.5 && (s.above ? left > 4 && left + wide < s.width - 4 && top > s.top + name.height && Y < s.height - 20 : side === w.side && X > 0 && X < s.width && Y > s.top - 10 && Y < s.height - 50 && Y > top + 8 && Y < card[3] + 14) && !cards.some((u) => over(u, [card[0] - 6, card[1] - 6, card[2] + 6, card[3] + 6]));
    if (fits) cards.push(card);
    if (w.card !== +fits) { w.card = s.still ? +fits : clamp(w.card + (fits ? 1 : -1) * s.dt * 5, 0, 1); moves = true; }
    const open = has ? w.card ** 2 * (3 - 2 * w.card) : 0;
    const x = lerp(X, left + name.width / 2, open), said = s.above && middle > 0.01 ? plates.line(plot) : null, y = lerp(s.above ? Y - 13 - mouth * 0.6 - name.height - (said ? said.height + 3 : 0) : Y + mouth * 0.77 + 6 + (state === "need" || state === "failed" ? 3 : 0), top - name.height - 5, open), at: Rect = [x - name.width / 2 - 4, y - 1, x + name.width / 2 + 4, y + name.height + 1];
    const want = (lit ? 1 : names.some((u) => over(u, at)) ? 0 : Math.max(middle, state === "quiet" ? 0 : far)) * shown;
    w.name = ease(w.name, want, 13);
    if (want > 0.2) names.push(at);
    w.nameAt = w.name > 0.4 ? at : null;

    const starred = plot.star !== null, star = starred || s.stars ? w.name * (starred ? Math.max(middle, near) : near) : 0;
    w.starAt = null;
    if (star > 0.02) {
      const plate = plates.star(starred), px = x + name.width / 2 + plate.width / 2 + 3;
      plates.draw(c, plate, px, y + (name.height - plate.height) / 2, star);
      if (s.stars && near > 0.5) w.starAt = [px - 15, y - 3, px + 15, y + name.height + 3];
    }
    const line = middle > 0.01 && open < 0.99 ? plates.line(plot) : null;
    if (line) {
      const under = y + name.height + 3, place: Rect = [X - line.width / 2, under, X + line.width / 2, under + line.height];
      w.line = ease(w.line, lit || !names.some((u) => u !== at && over(u, place)) ? middle : 0, 13);
      plates.draw(c, line, X, under, w.line * shown * (1 - open));
      if (w.line > 0.2) names.push(place);
    }
    w.cardAt = null;
    if (w.box) {
      const alpha = soft(open, 0.3, 1) * shown;
      w.box.style.visibility = alpha > 0.01 ? "inherit" : "hidden";
      w.box.style.opacity = String(alpha);
      w.box.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`;
      if (alpha > 0.01) {
        c.globalAlpha = alpha; c.strokeStyle = `rgba(${s.ink},.7)`; c.lineWidth = 1;
        c.beginPath(); if (s.above) { c.moveTo(X, Y - 6); c.lineTo(X, top + tall); } else { c.moveTo(X + w.side * mouth * 0.98, Y); c.lineTo(w.side > 0 ? left : left + wide, Y); } c.stroke(); c.globalAlpha = 1;
        if (near > 0.5 && w.card > 0.5) w.cardAt = s.above ? [left, top, left + wide, top + tall] : [w.side > 0 ? X : left, top, w.side > 0 ? left + wide : X, top + tall];
      }
    }
    plates.draw(c, name, x, y, w.name);
  }
  return moves;
}
