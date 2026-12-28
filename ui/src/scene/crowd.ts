/** The ants out on the land. Where each one is follows from the time alone, so nothing piles up while the page sleeps. */
import { drawAntAbove } from "./antAbove.ts";
import { drawAntSide, SIZES } from "./antSide.ts";
import { chance, clamp, lerp, seedOf, soft, TAU, type Pen, type Point } from "./math.ts";
import { stateOf, type State } from "./plates.ts";
import { coatOf, LEAF, readable } from "./soils.ts";
import type { Body, Plot } from "./types.ts";
import { CYCLE } from "./walk.ts";

/** Who works in a project, as the land shows it: `dim` sends all of them home. */
const workers = (plot: Plot) => (plot.dim ? [] : plot.running);
// shortcut: beyond this many tasks at once a hill grows no more and no more ants come; the name still says how many
const MOST = 8;
/** The size of a hill, by what goes on in it. */
export function sizeOf(plot: Plot): number {
  const state = stateOf(plot);
  return state === "need" ? 78 : state === "failed" ? 70 : state === "runs" ? 42 + 9 * Math.min(plot.running.length, MOST) : 28 + (seedOf(plot.id) % 5) * 2;
}

export type Home = { plot: Plot; x: number; y: number };
type Trail = { points: number[]; length: number; at(s: number): [x: number, y: number, angle: number] };
type Walking = { work: Body; ai: string | null; trail: Trail; start: number; seed: number; side: number };
export type Crowd = { trails: Trail[]; ants: Walking[] };

/** The ways out of a mouth: away from the others, from its own name below and from its card on the right; never into the ground of a neighbor. */
function trailsOf(home: Home, all: Home[]): Trail[] {
  const count = workers(home.plot).length, size = sizeOf(home.plot), most = 46 + size * 0.5, ways: { value: number; angle: number; length: number }[] = [];
  if (!count) return [];
  const away = (h: Home, x: number, y: number) => Math.hypot(h.x - x, (h.y - y) * 1.2) - sizeOf(h.plot) * 0.3;
  const near = all.filter((h) => h !== home && Math.hypot(h.x - home.x, h.y - home.y) < 420);
  for (let i = 0; i < 36; i++) {
    const angle = (i / 36) * TAU, sx = Math.cos(angle), sy = Math.sin(angle);
    let length = 12;
    for (; length < most; length += 4) { const x = home.x + sx * length, y = home.y + sy * length, d = away(home, x, y); if (near.some((h) => away(h, x, y) < d + 15)) break; }
    ways.push({ value: length - (sy > 0.35 ? 60 * sy : 0) - (sx > 0.8 && Math.abs(sy) < 0.6 ? 22 : 0), angle, length });
  }
  ways.sort((a, b) => b.value - a.value);
  const want = 1 + +(count > 2) + +(count > 4), used: typeof ways = [];
  for (const w of ways) if (used.length < want && w.length > 26 && used.every((u) => Math.cos(u.angle - w.angle) < 0.45)) used.push(w);
  const next = chance(seedOf(home.plot.id) + 3);
  return (used.length ? used : [ways[0]]).map(({ angle, length }) => winding(home, angle, length, (next() - 0.5) * 0.9, next() * 6));
}
function winding({ x, y }: Home, angle: number, length: number, bend: number, phase: number): Trail {
  const p: number[] = [], N = 40;
  for (let i = 0; i <= N; i++) {
    const u = i / N, r = length * u, off = Math.sin(u * Math.PI) * length * (Math.sin(u * 4.2 + phase) * 0.055 + bend * 0.16);
    p.push(x + Math.cos(angle) * r - Math.sin(angle) * off, y + Math.sin(angle) * r + Math.cos(angle) * off);
  }
  return trailThrough(p);
}
export function trailThrough(p: number[]): Trail {
  const sums = [0], N = p.length / 2 - 1;
  for (let i = 1; i <= N; i++) sums.push(sums[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]));
  return {
    points: p, length: sums[N],
    at(s) {
      let i = 1;
      while (i < N && sums[i] < s) i++;
      const k = clamp((s - sums[i - 1]) / (sums[i] - sums[i - 1]), 0, 1), j = i * 2;
      return [lerp(p[j - 2], p[j], k), lerp(p[j - 1], p[j + 1], k), Math.atan2(p[j + 1] - p[j - 1], p[j] - p[j - 2])];
    },
  };
}

