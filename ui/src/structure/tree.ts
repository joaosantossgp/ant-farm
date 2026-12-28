/** The folders and files of a project, seen by its parts. Plain values: no page, no drawing. */
export type Task = { id: number; title: string; work: "scout" | "carrier" | "gardener" | "soldier"; ai: string; paths: string[] };
/** What Python reads from git. `files`: path, bytes, lines (null: a program wrote it), days since it changed, changes in 7 days, its first line. */
export type Raw = {
  name: string; invented: boolean; grew: number; read: string; tasks: Task[];
  parts: { name: string; about: string | null; paths: string[] }[];
  lines: Record<string, string | null>;
  files: [string, number, number | null, number, number, string | null][];
};
type Common = { path: string; name: string; about: string | null; up: Folder | null; lines: number; days: number; week: number; tasks: Task[] };
export type File = Common & { kind: "file"; made: boolean; grew: boolean };
/** `grew`: how many files in it are too big. `fresh`: how many changed this week. `crowded`: too many files lie side by side in it. `gathered`: not a folder on the disk, only what was left together. */
export type Folder = Common & { kind: "folder"; folders: Folder[]; files: File[]; count: number; grew: number; fresh: number; crowded: boolean; gathered: boolean };
export type Node = File | Folder;

/** What a program wrote counts as next to nothing: nobody reads it, and one of them would be larger than a whole part. */
const MADE = 12, CROWD = 60;
const folder = (path: string, name: string, about: string | null, up: Folder | null, gathered = false): Folder =>
  ({ kind: "folder", path, name, about, up, gathered, folders: [], files: [], lines: 0, days: Infinity, week: 0, count: 0, grew: 0, fresh: 0, crowded: false, tasks: [] });
const bySize = (a: Node, b: Node) => b.lines - a.lines || a.name.localeCompare(b.name);

/** Adds up what is in a folder, and puts the largest first. */
function count(f: Folder): Folder {
  f.folders.forEach(count);
  const all: Node[] = [...f.folders, ...f.files];
  Object.assign(f, { lines: 0, week: 0, days: Infinity, count: f.files.length, grew: 0, fresh: f.files.filter((one) => one.week).length, crowded: !f.gathered && f.files.length > CROWD });
  for (const one of all) {
    f.lines += one.lines; f.week += one.week; f.days = Math.min(f.days, one.days);
    f.grew += Number(one.grew);
    if (one.kind === "folder") { f.count += one.count; f.fresh += one.fresh; }
  }
  f.tasks = [...new Set(all.flatMap((one) => one.tasks))];
  f.folders.sort(bySize); f.files.sort(bySize);
  return f;
}
/** A folder with one folder in it and nothing else is a step that says nothing. */
function shorten(f: Folder): void {
  f.folders.forEach((one, i) => {
    while (one.folders.length === 1 && !one.files.length && !one.about) { const [only] = one.folders; only.name = `${one.name}/${only.name}`; only.up = f; one = f.folders[i] = only; }
    shorten(one);
  });
}

export function treeOf(raw: Raw): Folder {
  const root = folder("", raw.name, null, null), places = raw.parts.flatMap((part, i) => part.paths.map((path) => ({ path, i }))).sort((a, b) => b.path.length - a.path.length);
  const parts = raw.parts.map((part) => folder(`:${part.name}`, part.name, part.about, root)), lost = folder(":", "Sem lugar certo", "Ninguém sabe a que parte pertencem", root);
  const known = new Map<string, Folder>(), touched = new Map<string, Task[]>();
  for (const task of raw.tasks) for (const path of task.paths) touched.set(path, [...(touched.get(path) ?? []), task]);
  const at = (part: Folder, base: string, path: string): Folder => {
    const key = `${part.path}|${path}`, had = known.get(key);
    if (had) return had;
    const top = path === base || !path, up = top ? part : at(part, base, path.slice(0, path.lastIndexOf("/"))), made = folder(path, path.slice(path.lastIndexOf("/") + 1), raw.lines[path] ?? null, up);
    up.folders.push(made); known.set(key, made);
    return made;
  };
  for (const [path, , lines, days, week, about] of raw.files) {
    const place = places.find((p) => path === p.path || path.startsWith(`${p.path}/`)), part = place ? parts[place.i] : lost, cut = path.lastIndexOf("/"), within = path.slice(0, Math.max(0, cut));
    const home = !within || place?.path === path ? part : at(part, place?.path ?? within.split("/")[0], within);
    home.files.push({ kind: "file", path, name: path.slice(cut + 1), about, up: home, lines: lines ?? MADE, made: lines === null, days, week, tasks: touched.get(path) ?? [], grew: lines !== null && lines > raw.grew });
  }
  root.folders = [...parts, ...(lost.files.length || lost.folders.length ? [lost] : [])].filter((p) => p.folders.length || p.files.length);
  for (const part of root.folders) if (part.folders.length === 1 && !part.files.length) { // the part is that folder
    const [only] = part.folders;
    part.folders = only.folders; part.files = only.files;
    for (const one of [...part.folders, ...part.files]) one.up = part;
  }
  shorten(root);
  return count(root);
}

