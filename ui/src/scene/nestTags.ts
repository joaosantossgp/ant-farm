/** Where the name of each task goes in a nest: near its chamber, never over another name. With no room, only its sign
 * stays. The boxes are empty: the page draws the names in them, and their size is what it drew. */
import { clamp } from "./math.ts";
import type { NestPlan, Room } from "./nestPlaces.ts";
import type { Chamber, Look, NestEvents } from "./types.ts";

type Rect = [number, number, number, number];
type Tag = { box: HTMLElement; room: Room; state: Chamber["state"]; alone: boolean; text: string; width: number; height: number };
const GAP = 7;
/** Who needs the person chooses first. */
const RANK: Record<Chamber["state"], number> = { waits: 0, failed: 1, runs: 2, done: 3, queued: 4 };
const shared = (a: Rect, b: Rect) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

export class NestTags {
  #tags = new Map<number, Tag>();
  #words: HTMLElement;
  #tell: NonNullable<NestEvents["onTags"]>;
  #told = "";
  /** What else takes room there, and the size of the soil that is free. */
  #taken: Rect[] = [];
  #free = [0, 0];
  #sizes = new ResizeObserver((list) => {
    for (const tag of this.#tags.values()) if (!tag.alone && list.some((e) => e.target === tag.box)) [tag.width, tag.height] = [tag.box.offsetWidth, tag.box.offsetHeight];
    this.#place();
  });
  constructor(words: HTMLElement, tell: NonNullable<NestEvents["onTags"]>) { this.#words = words; this.#tell = tell; }

  set({ rooms, width, height }: NestPlan, chambers: Chamber[], taken: Rect[], { letter, spacing }: Look): void {
    this.#taken = taken;
    this.#free = [width, height];
    const tasks = new Map(chambers.map((c) => [c.id, c])), old = this.#tags;
    this.#tags = new Map(rooms.map((room) => {
      const had = old.get(room.id), box = had?.box ?? document.createElement("div"), task = tasks.get(room.id)!, { state } = task, text = JSON.stringify([task, letter, spacing]);
      if (!had) { box.className = "scene-tag"; this.#words.append(box); }
      box.dataset.state = state;
      // another name may be shorter, so it is drawn whole once more
      return [room.id, { box, room, state, text, alone: had?.text === text && had.alone, width: had?.width ?? 0, height: had?.height ?? 0 }];
    }));
    for (const [id, { box }] of old) if (!this.#tags.has(id)) box.remove();
    this.#sizes.disconnect();
    this.#told = "";
    this.#say();
    for (const { box } of this.#tags.values()) this.#sizes.observe(box);
  }
  /** Names of what is done show for one chamber at a time. */
  show(ids: (number | null)[]): void { for (const [id, { box }] of this.#tags) box.classList.toggle("on", ids.includes(id)); }
  clear(): void {
    this.#sizes.disconnect();
    for (const { box } of this.#tags.values()) box.remove();
    this.#tags.clear();
    this.#told = "";
  }

  #say(): void {
    const key = JSON.stringify([...this.#tags].map(([id, t]) => [id, t.alone]));
    if (key === this.#told) return;
    this.#told = key;
    this.#tell(new Map([...this.#tags].map(([id, { box, alone }]) => [id, { box, alone }])));
  }
  #place(): void {
    const [W, H] = this.#free, taken = [...this.#taken], tags = [...this.#tags.values()].filter((t) => t.width).sort((a, b) => RANK[a.state] - RANK[b.state]);
    const homes = tags.map(({ room: r }): Rect => [r.x - r.half * 0.9, r.y - r.tall * 0.9, r.x + r.half * 0.9, r.y + r.tall * 0.5]);
    tags.forEach((tag, own) => {
      const { box, room: { x, y: middle, half, tall, floor }, state } = tag, y = middle - tall;
      if (state === "done") return void put(box, clamp(x, tag.width / 2 + 8, W - tag.width / 2 - 8), y - GAP);
      const find = (w: number, h: number) => {
        let best: { x: number; y: number; at: Rect } | null = null, least = Infinity;
        const spots = [
          [x, y - GAP], [x, floor + h + GAP], [x - w * 0.36, y - GAP], [x + w * 0.36, y - GAP], [x + half + w / 2 + GAP, y + tall + h / 2], [x - half - w / 2 - GAP, y + tall + h / 2],
          [x - w * 0.36, floor + h + GAP], [x + w * 0.36, floor + h + GAP], [x, y - GAP - h], [x, floor + h * 2 + GAP], [x + half + w / 2, y - GAP], [x - half - w / 2, y - GAP],
        ];
        spots.forEach(([wantX, wantY], n) => {
          const X = clamp(wantX, w / 2 + 8, W - w / 2 - 8), Y = clamp(wantY, h + 6, H - 2), at: Rect = [X - w / 2 - 3, Y - h - 2, X + w / 2 + 3, Y + 2];
          if (taken.some((t) => shared(t, at) > 0)) return;
          const cost = n * 6 + homes.reduce((sum, home, j) => sum + shared(home, at) * (j === own ? 0.6 : 0.5), 0) * 0.12;
          if (cost < least) { least = cost; best = { x: X, y: Y, at }; }
        });
        return best as { x: number; y: number; at: Rect } | null;
      };
      const whole = find(tag.width, tag.height), spot = whole ?? find(tag.height, tag.height) ?? { x, y: y - GAP, at: [x - 14, y - GAP - 28, x + 14, y - GAP] as Rect };
      tag.alone = !whole;
      taken.push(spot.at);
      put(box, spot.x, spot.y);
    });
    this.#say();
  }
}
/** `x`: the middle of the box, `y`: its bottom. */
function put(box: HTMLElement, x: number, y: number): void {
  box.style.left = `${x}px`;
  box.style.top = `${y}px`;
  box.style.visibility = "inherit"; // never more than the layer it is in
}