export function crowdOf(home: Home, all: Home[], roads?: number[][]): Crowd {
  const trails = roads ? (workers(home.plot).length ? roads.map(trailThrough) : []) : trailsOf(home, all), who = workers(home.plot).slice(0, MOST), next = chance(seedOf(home.plot.id) * 7 + 1), count = trails.length ? (roads ? Math.min(10, who.length * 2) : who.length * 3) : 0;
  const ants = Array.from({ length: count }, (_, i): Walking => ({
    ...who[i % who.length], trail: trails[i % trails.length], start: (Math.floor(i / trails.length) + 0.2 + next() * 0.55) / Math.ceil(count / trails.length), seed: i, side: 2.3 + next() * 0.7,
  }));
  return { trails, ants };
}

const SPEED = 9.5, TURN = 9;
/** Out empty on one side of the trail, back with a leaf on the other. */
function whereIs({ trail, start, seed, side }: Walking, t: number) {
  const L = trail.length - 5, round = 2 * L + TURN, walked = (start * round + (t + Math.sin(t * 0.37 + seed * 2) * 0.5) * SPEED) % round;
  const out = walked < L, turning = !out && walked < L + TURN, d = out ? walked : turning ? L : round - walked, [x, y, g] = trail.at(d + 1);
  const k = turning ? (walked - L) / TURN : out ? 0 : 1, turn = k * k * (3 - 2 * k), off = lerp(side, -side, turn) * Math.min(1, d / 6), on = turning ? Math.sin(k * Math.PI) * 2.6 : 0;
  return { x: x - Math.sin(g) * off + Math.cos(g) * on, y: y + Math.cos(g) * off + Math.sin(g) * on, angle: g - turn * Math.PI, loaded: turn > 0.5, alpha: clamp((d - 1) / 4, 0, 1), walked, way: g, turn };
}

/** One hill as it stands in the window now. `mouth`: half of its width. `lit`: the ground around it is lit there. */
export type Seen = Home & { X: number; Y: number; mouth: number; shown: number; state: State; crowd: Crowd; lit(x: number, y: number): boolean };
type Sight = { toWindow(x: number, y: number): Point; z: number; width: number; height: number; light: boolean; t: number };

/** The same ants on the grass of a hill, from the side: they go out to one side and come back with a leaf. `s`: how far away the hill is. */
export function drawCrowdSide(c: Pen, seen: (Seen & { s: number })[], { toWindow, z, width, height, light, t }: Sight): void {
  c.lineCap = "round";
  for (const { plot, crowd, shown, s, state, X, Y } of seen) {
    const size = 0.105 * z * s, ground = tonesOf(light);
    for (const ant of crowd.ants) {
      const o = whereIs({ ...ant, side: 0 }, t), [x, y] = toWindow(o.x, o.y), out = Math.sign(Math.cos(o.way)) || 1;
      if (x < -30 || y < -30 || x > width + 30 || y > height + 30) continue;
      const coat = coatOf(ant.ai), color = light ? readable(coat.color, plot.soil, light) : coat.color, turned = 1 - 2 * o.turn, way = out * (Math.abs(turned) < 0.15 ? 0.15 : turned), slope = Math.atan(Math.tan(o.way));
      if (size * 100 < 9) {
        c.globalAlpha = o.alpha * shown; c.strokeStyle = color; c.lineWidth = 2 + z * s * 0.5; c.beginPath(); c.moveTo(x - 1.8, y - 2); c.lineTo(x + 1.8, y - 2); c.stroke();
        if (o.loaded) { c.fillStyle = light ? "#6f8f36" : "#a6c468"; c.beginPath(); c.arc(x + way * 2, y - 4.4, 1.5 + z * 0.25, 0, TAU); c.fill(); }
        c.globalAlpha = 1;
      } else drawAntSide(c, { caste: ant.work ?? "carrier", coat: { color }, x, y: y - 0.5, size, angle: slope, dir: way, phase: (o.walked * z) / (CYCLE * size), still: 0, t, seed: ant.seed, load: o.loaded ? 0.8 : 0, line: 0.8, alpha: o.alpha * shown, leaf: light ? "88,120,40" : undefined }, ground);
    }
    if (state === "need" && size * 100 >= 9) drawAntSide(c, { caste: "soldier", coat: coatOf(null), x: X + 12 * s * z, y: Y + 1.5 * s * z, size: size * 1.05, dir: -1, bow: -0.55, phase: 0.1, still: 1, t: t * 1.5, seed: 5, line: 1, alpha: shown }, ground);
  }
}
const tonesOf = (light: boolean) => (light ? "#fff6e6" : "#1a100a");