/** What was left over, together under one name, as a folder of its own. */
function gather(up: Folder, name: string, about: string, folders: Folder[], files: File[]): Folder {
  const made = Object.assign(folder(`${up.path}/+${name}`, name, about, up, true), { folders, files });
  return count(made);
}
/** The largest folders, `most` in all, and the rest as one of them. One where somebody works is never in the rest. */
export function foldersOf(f: Folder, most: number): Folder[] {
  if (f.folders.length <= most) return f.folders;
  const order = [...f.folders].sort((a, b) => +!!b.tasks.length - +!!a.tasks.length || bySize(a, b)), rest = order.slice(most - 1);
  return [...order.slice(0, most - 1), gather(f, `mais ${rest.length} pastas`, "As menores", rest, [])];
}
/** The files that are in no folder of `f`, as a folder. null: there are none. */
export const looseOf = (f: Folder): Folder | null => (f.files.length ? gather(f, f.files.length === 1 ? "1 arquivo solto" : `${f.files.length} arquivos soltos`, "Os que não estão em nenhuma pasta", [], f.files) : null);
/** Folders first and then files, `most` in all; what does not fit is one line more, that opens in the same way. */
export function rowsOf(f: Folder, most: number): Node[] {
  const all: Node[] = [...f.folders, ...f.files];
  if (all.length <= most) return all;
  const busy = all.filter((n) => n.tasks.length), order = [...busy, ...all.filter((n) => !n.tasks.length)], shown = order.slice(0, most - 1), rest = order.slice(most - 1), folders = rest.filter((n) => n.kind === "folder"), files = rest.filter((n) => n.kind === "file");
  return [...shown.sort((a, b) => a.kind === b.kind ? bySize(a, b) : a.kind === "folder" ? -1 : 1), gather(f, `mais ${rest.length}`, `${[folders.length ? many(folders.length, "pasta", "pastas") : "", files.length ? many(files.length, "arquivo", "arquivos") : ""].filter(Boolean).join(" e ")}, os menores`, folders, files)];
}

export const wayTo = (node: Node): Folder[] => { const way: Folder[] = []; for (let up = node.up; up; up = up.up) way.unshift(up); return way; };
export function* filesOf(f: Folder): Generator<File> { yield* f.files; for (const one of f.folders) yield* filesOf(one); }
export function* foldersIn(f: Folder): Generator<Folder> { for (const one of f.folders) { yield one; yield* foldersIn(one); } }

/** 0: still for months. 1: for weeks. 2: changed this week. 3: changed a lot this week. */
export function heatOf(n: Node): 0 | 1 | 2 | 3 {
  const [each, share] = n.kind === "folder" ? [n.week / (n.count || 1), n.fresh / (n.count || 1)] : [n.week, +!!n.week];
  return each >= 5 ? 3 : share >= 0.35 ? 2 : n.days <= 60 ? 1 : 0;
}
export const HEAT = ["parado há meses", "parado há semanas", "mudou nesta semana", "mudou muito nesta semana"];

// ---------------------------------------------------------------- words
const many = (n: number, one: string, more: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? one : more}`;
export const whenOf = (days: number) => (days < 1 ? "hoje" : days < 2 ? "ontem" : days < 14 ? `há ${Math.floor(days)} dias` : days < 60 ? `há ${Math.floor(days / 7)} semanas` : days < 700 ? `há ${Math.floor(days / 30)} meses` : `há ${Math.floor(days / 365)} anos`);
export const linesOf = (n: Node) => (n.kind === "file" && n.made ? "feito por um programa" : many(n.lines, "linha", "linhas"));
export const countOf = (f: Folder) => many(f.count, "arquivo", "arquivos");
export const NOBODY = "Ninguém escreveu para que serve";
export const aboutOf = (n: Node) => n.about ?? (n.kind === "file" && n.made ? "Nenhuma pessoa escreve este arquivo" : NOBODY);
/** The name without its ending, which says something only to who writes code. */
export const plain = (n: Node) => (n.kind === "folder" ? n.name : n.name.replace(/(?<=.)\.(test\.)?[a-z]+$/i, ""));
export const kindOf = ({ name }: File) => (/\.md$/i.test(name) ? "Texto" : /\.(css|woff2?)$/.test(name) ? "Aparência" : /\.(json|ya?ml|toml|txt)$/.test(name) || name.startsWith(".") ? "Ajustes" : /\.(html|png|svg)$/.test(name) ? "Página" : "Programa");
export const grewOf = (n: Node) => (n.kind === "file" ? (n.grew ? "ficou grande demais" : "") : [n.crowded ? "arquivos demais numa pasta só" : "", n.grew ? `${n.grew} ${n.grew === 1 ? "arquivo grande" : "arquivos grandes"} demais` : ""].filter(Boolean).join(", "));
/** Whether the mark is on this one, and not on something in it. */
export const isGrown = (n: Node) => (n.kind === "file" ? n.grew : n.crowded);
export const changedOf = (n: Node) => (n.kind === "file" ? (n.week ? HEAT[heatOf(n)] : `parado ${whenOf(n.days)}`) : n.fresh ? `${n.fresh === n.count ? "todos mudaram" : many(n.fresh, "mudou", "mudaram")} nesta semana` : `parada ${whenOf(n.days)}`);
