/** Who works in a nest: one ant for each task that runs, waits or is done, where its kind works. When the stage changes
 * the old one goes out by the tunnel, the new one comes in, and they greet where they meet. No drawing. */
import { SIZES } from "./antSide.ts";
import { chance, lerp, soft, type Point } from "./math.ts";
import type { Room } from "./nestPlaces.ts";
import type { Road, Stand, Stretch } from "./road.ts";
import type { Body, Chamber } from "./types.ts";
import { Goer, INWARD, OUTWARD } from "./walk.ts";

/** What a task asks for. `state`: "waits" is the call for the person, "done" the garden. */
export type Post = { room: Room; road: Road; state: "runs" | "waits" | "done"; caste: NonNullable<Body>; ai: string | null };
/** Where it goes next, how fast, and then how long it stays there and how low it bows. */
type Errand = { to: number; pace: number; rest: number; bow: number };

/** How much ground it walks in a second, for each unit of its size: 71 is two steps of each leg. */
const PACE: Record<NonNullable<Body>, number> = { carrier: 76, gardener: 34, soldier: 40, scout: 46 };
/** Who comes or goes for good is quicker, the more so the longer the way. */
const hurry = ({ length }: Road) => lerp(115, 170, soft(length, 500, 1500));
const GREETS = 1.4, LEAF = 0.66;
/** A body is 100 units long, 50 to each side; with the feelers it reaches a little more. */
const BODY = 50, REACH = 62;

export const placeOf = ({ state, work, ai }: Chamber): Pick<Post, "state" | "caste" | "ai"> | null =>
  state === "runs" ? { state, caste: work ?? "carrier", ai } : state === "waits" ? { state, caste: "soldier", ai } : state === "done" ? { state, caste: "gardener", ai } : null;

export class Worker extends Goer {
  post: Post;
  load: number;
  /** Goes out for good. */
  leaves = false;
  readonly seed: number;
  /** The place on the ground, of the few there are, of a scout. */
  slot = 0;
  /** Seconds left of a greeting, and whom it greeted. */
  greets = 0;
  met: Worker | null = null;
  #errand: Errand | null = null;
  #rested = 0;
  #next: () => number;
  #far = false;

