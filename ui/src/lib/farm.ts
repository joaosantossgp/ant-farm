import type { Inside, Leaf, Plot } from "../scene/types.ts";
import { placeLand } from "../scene/places.ts";
import { SOILS } from "../scene/soils.ts";
import type { Act, Board, Land, NoBoard, Parts, Settings, Work } from "./bridge";
import { nowOf, stateOf, titleOf, whoOf } from "./projects.ts";

/**
 * What the scene draws, from what Python reads. Nothing is invented here: a part, a kind of work or an AI that nobody
 * noted is null, and a task that nobody told is not there.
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

/** A nest, with the name of the chamber for what belongs to no part, or to nobody knows which. `reading`: something of it is still to come, and what
 * nobody knows yet is not shown. */
export type Nest = Inside & { nowhere: string; reading: boolean };
/** The last click on "Começar". `act` null: Python did not answer it yet. */
export type Click = { project: number; issue: number; act: Act | null };

/** The tasks whose driver is being opened. One that waits for its turn or for the limit, or was refused, is not one of them: its leaf stays
 * where it is, and its card says why. */
export function calledOf(acts: Act[], project: number, last: Click | null): number[] {
  const mine = last?.act && !acts.some(({ id }) => id === last.act!.id) ? [last.act] : [];
  const found = [...mine, ...acts].filter((act) => act.project === project && act.kind === "start" && act.state === "sent" && act.why.code === "starting").map(({ issue }) => issue);
  return last?.project === project && !last.act ? [...found, last.issue] : found;
}

/** The parts of a project and its tasks: `land` says who waits, failed and runs, and its board, once it is read, the whole queue, the parts
 * and what was let in just now. A task that two of them tell shows once, as what asks more of the person. One whose part is still being read is not
 * there yet: it would stand in a place that is not its own. */
export function nestOf(land: Land, answer: Board | NoBoard | null, called: number[]): Nest {
  const board = answer?.error === null ? answer : null, { list, lost, reading, tasks, done } = board?.parts ?? { list: null, lost: null, reading: !answer, tasks: {} as Parts["tasks"], done: [] };
  const found = new Map<number, Leaf>(), queue = board ? board.next.filter(({ why }) => why === null) : land.next ? [land.next] : [];
  const failed = Boolean(board && (board.parts.why || !board.github.at)); // else GitHub only did not name a task yet
  let unread = false;
  const add = (task: { issue: number; title: string | null; original?: string | null }, state: Leaf["state"], work: Work | null = null, { ai, choosing = false }: Pick<Leaf, "ai" | "choosing"> = { ai: null }) => {
    const said = tasks[task.issue], { part, cut = null } = said ?? {};
    if (part === undefined) {
      if (reading || (board && !said)) return; // the board names every task there is, so it is only some seconds behind
      unread = true;
    }
    if (task.issue && !found.has(task.issue)) found.set(task.issue, { id: task.issue, title: titleOf(task), original: task.original ?? null, part: part && list?.some(({ id }) => id === part) ? part : null, state, work, ai, choosing, cut: cut ?? 0 });
  };
  if (board?.replay) { // a past run in place of the live one, which `land` tells
    for (const task of board.running) add(task, "runs", null, task.view ?? undefined);
  } else for (const task of land.running) add(task, "runs", task.work, task);
  land.waits.forEach((task) => add(task, "waits"));
  for (const issue of called) add([...queue, ...land.failed].find((task) => task.issue === issue) ?? { issue, title: null }, "called");
  land.failed.forEach((task) => add(task, "failed"));
  queue.forEach((task) => add(task, "queued"));
  for (const issue of done) add(board?.delivered?.find((task) => task.issue === issue) ?? { issue, title: null }, "done");
  return { parts: list ?? [], lost: lost ?? { delivered: null, recent: null }, leaves: [...found.values()], reading, nowhere: list && !(unread && failed) ? "Sem lugar certo" : reading ? "Lendo as partes" : "As partes não foram lidas" };
}

/** Who needs the person comes first, wherever tasks of a part are together. */
const RANK: Record<Leaf["state"], number> = { waits: 0, failed: 1, runs: 2, called: 3, done: 4, queued: 5 };
export const byNeed = (a: Leaf, b: Leaf) => RANK[a.state] - RANK[b.state];
/** One part of a nest, or what belongs to none (`id` null): the tasks that are there, and its deliveries, null when they were not read. */
export function partOf({ parts, lost, nowhere, reading, leaves }: Nest, board: Board | null, id: string | null) {
  const part = parts.find((one) => one.id === id), { tasks = {}, behind = null } = board?.parts ?? {};
  return {
    /** GitHub has deliveries that were not fetched to this computer. null: nobody knows. */
    behind, reading,
    name: part?.name ?? nowhere, delivered: (part ?? lost).delivered, here: leaves.filter((leaf) => leaf.part === id && leaf.state !== "done").sort(byNeed),
    done: board?.delivered?.filter(({ issue }) => { const at = tasks[issue]?.part; return (at === undefined && !reading ? null : at) === id; }) ?? null,
  };
}

const WORKING: Record<Work, string> = { scout: "pesquisando", carrier: "construindo", gardener: "testando", soldier: "revisando" };
/** What happens to a task, in a word or two. */
export const saysOf = ({ state, work }: Leaf) => ({ queued: "na fila", called: "a vigia foi ver", runs: work ? WORKING[work] : "rodando", waits: "espera você", failed: "parou", done: "entrou" })[state];
/** The same, and who does it when it runs. */
export const tellsOf = (leaf: Leaf) => (leaf.state === "runs" ? `${saysOf(leaf)} · ${whoOf(leaf)}` : saysOf(leaf));