const UNIT = 0.104; // of the land for each unit of an ant: its body is about 9 long, the mouth of a busy hill about 20
export function drawCrowd(c: Pen, seen: Seen[], { toWindow, z, width, height, light, t }: Sight): void {
  const size = UNIT * z, far = 84 * size < 9, sharp = soft(84 * size, 9, 17), cut = light ? "rgba(255,248,234,.75)" : "rgba(16,8,3,.85)";
  c.lineCap = "round";
  for (const { plot, crowd, shown, mouth, X, Y, state, lit, ...home } of seen) {
    // on the lit ground around a mouth the lines are dark in both modes; anywhere else, what the soil asks for
    const threadAt = (x: number, y: number, color: string) => (state !== "quiet" && lit(x, y) ? "#1a0d06" : readable(color, plot.soil, light));
    for (const ant of crowd.ants) {
      const o = whereIs(ant, t), [x, y] = toWindow(o.x, o.y);
      if (x < -30 || y < -30 || x > width + 30 || y > height + 30) continue;
      const { color } = coatOf(ant.ai), thread = threadAt(o.x, o.y, color);
      if (far) {
        const dx = Math.cos(o.angle) * 1.5, dy = Math.sin(o.angle) * 1.5;
        c.globalAlpha = o.alpha * shown; c.strokeStyle = thread; c.lineWidth = 2.1 + z * 0.5;
        c.beginPath(); c.moveTo(x - dx, y - dy); c.lineTo(x + dx, y + dy); c.stroke();
        if (o.loaded) { c.fillStyle = readable("#a6c468", plot.soil, light); c.beginPath(); c.arc(x + dx * 1.8, y + dy * 1.8, 1.5 + z * 0.3, 0, TAU); c.fill(); }
        c.globalAlpha = 1;
        continue;
      }
      const caste = ant.work ?? "carrier", soldier = caste === "soldier";
      drawAntAbove(c, {
        x, y, angle: o.angle, size: size * Math.max(0.78, SIZES[caste] * (soldier ? 0.9 : 1)), color, thread, cut, sharp, t, seed: ant.seed, still: 0, walked: o.walked * z,
        leaf: o.loaded && !soldier ? (light ? "#6f8f36" : LEAF) : null, head: soldier ? 1.28 : caste === "gardener" ? 0.9 : 1, alpha: o.alpha * shown,
      });
    }
    if (state === "need" && !far) { // the one that calls stands at the mouth; the records do not say which AI asks
      const s = size * 1.3, a = -1.95, m = mouth + 3 + 16 * s, { color } = coatOf(null);
      drawAntAbove(c, { x: X + Math.cos(a) * m, y: Y + Math.sin(a) * m * 0.86, angle: a + Math.sin(t * 0.5) * 0.05, size: s, color, thread: threadAt(home.x, home.y, color), cut, sharp, t, seed: 5, still: 1, walked: 0, leaf: null, head: 1.28, alpha: shown });
    }
  }
}