  constructor(post: Post) {
    super();
    this.post = post;
    this.seed = 3 + post.room.seat * 4;
    this.#next = chance(this.seed * 17 + 3);
    this.load = post.caste === "carrier" ? LEAF : 0.8;
  }
  /** Of an ant of size 1, before SIZES. */
  get size(): number { return this.#sizeAt(this.d); }
  #sizeAt(d: number): number {
    const { room, road, state, caste } = this.post, own = SIZES[caste];
    return road.size(d, room.half * (state === "waits" ? 0.0111 : 0.0104) * own) / own;
  }
  /** In pixels, from the middle to one end. */
  get reach(): number { return BODY * this.size * SIZES[this.post.caste]; }
  get hidden(): boolean { return this.d <= this.post.road.brow; }
  get comes(): boolean { return !this.leaves && this.yaw < Math.PI / 2; }
  /** It stands where it calls the person. */
  get calls(): boolean { return this.post.state === "waits" && !this.leaves && this.#errand?.rest === Infinity && this.#rested > 0 && Math.abs(this.yaw - this.#front) < 0.01; }
  /** The call looks to the right, whatever side the door is on. */
  get #front(): number { return this.post.road.side > 0 ? INWARD : OUTWARD; }
  get stand(): Stand { return this.post.road.at(this.d, this.lane, this.reach * 0.6); }

  /** Another state or another way for the same ant: it goes to its new place from where it is. */
  move(post: Post): void {
    if (post.state !== this.post.state) this.#errand = null;
    this.post = { ...post, ai: post.ai ?? this.post.ai };
  }
  leave(): void { this.leaves = true; this.met = null; this.#errand = { to: 0, pace: hurry(this.post.road), rest: 0, bow: 0 }; this.#rested = 0; }
  come(): void { this.leaves = false; this.met = null; this.#errand = null; }

  #stretch(): Stretch {
    const { road, caste, state } = this.post;
    return state !== "runs" ? road.floor : caste === "scout" ? road.scouts[this.slot % road.scouts.length] : caste === "soldier" ? road.door : road.floor;
  }
  /** What it does next. `first`: it comes from somewhere else. */
  #plan(first: boolean): Errand {
    const { road, room, state, caste } = this.post, next = this.#next, [from, to] = this.#stretch(), fast = hurry(road), pace = first ? fast : PACE[caste];
    this.#far = first || !this.#far;
    if (state === "waits") return { to: road.onFloor(-0.0444 * room.half), pace: fast, rest: Infinity, bow: -0.55 };
    if (state === "done") return { to: this.#far ? to : from, pace: first ? fast : 70, rest: next() < 0.3 ? 0.5 + next() * 1.5 : 0, bow: 0 };
    if (caste === "carrier") return this.#far ? { to: (from + to) / 2, pace, rest: 4 + next() * 2, bow: 0.7 } : { to: 0, pace, rest: 0.4 + next() * 1.6, bow: 0 };
    if (caste === "gardener") return { to: lerp(from, to, next()), pace, rest: 4 + next() * 5, bow: 1.3 };
    // it looks out most of the time
    if (caste === "soldier") return this.#far ? { to, pace, rest: 1 + next() * 2, bow: 0 } : { to: from, pace, rest: 8 + next() * 6, bow: 0 };
    return { to: lerp(from, to, next()), pace, rest: 1.1 + next() * 1.2, bow: 1 };
  }
  /** At work at once, with no way to walk. `moves` false: it stands still there, and each kind is known by its place. */
  settle(moves: boolean): void {
    const { road, state, caste } = this.post, [from, to] = this.#stretch(), share = (this.post.room.seat * 0.618 + 0.3) % 1;
    this.lane = 1;
    this.greets = 0;
    this.#errand = this.#plan(true);
    if (state === "waits") { this.d = this.#errand.to; this.yaw = this.#front; this.phase = 0.1; this.#rested = 1; this.still = 1; this.bow = -0.55; return; }
    if (state === "runs" && caste === "carrier") { // somewhere on its way; still, always with the leaf
      const start = road.brow + 60, end = road.floor[0] - 40;
      this.d = lerp(start, end, moves ? share : 0.35 + share * 0.5);
      if (moves && this.post.room.seat % 2) { this.#errand = this.#plan(false); this.yaw = OUTWARD; this.load = 0; }
    } else {
      this.d = moves ? lerp(from, to, share) : caste === "soldier" && state === "runs" ? from : (from + to) / 2;
      this.#errand.to = this.d;
      if (caste === "soldier" && state === "runs") { this.yaw = OUTWARD; this.#far = false; this.#errand.rest = 5 + share * 5; }
    }
    this.phase = share;
    if (moves) return;
    this.still = 1;
    this.bow = this.#errand.bow * +(caste === "gardener" || caste === "scout");
  }

  step(dt: number, side: 1 | -1): void {
    const { caste, state } = this.post, own = SIZES[caste];
    this.keep(side, dt);
    if (this.greets > 0) { this.greets -= dt; this.hold(dt); return; }
    const errand = (this.#errand ??= this.#plan(true));
    if (!this.go(errand.to, errand.pace, this.size, own, dt)) { this.#rested = 0; return; }
    this.#rested += dt;
    const r = this.#rested, down = soft(r, 0, 0.6) * soft(errand.rest - r, 0, 0.6);
    if (state === "waits") { if (this.turn(this.#front, own, dt)) this.bow = errand.bow * down; return; }
    this.bow = errand.bow * down;
    // the leaf is cut up in the chamber, and the next one is taken behind the hill
    if (caste === "carrier" && state === "runs") this.load = this.#far ? Math.min(this.load, LEAF * soft(errand.rest - r, 0.6, 3.6)) : LEAF;
    if (r < errand.rest || this.leaves) return;
    this.bow = this.#rested = 0;
    this.#errand = this.#plan(false);
  }
}

const same = (worker: Worker, post: Post) => worker.post.caste === post.caste && (!worker.post.ai || !post.ai || worker.post.ai === post.ai);

export class Workers {
  all: Worker[] = [];
  #posts = new Map<number, Post>();

  /** `rooms`: every chamber there is, also one with nobody at work. `seen`: the person looks, so a change is played; else
   * everybody is in place at once. `moves`: not with little motion. */
  set(posts: Post[], rooms: Room[], seen: boolean, moves: boolean): void {
    this.#posts = new Map(posts.map((post) => [post.room.id, post]));
    this.all = this.all.filter((w) => rooms.some(({ id }) => id === w.post.room.id)); // a chamber that is gone took its tunnel with it
    if (seen && moves) return this.#change();
    this.all = [];
    for (const post of posts) this.#add(post).settle(moves);
  }
  /** Everybody walks for `dt`. `passers`: the feet of who only passes. */
  step(dt: number, passers: Point[]): void {
    this.#change();
    const stands = this.all.map((w) => w.stand);
    this.all.forEach((w, i) => {
      const other = this.all.find((o) => o !== w && o.post.room.id === w.post.room.id);
      if (other && w.leaves && !other.leaves) this.#greet(w, other);
      w.step(dt, this.#side(i, stands, passers));
    });
    this.all = this.all.filter((w) => !(w.leaves && w.hidden));
  }

  #add(post: Post): Worker {
    const worker = new Worker(post), taken = this.all.filter((w) => w.post.caste === "scout" && !w.leaves).map((w) => w.slot);
    while (taken.includes(worker.slot)) worker.slot++;
    this.all.push(worker);
    return worker;
  }
  /** Brings who is there nearer to what each task asks for now. One comes and one goes at most: what changes meanwhile
   * waits for the one who goes to be out, and then only the last of it counts. */
  #change(): void {
    for (const id of new Set([...this.#posts.keys(), ...this.all.map((w) => w.post.room.id)])) {
      const post = this.#posts.get(id), mine = this.all.filter((w) => w.post.room.id === id), goes = mine.find((w) => w.leaves);
      let here = mine.find((w) => !w.leaves);
      if (here && post && same(here, post)) { here.move(post); continue; }
      if (here?.hidden) { this.all.splice(this.all.indexOf(here), 1); here = undefined; }
      if (here && goes) continue;
      if (here) here.leave();
      if (!post) continue;
      if (!here && goes && same(goes, post)) { goes.come(); goes.move(post); } else this.#add(post);
    }
  }
  /** The one who goes and the one who comes stop where they meet, feelers together. */
  #greet(goes: Worker, comes: Worker): void {
    if (goes.met === comes || comes.hidden || goes.d < comes.d || goes.d - comes.d > (goes.reach + comes.reach) * (REACH / BODY)) return;
    goes.met = comes;
    goes.greets = comes.greets = GREETS;
  }
  /** Who carries keeps its wall, and who meets it steps over to the other one. */
  #side(i: number, stands: Stand[], passers: Point[]): 1 | -1 {
    const w = this.all[i], { road } = w.post;
    if (w.greets > 0 || road.tunnel(w.d) < 0.5) return w.lane < 0 && w.greets > 0 ? -1 : 1;
    const greeting = this.all.find((o) => o.post.room.id === w.post.room.id && o.leaves !== w.leaves && w.met !== o && o.met !== w);
    const others = passers.slice();
    this.all.forEach((o, j) => { if (o !== w && o !== greeting && (o.comes === w.comes ? j < i : o.comes)) others.push([stands[j].x, stands[j].y]); });
    const crowd = (lane: 1 | -1) => {
      const { x, y } = road.at(w.d, lane, 1);
      return others.reduce((sum, [X, Y]) => sum + Math.max(0, 44 - Math.hypot(X - x, Y - y)), lane > 0 ? 0 : 5) - (w.lane * lane > 0 ? 4 : 0);
    };
    return crowd(1) <= crowd(-1) ? 1 : -1;
  }
}
