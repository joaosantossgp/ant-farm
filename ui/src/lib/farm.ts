import type { Body, Chamber, Plot } from "../scene/types.ts";
import { placeLand } from "../scene/places.ts";
import { SOILS } from "../scene/soils.ts";
import type { Board, Land, Settings, Work } from "./bridge";
import { minutesOf, nowOf, stateOf, titleOf } from "./projects.ts";

/**
 * What the scene draws, from what Python reads. Nothing is invented here: a kind of work or an AI that nobody noted is
 * null, and a task that nobody told is not there.
 */

/** A project on the land. `id`: its repo, which also names it in the settings. Two that follow one repo differ by their place. */
export type Place = { id: string; land: Land; soil: string; starred: boolean };

/** How many projects, the first of the config, have a star until the person says otherwise. */
const FIRST_STARS = 3;
const KINDS = Object.keys(SOILS);

/** A soil for each project, unlike the ones around it. It looks at the land as it is before any choice, and only at the
 * projects before it in the config, so that a star or a new project never changes the soil of another. */
function soilsOf(ids: string[]): string[] {
  const places = placeLand(ids.map((id, place) => ({ id, star: place < FIRST_STARS ? place : null }))), soils: string[] = [];
  const far = (a: string, b: string) => { const [x, y] = places.get(a)!, [u, v] = places.get(b)!; return Math.hypot(x - u, y - v); };
  ids.forEach((id) => {
    const near = soils.map((soil, other) => ({ soil, far: far(id, ids[other]) })).sort((a, b) => a.far - b.far).slice(0, 4).map(({ soil }) => soil);
    const uses = (soil: string) => (near.includes(soil) ? 50 - 9 * near.indexOf(soil) : soils.filter((other) => other === soil).length);
    soils.push(KINDS.reduce((best, soil) => (uses(soil) < uses(best) ? soil : best)));
  });
  return soils;
}

export function placesOf(lands: Land[], { stars = {}, soils = {} }: Settings): Place[] {
  const ids = lands.map(({ repo }, place) => (lands.findIndex((land) => land.repo === repo) === place ? repo : `${repo}#${place}`)), given = soilsOf(ids);
  return lands.map((land, place) => ({ id: ids[place], land, soil: soils[ids[place]] ?? given[place], starred: stars[ids[place]] ?? place < FIRST_STARS }));
}

export function plotsOf(places: Place[]): Plot[] {
  const starred = places.filter((place) => place.starred);
  return places.map((place) => {
    const { land } = place, state = stateOf(land), needs = state === "waits" ? "question" as const : state === "failed" ? "failed" as const : null;
    // while the driver picks a task somebody is at work, and nobody knows at what
    const running = land.running.length ? land.running.map(({ work, ai }) => ({ work, ai })) : land.driver === "running" ? [{ work: null, ai: null }] : [];
    return { id: place.id, name: land.name, soil: place.soil, star: place.starred ? starred.indexOf(place) : null, running, needs, line: needs && nowOf(land), dim: false };
  });
}

/** A task inside a nest. `time`: how long it runs, in words. */
export type Inside = Chamber & { time: string | null };

/** The nest has room for this many chambers before it digs smaller ones: what got ready last fills what the others leave. */
const CHAMBERS = 9;

/** The tasks of a project: `land` says who waits, failed and runs; its board, once it is read, the whole queue and every
 * delivery. A task that both tell shows once, as what asks more of the person. */
export function insideOf(land: Land, board: Board | null): Inside[] {
  const found = new Map<number, Inside>();
  const add = (task: { issue: number; title: string | null }, state: Chamber["state"], more: { work?: Work | null; ai?: string | null; time?: string | null } = {}) => {
    if (task.issue && !found.has(task.issue)) found.set(task.issue, { id: task.issue, title: titleOf(task), state, work: (more.work ?? null) as Body, ai: more.ai ?? null, time: more.time ?? null });
  };
  if (board?.replay) { // a past run in place of the live one, which `land` tells
    if (board.running) add(board.running, "runs", { ai: board.running.view?.ai, time: minutesOf(board.running.view?.minutes ?? null) });
  } else for (const task of land.running) add(task, "runs", { ...task, time: minutesOf(task.minutes) });
  land.waits.forEach((task) => add(task, "waits"));
  land.failed.forEach((task) => add(task, "failed"));
  const live = found.size;
  const queue = board ? board.next.filter(({ why }) => why === null) : land.next ? [land.next] : [];
  const ready = board ? board.delivered ?? [] : land.last ? [land.last] : [];
  queue.forEach((task) => add(task, "queued"));
  ready.filter(({ issue }) => !found.has(issue)).slice(0, Math.max(0, CHAMBERS - live)).forEach((task) => add(task, "done"));
  return [...found.values()];
}
