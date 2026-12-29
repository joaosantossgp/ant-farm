import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { Icon } from "@/components/Icon";
import { Key, OutlineButton } from "@/components/OutlineButton";
import { useFocusBack, useFocusKept } from "@/components/useFocusBack";
import { oneClick } from "@/lib/acts";
import { callBridge, type Board, type Land, type SensitiveRule, type TreeFile, type TreeFileText, type TreeFolder, type TreeLevel, type TreeUnread, type Work } from "@/lib/bridge";
import { aiOf, best, titleOf, WORKS } from "@/lib/projects";
import { useIdeas } from "@/lib/usePoll";

export type TaskInfo = { issue: number; title: string; original: string | null; work: Work | null; ai: string | null };

export type FolderRow = {
  kind: "folder";
  key: string;
  parentKey: string;
  depth: number;
  index: number;
  siblingCount: number;
  folder: TreeFolder;
  open: boolean;
  loading: boolean;
  failed: string | null;
  largest: number;
};

export type FileRow = {
  kind: "file";
  key: string;
  parentKey: string;
  depth: number;
  index: number;
  siblingCount: number;
  file: TreeFile;
  part: string | null;
  largest: number;
};

export type NoteRow = {
  kind: "note";
  key: string;
  parentKey: string;
  depth: number;
  tone: "soft" | "bad";
  text: string;
  detail?: string | null;
};

export type FlatRow = FolderRow | FileRow | NoteRow;

export type SearchHit = {
  kind: "folder" | "file";
  key: string;
  name: string;
  path: string;
  part: string | null;
  about: string | null;
  running: number[];
  changed_week: number | boolean | null;
  way: string[];
  ancestors: { key: string; part: string | null; path: string }[];
  folder?: TreeFolder;
  file?: TreeFile;
};

export const ROOT_KEY = "::";
export const ROW_REM = 4.1;
const OVERSCAN = 6;
const MOST_LINES = 1500;
const CRAWL_BATCH = 6;
const POLL_READING_MS = 600;
const POLL_IDLE_MS = 5000;

const DOES: Record<Work, string> = { scout: "pesquisa", carrier: "constrói", gardener: "testa", soldier: "revisa" };

/** Unique key for a folder level: a config part spanning multiple folders has `path === ""`, so `part` must be part of the key. */
export const levelKey = (part: string | null, path: string) => `${part ?? ""}::${path}`;
export const fileKey = (part: string | null, path: string) => `file::${part ?? ""}::${path}`;

export function countFiles(count: number): string {
  return count === 1 ? "1 arquivo" : `${count.toLocaleString("pt-BR")} arquivos`;
}

export function sizeOf(bytes: number | null): string {
  if (bytes === null) return "tamanho não lido";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toLocaleString("pt-BR", { maximumFractionDigits: kb < 10 ? 1 : 0 })} KB`;
  const mb = kb / 1024;
  return `${mb.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
}

export function folderWeekOf(changed: number | null): string {
  if (changed === null) return "semana não lida";
  if (changed === 0) return "sem mudanças";
  return changed === 1 ? "1 na semana" : `${changed.toLocaleString("pt-BR")} na semana`;
}

export function fileWeekOf(changed: boolean | null): string {
  if (changed === null) return "não lido";
  return changed ? "nesta semana" : "sem mudança";
}

export function sensitiveReasons(rules: SensitiveRule[]): string[] {
  return rules.map((entry) =>
    entry.rule === "frequent"
      ? `Mudou em ${entry.count} das últimas ${entry.of} entregas.`
      : `${entry.count} tarefas abertas mexem neste arquivo.`,
  );
}

/** One unreadable task or lock from `TreeLevel.unread`, in the words of the rest of the screen. */
export function unreadItemOf(item: TreeUnread, tasks: Map<number, TaskInfo>): string {
  if (item.kind === "lock") return "Não dá para saber se mais uma tarefa está rodando";
  const name = tasks.get(item.issue)?.title ?? `Tarefa ${item.issue}`;
  return item.kind === "running" ? `${name}: não se sabe o que ela muda` : `${name}: não foi lida`;
}

/** One short line for the list when `unread` is not empty. */
export function unreadNoticeOf(unread: readonly TreeUnread[], tasks: Map<number, TaskInfo>): string {
  if (unread.length === 1) {
    const [only] = unread;
    if (only.kind === "lock") return "Não dá para saber se alguma tarefa mexe aqui: nem tudo foi lido";
    const name = tasks.get(only.issue)?.title;
    const subject = name && name !== `Tarefa ${only.issue}` ? `“${name}”` : `a tarefa ${only.issue}`;
    return `Não dá para saber se ${subject} mexe aqui`;
  }
  return `Não dá para saber se alguma tarefa mexe aqui: nem tudo foi lido (${unread.length})`;
}

export function purposeIdeaText(folder: Pick<TreeFolder, "name" | "path">): string {
  return `Escrever para que serve "${folder.name}" em ${folder.path}/AGENTS.md`;
}

type Described = Pick<TreeFolder, "part" | "path" | "about" | "about_file">;
/** What a folder is for. A part that is not one folder has no `path`, and no file that could say it. */
export function aboutOf({ part, path, about, about_file }: Described): string {
  if (about) return about;
  if (about_file) return `Não deu para ler ${about_file}`;
  return part !== null && !path ? "não é uma pasta só, por isso não tem descrição própria" : "ninguém escreveu para que serve";
}
const canAsk = ({ path, about, about_file }: Described) => path !== "" && about === null && !about_file;

const SHORT = /only the newest part of the history/; // `SHORT` of ant_farm/parts.py: a note, and not a reading that failed
export function treeWhyOf(why: string | null): string {
  if (!why) return "";
  if (SHORT.test(why)) return "Este computador tem só a parte mais nova do histórico: mudanças da semana não foram lidas";
  if (why === "invalid") return "Este caminho não pode ser lido aqui";
  if (why === "not_found") return "Esta pasta não está na versão principal que este computador baixou";
  if (/unknown revision|origin\//i.test(why)) return "Este computador ainda não baixou a versão principal do projeto";
  return why;
}

export function fileWhyOf(why: NonNullable<TreeFileText["why"]>, limit: number): string {
  return {
    invalid: "Este caminho não pode ser lido aqui.",
    not_found: "Este arquivo não está na versão principal que este computador baixou.",
    not_file: "Isto não é um arquivo comum para ler aqui.",
    too_large: `Grande demais para ler aqui: passa de ${sizeOf(limit)}.`,
    binary: "Este arquivo não é texto para ler aqui.",
    no_branch: "Este computador ainda não baixou a versão principal do projeto.",
    failed: "Não deu para ler o arquivo.",
  }[why];
}

export function taskMapOf(land: Land, board: Board | null): Map<number, TaskInfo> {
  const map = new Map<number, TaskInfo>();
  const put = (issue: number, title: string | null, original: string | null = null, work: Work | null = null, ai: string | null = null) => {
    if (!issue) return;
    const prev = map.get(issue);
    map.set(issue, {
      issue,
      title: title ?? prev?.title ?? titleOf({ issue, title }),
      original: original ?? prev?.original ?? null,
      work: work ?? prev?.work ?? null,
      ai: ai ?? prev?.ai ?? null,
    });
  };
  for (const r of land.running) put(r.issue, titleOf(r), r.original, r.work, r.ai);
  for (const r of board?.running ?? []) put(r.issue, titleOf(r), r.original, null, r.view?.ai ?? null);
  for (const w of land.waits) put(w.issue, titleOf(w), w.original);
  for (const f of land.failed) put(f.issue, titleOf(f), f.original);
  for (const n of board?.next ?? []) put(n.issue, titleOf(n), n.original);
  if (land.next) put(land.next.issue, titleOf(land.next), land.next.original);
  for (const d of board?.delivered ?? []) put(d.issue, titleOf(d), d.original);
  return map;
}

const weightOfFolder = (f: TreeFolder) => (f.size !== null && f.size > 0 ? f.size : Math.max(1, f.files));
const weightOfFile = (f: TreeFile) => (f.size !== null && f.size > 0 ? f.size : 1);

/** Flatten loaded levels + expanded set into visible tree rows, ready for constant-height virtualization. */
export function flattenTree(
  levels: ReadonlyMap<string, TreeLevel>,
  expanded: ReadonlySet<string>,
  loading: ReadonlySet<string>,
  errors: ReadonlyMap<string, string>,
): FlatRow[] {
  const root = levels.get(ROOT_KEY);
  if (!root || root.folders === null || root.files === null) return [];
  const out: FlatRow[] = [];
  const visit = (level: TreeLevel, parentKey: string, depth: number) => {
    const folders = level.folders ?? [], files = level.files ?? [];
    const total = folders.length + files.length;
    const largest = Math.max(1, ...folders.map(weightOfFolder), ...files.map(weightOfFile));
    folders.forEach((folder, idx) => {
      const key = levelKey(folder.part, folder.path);
      const open = expanded.has(key);
      const child = levels.get(key);
      const isLoading = open && (loading.has(key) || (child?.reading === true && child.folders === null));
      const read = child && child.folders !== null && child.files !== null;
      const failed = open ? (errors.get(key) ?? (child && !read && !child.reading ? child.why : null)) : null;
      out.push({ kind: "folder", key, parentKey, depth, index: idx + 1, siblingCount: total, folder, open, loading: isLoading, failed, largest });
      if (open) {
        if (failed) {
          out.push({ kind: "note", key: `${key}::err`, parentKey: key, depth: depth + 1, tone: "bad", text: read ? "A última leitura falhou, o que está aqui é de antes" : "Não deu para abrir esta pasta", detail: treeWhyOf(failed) });
          if (read) visit(child, key, depth + 1);
        } else if (!read) {
          out.push({ kind: "note", key: `${key}::load`, parentKey: key, depth: depth + 1, tone: "soft", text: "Lendo…" });
        } else if (!child.folders?.length && !child.files?.length) {
          out.push({ kind: "note", key: `${key}::empty`, parentKey: key, depth: depth + 1, tone: "soft", text: "Pasta vazia" });
        } else {
          visit(child, key, depth + 1);
        }
      }
    });
    files.forEach((file, idx) => {
      out.push({
        kind: "file",
        key: fileKey(level.part, file.path),
        parentKey,
        depth,
        index: folders.length + idx + 1,
        siblingCount: total,
        file,
        part: level.part,
        largest,
      });
    });
  };
  visit(root, ROOT_KEY, 0);
  return out;
}

/** Constant-height virtual window slice so 5,000+ rows scroll without stutter. */
export function windowOf(total: number, scrollTop: number, viewHeight: number, rowPx: number, overscan = OVERSCAN) {
  const safeRow = Math.max(1, rowPx);
  const start = Math.max(0, Math.floor(scrollTop / safeRow) - overscan);
  const visible = Math.ceil(Math.max(safeRow, viewHeight) / safeRow);
  const end = Math.min(total, start + visible + overscan * 2);
  return { start, end, topPad: start * safeRow, totalHeight: total * safeRow };
}

export type TreeMove =
  | { action: "focus"; key: string; index: number }
  | { action: "expand"; key: string }
  | { action: "collapse"; key: string }
  | { action: "toggle"; key: string }
  | { action: "openFile"; file: TreeFile; part: string | null }
  | null;

/** WAI-ARIA TreeView keyboard movement over flattened rows (skipping non-interactive status notes). */
export function moveTree(rows: readonly FlatRow[], focusedKey: string | null, key: string): TreeMove {
  const interactive = rows.map((row, index) => ({ row, index })).filter(({ row }) => row.kind !== "note");
  if (!interactive.length) return null;
  const pos = Math.max(0, interactive.findIndex(({ row }) => row.key === focusedKey));
  const current = interactive[pos];
  if (key === "ArrowDown") {
    const next = interactive[Math.min(interactive.length - 1, pos + 1)];
    return { action: "focus", key: next.row.key, index: next.index };
  }
  if (key === "ArrowUp") {
    const prev = interactive[Math.max(0, pos - 1)];
    return { action: "focus", key: prev.row.key, index: prev.index };
  }
  if (key === "Home") return { action: "focus", key: interactive[0].row.key, index: interactive[0].index };
  if (key === "End") {
    const last = interactive[interactive.length - 1];
    return { action: "focus", key: last.row.key, index: last.index };
  }
  if (key === "ArrowRight" && current.row.kind === "folder") {
    if (!current.row.open) return { action: "expand", key: current.row.key };
    const child = interactive[pos + 1];
    if (child && child.row.depth > current.row.depth) return { action: "focus", key: child.row.key, index: child.index };
    return null;
  }
  if (key === "ArrowLeft") {
    if (current.row.kind === "folder" && current.row.open) return { action: "collapse", key: current.row.key };
    const parent = interactive.find(({ row }) => row.key === current.row.parentKey);
    return parent ? { action: "focus", key: parent.row.key, index: parent.index } : null;
  }
  if (key === "Enter" || key === " ") {
    if (current.row.kind === "folder") return { action: "toggle", key: current.row.key };
    if (current.row.kind === "file") return { action: "openFile", file: current.row.file, part: current.row.part };
  }
  return null;
}

/** Collect every loaded folder and file with its ancestor chain, for searching at any depth. */
export function collectHits(levels: ReadonlyMap<string, TreeLevel>): SearchHit[] {
  const root = levels.get(ROOT_KEY);
  if (!root || root.folders === null || root.files === null) return [];
  const out: SearchHit[] = [], seen = new Set<string>();
  const walk = (level: TreeLevel, way: string[], ancestors: SearchHit["ancestors"]) => {
    for (const folder of level.folders ?? []) {
      const key = levelKey(folder.part, folder.path);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        kind: "folder", key, name: folder.name, path: folder.path, part: folder.part, about: folder.about,
        running: folder.running, changed_week: folder.changed_week, way, ancestors, folder,
      });
      const child = levels.get(key);
      if (child && child.folders !== null && child.files !== null) {
        walk(child, [...way, folder.name], [...ancestors, { key, part: folder.part, path: folder.path }]);
      }
    }
    for (const file of level.files ?? []) {
      const key = fileKey(level.part, file.path);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        kind: "file", key, name: file.name, path: file.path, part: level.part, about: null,
        running: file.running, changed_week: file.changed_week, way, ancestors, file,
      });
    }
  };
  walk(root, [], []);
  return out;
}

/** Rank matches: exact name, prefix of name, inside name, then words in path or description. */
export function searchHits(hits: SearchHit[], query: string, limit = 60): SearchHit[] {
  const words = query.trim();
  if (words.length < 2) return [];
  const lower = words.toLowerCase();
  const far = (h: SearchHit) => {
    const name = h.name.toLowerCase(), at = name.indexOf(lower);
    return at < 0 ? 3 : at ? 2 : +(name.length > lower.length);
  };
  return best(
    hits,
    (h) => `${h.name.replace(/[-_/.]|(?<=[a-z])(?=[A-Z])/g, " ")} ${h.name} ${h.path} ${h.about ?? ""}`,
    words,
    limit,
  ).sort((a, b) => far(a) - far(b));
}

/** Ancestor steps from root down to the currently active folder (or parent of the active file). */
export function wayFor(levels: ReadonlyMap<string, TreeLevel>, rows: readonly FlatRow[], activeKey: string | null): { key: string; name: string; part: string | null; path: string; about: string | null; about_file: string | null; files: number | null; running: number[]; planned: number[]; changed_week: number | null }[] {
  const root = levels.get(ROOT_KEY);
  if (!root) return [];
  const rootFiles = root.folders && root.files ? root.folders.reduce((s, f) => s + f.files, 0) + root.files.length : null;
  const rootChanged = root.folders && root.files && root.folders.every((f) => f.changed_week !== null) && root.files.every((f) => f.changed_week !== null)
    ? root.folders.reduce((s, f) => s + (f.changed_week ?? 0), 0) + root.files.filter((f) => f.changed_week).length
    : null;
  const base = [{
    key: ROOT_KEY, name: root.name, part: null as string | null, path: "", about: root.about, about_file: root.about_file,
    files: rootFiles, running: root.running ?? [], planned: root.planned ?? [], changed_week: rootChanged,
  }];
  if (!activeKey || activeKey === ROOT_KEY) return base;
  const byKey = new Map(rows.map((r) => [r.key, r]));
  let cur = byKey.get(activeKey);
  if (cur?.kind === "file" || cur?.kind === "note") cur = byKey.get(cur.parentKey);
  const chain: typeof base = [];
  while (cur && cur.kind === "folder") {
    const f = cur.folder;
    chain.unshift({
      key: cur.key, name: f.name, part: f.part, path: f.path, about: f.about, about_file: f.about_file,
      files: f.files, running: f.running, planned: f.planned, changed_week: f.changed_week,
    });
    cur = byKey.get(cur.parentKey);
  }
  return [...base, ...chain];
}

export type Block = { look: "title" | "words" | "code"; text: string };
/** The words of a person apart from the words for the machine: comments and documents read as a page, the rest is quiet. */
export function blocks(text: string, name: string): Block[] {
  const out: Block[] = [];
  const put = (look: Block["look"], line: string, glue = "\n") => {
    const last = out.at(-1);
    if (last?.look === look && look !== "title") last.text += (last.text && line ? glue : "") + line;
    else out.push({ look, text: line });
  };
  let code = false;
  if (/\.md$/i.test(name)) {
    for (const line of text.split("\n")) {
      if (line.trimStart().startsWith("```")) { code = !code; continue; }
      const words = line.replace(/\*\*|\x60/g, "").trim();
      if (code || line.startsWith("|")) put("code", line);
      else if (/^#+ /.test(words)) put("title", words.replace(/^#+ /, ""));
      else if (!words) out.push({ look: "words", text: "" });
      else if (/^([-*]|\d+\.) /.test(words)) out.push({ look: "words", text: words.replace(/^[-*] /, "· ") });
      else put("words", words, " ");
    }
    return out.filter((one) => one.text);
  }
  const hash = /\.(py|ya?ml|toml|txt|sh)$|^[^.]+$|^\./.test(name);
  const triple = '"""', blockOpen = "/" + "*", blockClose = "*" + "/";
  const tripleAt = (s: string) => {
    const i = s.indexOf(triple);
    return i >= 0 && i <= 2 && /^[rfbu]*$/i.test(s.slice(0, i)) ? i + 3 : 0;
  };
  const strip = (line: string) => {
    let s = line.trim();
    const tri = hash ? tripleAt(s) : 0;
    if (s.startsWith(blockOpen)) s = s.replace(/^\/\*+\s*/, "");
    else if (s.startsWith(blockClose)) s = s.slice(2).trimStart();
    else if (s.startsWith("*")) s = s.slice(1).trimStart();
    else if (s.startsWith("//")) s = s.slice(2).trimStart();
    else if (s.startsWith("<!--")) s = s.slice(4).trimStart();
    else if (tri) s = s.slice(tri).trimStart();
    else if (hash && s.startsWith("#")) s = s.replace(/^#+!?\s*/, "");
    for (const tail of [blockClose, "-->", triple]) if (s.endsWith(tail)) s = s.slice(0, -tail.length).trimEnd();
    return s;
  };
  let close: string | null = null, inString = false;
  for (const line of text.split("\n")) {
    const trimmed = line.trimStart();
    if (inString) {
      put("code", line);
      if ((line.split(triple).length - 1) % 2 === 1) inString = false;
      continue;
    }
    if (close) {
      put("words", strip(line), " ");
      if (line.includes(close)) close = null;
      continue;
    }
    const tri = hash ? tripleAt(trimmed) : 0;
    if (trimmed.startsWith(blockOpen)) {
      put("words", strip(line), " ");
      if (!trimmed.slice(2).includes(blockClose)) close = blockClose;
    } else if (trimmed.startsWith("<!--")) {
      put("words", strip(line), " ");
      if (!trimmed.slice(4).includes("-->")) close = "-->";
    } else if (tri) {
      put("words", strip(line), " ");
      if ((trimmed.slice(tri).split(triple).length - 1) % 2 === 0) close = triple;
    } else if (hash ? trimmed.startsWith("#") : trimmed.startsWith("//")) {
      put("words", strip(line), " ");
    } else {
      put("code", line);
      if (hash && (line.split(triple).length - 1) % 2 === 1) inString = true;
    }
  }
  return out.filter((one) => one.text.trim());
}

/** Who is working here, and what on. */
function TaskLine({ issue, tasks, className = "" }: { issue: number; tasks: Map<number, TaskInfo>; className?: string }) {
  const info = tasks.get(issue), work = info?.work, icon = work ? WORKS[work].icon : "ant";
  const who = [info?.ai ? aiOf(info.ai) : null, work ? DOES[work] : "rodando"].filter(Boolean).join(" ");
  return (
    <span className={`flex min-w-0 items-center gap-[0.45rem] ${className}`}>
      <Icon name={icon} className="text-hot" />
      <span className="truncate"><span className="text-hot">{who}:</span> {info?.title ?? `Tarefa ${issue}`}</span>
    </span>
  );
}

/** A folder is a hollow, a file is a grain in the tone of whether it changed this week. */
function Mark({ kind, running, changed }: { kind: "folder" | "file"; running: boolean; changed: boolean | null }) {
  if (kind === "folder") return <Icon name="nest" className={running ? "text-hot" : "text-soft"} />;
  const dot = running ? "bg-hot" : changed === true ? "bg-line" : changed === false ? "bg-edge" : "border border-edge bg-transparent";
  return <span className="grid w-[1.3em] shrink-0 place-items-center"><i className={`block size-[0.72em] rounded-full ${dot}`} /></span>;
}

/** One text file, only to read, beside the list. */
export function Reader({ file, result, tasks, onClose }: { file: TreeFile; result: TreeFileText | null; tasks: Map<number, TaskInfo>; onClose: () => void }) {
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => { body.current?.scrollTo(0, 0); }, [file.path]);
  const text = result?.text ?? null;
  const allLines = text ? text.split("\n").length : 0;
  const shown = useMemo(() => (text ? blocks(text.split("\n").slice(0, MOST_LINES).join("\n"), file.name) : []), [text, file.name]);
  const facts = [sizeOf(result?.size ?? file.size), file.changed_week === null ? "mudança não lida" : file.changed_week ? "mudou nesta semana" : "sem mudança nesta semana"];
  const reasons = sensitiveReasons(file.sensitive);
  return (
    <section aria-label={`Ler ${file.name}`} className="part flex h-full min-h-0 flex-col border-l border-frame bg-cave">
      <header className="shrink-0 border-b border-rule px-[1.4rem] pb-[0.9rem] pt-[1rem]">
        <div className="flex items-start gap-[0.8rem]">
          <h2 className="min-w-0 flex-1 truncate text-title font-semibold" title={file.path}>{file.name}</h2>
          <OutlineButton icon="x" onClick={onClose} hotkey="Esc">Fechar</OutlineButton>
        </div>
        <p className="mt-[0.15rem] truncate text-note text-soft" title={file.path}>{file.path}</p>
        <p className="mt-[0.35rem] text-note text-soft">{facts.join(" · ")}</p>
        {reasons.length ? (
          <div className="mt-[0.45rem] flex items-start gap-[0.5rem] rounded-control border border-edge bg-sky px-[0.7rem] py-[0.45rem] text-note">
            <Icon name="shield" className="mt-[0.1em] text-soft" />
            <div>
              <p className="font-semibold">Arquivo sensível</p>
              <p className="text-soft">{reasons.join(" ")} Tarefas que mexem aqui não devem rodar juntas.</p>
            </div>
          </div>
        ) : null}
        {file.running.map((issue) => <TaskLine key={`r${issue}`} issue={issue} tasks={tasks} className="mt-[0.4rem] text-note" />)}
        {file.planned.length ? (
          <p className="mt-[0.35rem] flex items-center gap-[0.45rem] text-note text-soft">
            <Icon name="leaf" />
            <span className="truncate">Na fila: {file.planned.map((issue) => tasks.get(issue)?.title ?? `Tarefa ${issue}`).join(", ")}</span>
          </p>
        ) : null}
      </header>
      <div ref={body} tabIndex={0} role="document" className="scroll-thin min-h-0 flex-1 overflow-y-auto px-[1.4rem] py-[1.1rem] outline-offset-[-3px]">
        {result === null ? (
          <p role="status" className="text-soft">Abrindo…</p>
        ) : result.why ? (
          <div role={result.why === "failed" ? "alert" : "status"}>
            <p className={result.why === "failed" ? "flex items-center gap-[0.5rem] text-bad" : "text-soft"}>
              {result.why === "failed" ? <Icon name="alert" /> : null}
              {fileWhyOf(result.why, result.limit)}
            </p>
            {result.said ? <p className="mt-[0.4rem] select-text wrap-anywhere text-note text-soft">{result.said}</p> : null}
          </div>
        ) : text === "" ? (
          <p className="text-soft">O arquivo está vazio.</p>
        ) : text ? (
          <div className="max-w-[46rem] select-text text-read leading-[1.65]">
            {shown.map((block, i) => block.look === "title"
              ? <h3 key={i} className="mb-[0.3rem] mt-[1.1rem] text-name font-semibold first:mt-0">{block.text}</h3>
              : <p key={i} className={`mb-[0.6rem] whitespace-pre-wrap break-words ${block.look === "code" ? "text-note leading-[1.6] text-faint" : ""}`}>{block.text}</p>)}
            {allLines > MOST_LINES ? <p className="mt-[1rem] text-soft">O arquivo segue por mais {(allLines - MOST_LINES).toLocaleString("pt-BR")} linhas.</p> : null}
          </div>
        ) : (
          <p className="text-soft">Não há texto para ler aqui.</p>
        )}
      </div>
    </section>
  );
}

/** One field that finds any folder or file at any depth. */
function Find({ hits, indexing, failed, inputRef, onStartCrawl, onGo }: { hits: SearchHit[]; indexing: boolean; failed: boolean; inputRef: React.RefObject<HTMLInputElement | null>; onStartCrawl: () => void; onGo: (hit: SearchHit) => void }) {
  const [typed, setTyped] = useState(""), [at, setAt] = useState(0), [open, setOpen] = useState(false), id = useId();
  const found = useMemo(() => searchHits(hits, typed), [hits, typed]), shown = found.slice(0, 7);
  const put = (words: string) => { setTyped(words); setAt(0); setOpen(true); if (words.trim().length >= 2) onStartCrawl(); };
  const go = (hit: SearchHit | undefined) => { if (!hit) return; setTyped(""); setOpen(false); inputRef.current?.blur(); onGo(hit); };
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step && shown.length) { e.preventDefault(); setAt((at + step + shown.length) % shown.length); }
    if (e.key === "Enter" && shown.length) { e.preventDefault(); go(shown[Math.min(at, shown.length - 1)]); }
    if (e.key === "Escape" && (typed || open)) { e.preventDefault(); e.stopPropagation(); setTyped(""); setOpen(false); inputRef.current?.blur(); }
  };
  return (
    <div className="part relative w-[min(22rem,42vw)] shrink-0" onKeyDown={onKey}>
      <label className="flex h-control items-center gap-[0.55rem] rounded-control border border-edge bg-cave px-control-side focus-within:border-hot">
        <Icon name="search" className="text-soft" />
        <input
          ref={inputRef} value={typed} onChange={(e) => put(e.target.value)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onFocus={() => { setOpen(true); onStartCrawl(); }}
          placeholder="Procurar um nome" aria-label="Procurar um nome" autoComplete="off" spellCheck={false}
          role="combobox" aria-expanded={open && typed.trim().length > 1} aria-controls={`${id}-all`}
          className="min-w-0 flex-1 bg-transparent outline-none!"
        />
        <Key>/</Key>
      </label>
      {open && typed.trim().length > 1 ? (
        <div id={`${id}-all`} role="listbox" aria-label="Achados" className="absolute right-0 top-[calc(100%+6px)] z-30 w-[min(32rem,90vw)] rounded-panel border border-edge bg-cave p-[0.4rem] shadow-panel">
          {shown.map((hit, i) => (
            <div
              key={hit.key} role="option" aria-selected={i === Math.min(at, shown.length - 1)}
              onPointerDown={(e) => { e.preventDefault(); go(hit); }}
              onPointerMove={() => setAt(i)}
              className={`flex cursor-pointer items-center gap-[0.7rem] rounded-control px-[0.7rem] py-[0.35rem] ${i === Math.min(at, shown.length - 1) ? "bg-chosen" : ""}`}
            >
              <Mark kind={hit.kind} running={hit.running.length > 0} changed={typeof hit.changed_week === "boolean" ? hit.changed_week : null} />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{hit.name}</span>
                {hit.way.length ? <span className="block truncate text-note text-soft">{hit.way.join(" › ")}</span> : null}
              </span>
            </div>
          ))}
          {found.length > shown.length ? <p className="px-[0.7rem] py-[0.3rem] text-note text-soft">e mais {found.length === 60 ? "de 50" : found.length - shown.length}: escreva mais uma letra</p> : null}
          {failed ? <p role="status" className="px-[0.7rem] py-[0.5rem] text-bad">Não deu para ler a estrutura do projeto</p> : null}
          {!found.length && !indexing && !failed ? <p className="px-[0.7rem] py-[0.5rem] text-soft">Nada com esse nome</p> : null}
          {indexing && !failed ? <p role="status" className="px-[0.7rem] py-[0.35rem] text-note text-soft">Procurando em todas as pastas…</p> : null}
        </div>
      ) : null}
    </div>
  );
}

export type StructureViewProps = {
  land: Land;
  levels: ReadonlyMap<string, TreeLevel>;
  expanded: ReadonlySet<string>;
  loading: ReadonlySet<string>;
  errors: ReadonlyMap<string, string>;
  rootFailed: string | null;
  focusedKey: string | null;
  openedFile: TreeFile | null;
  fileResult: TreeFileText | null;
  sensitiveFile: TreeFile | null;
  /** By the words of the request, as `purposeIdeaText` writes them. */
  requested: Readonly<Record<string, "busy" | "done" | string>>;
  indexing: boolean;
  tasks: Map<number, TaskInfo>;
  nestParts: ReadonlySet<string>;
  onToggle: (key: string) => void;
  onExpand: (key: string) => void;
  onCollapse: (key: string) => void;
  onFocus: (key: string) => void;
  onOpenFile: (file: TreeFile, part: string | null) => void;
  onCloseFile: () => void;
  onSensitive: (file: TreeFile | null) => void;
  onRequestPurpose: (folder: Pick<TreeFolder, "name" | "path">) => void;
  onGoNest: (partId: string) => void;
  onSelectHit: (hit: SearchHit) => void;
  onStartCrawl: () => void;
  onRetry: () => void;
  onClose: () => void;
};

/** Pure presentation of Estrutura, also rendered directly by SSR tests. */
export function StructureView(props: StructureViewProps) {
  const {
    land, levels, expanded, loading, errors, rootFailed, focusedKey, openedFile, fileResult, sensitiveFile,
    requested, indexing, tasks, nestParts,
    onToggle, onExpand, onCollapse, onFocus, onOpenFile, onCloseFile, onSensitive, onRequestPurpose,
    onGoNest, onSelectHit, onStartCrawl, onRetry, onClose,
  } = props;
  const section = useRef<HTMLElement>(null), viewport = useRef<HTMLDivElement>(null), findInput = useRef<HTMLInputElement>(null);
  useFocusBack(section);
  useFocusKept(section);

  const root = levels.get(ROOT_KEY);
  const rows = useMemo(() => flattenTree(levels, expanded, loading, errors), [levels, expanded, loading, errors]);
  const way = useMemo(() => wayFor(levels, rows, focusedKey), [levels, rows, focusedKey]);
  const hits = useMemo(() => collectHits(levels), [levels]);

  const [scrollTop, setScrollTop] = useState(0);
  const [viewHeight, setViewHeight] = useState(600);
  const [rowPx, setRowPx] = useState(12.8 * ROW_REM);

  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const font = parseFloat(getComputedStyle(document.documentElement).fontSize) || 12.8;
      setRowPx(font * ROW_REM);
      setViewHeight(el.clientHeight || 600);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [rows.length > 0]);

  /** The row that has the keyboard: the first one when none was chosen, or the chosen one is not in the list any more. */
  const current = useMemo(() => (rows.some((r) => r.key === focusedKey) ? focusedKey : rows.find((r) => r.kind !== "note")?.key ?? null), [rows, focusedKey]);

  const scrollToIndex = useCallback((index: number) => {
    const el = viewport.current;
    if (!el || index < 0) return;
    const top = index * rowPx, bottom = top + rowPx;
    if (top < el.scrollTop) el.scrollTop = top;
    else if (bottom > el.scrollTop + el.clientHeight) el.scrollTop = bottom - el.clientHeight;
  }, [rowPx]);

  const scrolledTo = useRef<string | null>(null);
  useEffect(() => { // once for each choice: new rows come while the person scrolls
    if (scrolledTo.current === focusedKey) return;
    const idx = rows.findIndex((r) => r.key === focusedKey);
    if (idx < 0) return;
    scrolledTo.current = focusedKey;
    scrollToIndex(idx);
  }, [focusedKey, rows, scrollToIndex]);

  const wantsKeys = useRef<string | null>(null);
  useLayoutEffect(() => { // at each drawing: after a jump the row is only there once the list has scrolled
    const row = wantsKeys.current && viewport.current?.querySelector<HTMLElement>(`[data-row-key="${CSS.escape(wantsKeys.current)}"]`);
    if (!row) return;
    wantsKeys.current = null;
    row.focus({ preventScroll: true });
  });

  /** Chooses a row and brings it into view, also when it was chosen already and the person scrolled away. */
  const goTo = (key: string) => { onFocus(key); scrollToIndex(rows.findIndex((r) => r.key === key)); };

  const onTreeKey = (e: KeyboardEvent) => {
    if ((e.key === "Enter" || e.key === " ") && e.target instanceof HTMLElement && e.target.closest("button")) return;
    const move = moveTree(rows, current, e.key);
    if (!move) return;
    e.preventDefault();
    const to = move.action === "focus" ? move.key : current!;
    goTo(to);
    wantsKeys.current = to;
    if (move.action === "expand") onExpand(move.key);
    else if (move.action === "collapse") onCollapse(move.key);
    else if (move.action === "toggle") onToggle(move.key);
    else if (move.action === "openFile") onOpenFile(move.file, move.part);
  };

  const onSectionKey = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLElement && e.target.matches("input, textarea")) return;
    if (e.key === "/") { e.preventDefault(); findInput.current?.focus(); }
    else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (sensitiveFile) onSensitive(null);
      else if (openedFile) onCloseFile();
      else onClose();
    }
    else if (e.target === e.currentTarget) onTreeKey(e); // it has the keyboard when the list opens, and when the row that had it is scrolled away
  };

  const slice = windowOf(rows.length, scrollTop, viewHeight, rowPx);
  const visible = rows.slice(slice.start, slice.end);
  const hasList = Boolean(root && root.folders !== null);
  const failedText = hasList ? null : rootFailed ?? (root && !root.reading ? root.why : null);
  const stillReading = !hasList && !failedText;
  const isEmpty = Boolean(root && root.folders !== null && root.files !== null && root.folders.length === 0 && root.files.length === 0);

  const activeStep = way.at(-1);
  const activeLevel = activeStep ? levels.get(activeStep.key) : root;
  const unread = (activeLevel?.unread?.length ? activeLevel.unread : root?.unread) ?? [];
  const unreadRuns = unread.some((item) => item.kind !== "saved");
  const unreadPlans = unread.some((item) => item.kind === "saved");
  const unreadDetail = unread.map((item) => unreadItemOf(item, tasks)).join("\n");

  const notices: { text: string; title?: string; bad?: boolean }[] = [];
  if (root && root.folders !== null) {
    const short = root.why !== null && SHORT.test(root.why), failed = rootFailed ?? (short ? null : root.why);
    if (failed) notices.push({ text: "A última leitura falhou, a lista é de antes", title: treeWhyOf(failed), bad: true });
    if (root.behind) notices.push({ text: "O GitHub tem mudanças mais novas, que este computador ainda não baixou" });
    if (short) notices.push({ text: treeWhyOf(root.why) });
    if (unread.length) notices.push({ text: unreadNoticeOf(unread, tasks), title: unreadDetail, bad: true });
    if (!root.github) notices.push({ text: "Fila e arquivos compartilhados não foram lidos do GitHub" });
    if (!root.driver && land.driver !== "none") notices.push({ text: "O que roda agora não foi lido do executor" });
  }
  const renderPurposeButton = (folder: Pick<TreeFolder, "name" | "path">, compact = false) => {
    const state = requested[purposeIdeaText(folder)];
    if (state === "done") return <span role="status" className="flex shrink-0 items-center gap-[0.3rem] text-note text-hot"><Icon name="check" />Pedido guardado</span>;
    if (state === "busy") return <span role="status" className="shrink-0 text-note text-soft">Guardando…</span>;
    return (
      <span className="flex shrink-0 items-center gap-[0.4rem]">
        {state ? <span role="alert" title={state} className="text-note text-bad">Não deu para pedir</span> : null}
        <button
          type="button"
          aria-label={`Pedir para escrever para que serve ${folder.name}`}
          onClick={(e) => { e.stopPropagation(); if (e.detail < 2) onRequestPurpose(folder); }}
          className={`min-h-[24px] shrink-0 rounded-control border border-edge px-[0.55rem] text-note text-soft hover:border-hot hover:text-hot ${compact ? "py-[0.1rem]" : "py-[0.2rem]"}`}
        >
          Pedir descrição
        </button>
      </span>
    );
  };

  return (
    <section
      ref={section} tabIndex={-1} aria-label={`Estrutura de ${land.name}`} onKeyDown={onSectionKey}
      className="part absolute inset-0 z-30 flex flex-col bg-ground outline-none!"
    >
      <header className="flex shrink-0 flex-wrap items-center gap-[0.8rem] border-b border-rule bg-cave px-screen py-[0.55rem]">
        <OutlineButton icon="arrow-left" hotkey="Esc" onClick={onClose}>Voltar</OutlineButton>
        <div className="flex min-w-0 flex-1 items-baseline gap-[0.6rem]">
          <h1 className="shrink-0 text-lead font-semibold">Estrutura</h1>
          <span className="truncate text-soft" title={land.name}>{land.name}</span>
        </div>
        <Find hits={hits} indexing={indexing} failed={Boolean(failedText)} inputRef={findInput} onStartCrawl={onStartCrawl} onGo={(hit) => { scrolledTo.current = null; onSelectHit(hit); }} />
      </header>

      {notices.length ? (
        <div className="flex shrink-0 flex-wrap items-center gap-x-[1.2rem] gap-y-[0.25rem] border-b border-rule bg-sky px-screen py-[0.4rem] text-note">
          {notices.map((n, i) => (
            <p key={i} role="status" title={n.title} className={`flex items-center gap-[0.4rem] ${n.bad ? "text-bad" : "text-soft"}`}>
              <Icon name={n.bad ? "alert" : "history"} />
              <span>{n.text}</span>
            </p>
          ))}
        </div>
      ) : null}

      <div className={`grid min-h-0 flex-1 ${openedFile ? "grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(24rem,46%)]" : "grid-cols-1"}`}>
        <div className={`flex min-h-0 flex-col bg-cave ${openedFile ? "hidden md:flex" : "flex"}`}>
          {/* Way down to where the person is, as in ListView */}
          {root && root.folders !== null && way.length > 0 ? (
            <div className="shrink-0 border-b border-rule px-[1.2rem] py-[0.55rem]">
              {way.map((step, i) => {
                const last = i === way.length - 1, isOpen = i === 0 || expanded.has(step.key), isNestPart = step.part !== null && nestParts.has(step.part);
                return (
                  <div key={step.key} className="flex items-center gap-[0.5rem]" style={{ paddingLeft: `${i * 1.1}rem` }}>
                    <button
                      type="button"
                      disabled={i === 0 && last}
                      aria-expanded={isOpen}
                      onClick={() => { goTo(step.key); if (last && step.key !== ROOT_KEY) onToggle(step.key); }}
                      className={`flex min-h-[max(28px,2.2rem)] min-w-0 flex-1 items-center gap-[0.55rem] rounded-control px-[0.5rem] text-left enabled:hover:bg-wash ${last ? "" : "text-soft"}`}
                    >
                      <Icon name={!i ? "nest" : isOpen ? "caret" : "chevron-right"} className={step.running.length ? "text-hot" : "text-soft"} />
                      <span className={last ? "shrink-0 text-name font-semibold" : "shrink-0"}>{step.name}</span>
                      <span className={`min-w-0 flex-1 truncate text-note ${step.about ? "text-soft" : "text-faint"}`} title={step.about ?? undefined}>
                        {aboutOf(step)}
                      </span>
                      {last && step.files !== null ? <span className="shrink-0 text-note text-soft">{countFiles(step.files)}</span> : null}
                    </button>
                    {last && canAsk(step) ? renderPurposeButton(step, true) : null}
                    {last && isNestPart ? (
                      <button
                        type="button"
                        onClick={oneClick(() => onGoNest(step.part!))}
                        className="flex min-h-[24px] shrink-0 items-center gap-[0.35rem] rounded-control border border-edge px-[0.55rem] py-[0.15rem] text-note hover:border-hot hover:text-hot"
                      >
                        <Icon name="nest" />Ver no ninho
                      </button>
                    ) : null}
                  </div>
                );
              })}
              {activeStep && (activeStep.running.length > 0 || activeStep.planned.length > 0 || unread.length > 0) ? (
                <div className="mt-[0.3rem] flex flex-wrap items-center gap-x-[1rem] gap-y-[0.2rem] px-[0.5rem] text-note text-soft">
                  {activeStep.running.length ? <TaskLine issue={activeStep.running[0]} tasks={tasks} /> : null}
                  {activeStep.running.length > 1 ? <span className="text-hot">e mais {activeStep.running.length - 1} rodando</span> : null}
                  {!activeStep.running.length && unreadRuns ? (
                    <span className="flex items-center gap-[0.35rem] text-bad" title={unreadDetail}>
                      <Icon name="alert" />rodando não lido
                    </span>
                  ) : null}
                  {activeStep.planned.length ? (
                    <span className="flex items-center gap-[0.35rem]" title={activeStep.planned.map((n) => tasks.get(n)?.title ?? `Tarefa ${n}`).join("\n")}>
                      <Icon name="leaf" />{activeStep.planned.length === 1 ? "1 na fila" : `${activeStep.planned.length} na fila`}
                    </span>
                  ) : unreadPlans ? (
                    <span className="flex items-center gap-[0.35rem] text-bad" title={unreadDetail}>
                      <Icon name="alert" />fila não lida
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {sensitiveFile ? (
            <div role="region" aria-label={`Por que ${sensitiveFile.name} é sensível`} className="flex shrink-0 items-start gap-[0.7rem] border-b border-rule bg-sky px-[1.4rem] py-[0.65rem] text-note">
              <Icon name="shield" className="mt-[0.15em] text-soft" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">Arquivo sensível: {sensitiveFile.name}</p>
                <p className="text-soft">{sensitiveReasons(sensitiveFile.sensitive).join(" ")} Tarefas que mexem aqui não devem rodar juntas.</p>
              </div>
              <button type="button" aria-label="Fechar explicação" onClick={() => onSensitive(null)} className="grid min-h-[24px] min-w-[24px] place-items-center rounded-control text-soft hover:bg-wash hover:text-line"><Icon name="x" /></button>
            </div>
          ) : null}

          {/* Main branching list or status state */}
          {stillReading ? (
            <div role="status" className="grid flex-1 place-content-center gap-[0.5rem] p-[2rem] text-center">
              <p className="text-lead text-soft">Lendo a estrutura do projeto…</p>
            </div>
          ) : failedText ? (
            <div role="alert" className="grid flex-1 place-content-center justify-items-center gap-[0.7rem] p-[2rem] text-center">
              <p className="flex items-center gap-[0.5rem] text-lead font-semibold text-bad"><Icon name="alert" />Não deu para ler a estrutura do projeto</p>
              <p className="max-w-[56ch] select-text wrap-anywhere text-note text-soft">{treeWhyOf(failedText)}</p>
              <OutlineButton onClick={onRetry}>Tentar de novo</OutlineButton>
            </div>
          ) : isEmpty ? (
            <div role="status" className="grid flex-1 place-content-center p-[2rem] text-center">
              <p className="text-lead text-soft">Nenhum arquivo encontrado na versão principal deste projeto.</p>
            </div>
          ) : (
            <div
              ref={viewport}
              onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
              onKeyDown={onTreeKey}
              role="tree"
              aria-label="Pastas e arquivos"
              className="scroll-thin min-h-0 flex-1 overflow-y-auto px-[1rem] py-[0.4rem]"
            >
              <div style={{ height: slice.totalHeight, position: "relative" }}>
                <div style={{ transform: `translateY(${slice.topPad}px)` }}>
                  {visible.map((row) => {
                    if (row.kind === "note") {
                      return (
                        <div key={row.key} role="status" style={{ height: rowPx, paddingLeft: `${1.8 + row.depth * 1.1}rem` }} className={`flex items-center gap-[0.5rem] text-note ${row.tone === "bad" ? "text-bad" : "text-soft"}`}>
                          {row.tone === "bad" ? <Icon name="alert" /> : null}
                          <span className="truncate" title={row.detail ?? undefined}>{row.text}{row.detail ? `: ${row.detail}` : ""}</span>
                        </div>
                      );
                    }
                    const isFocused = row.key === current;
                    if (row.kind === "folder") {
                      const f = row.folder, isNestPart = row.depth === 0 && f.part !== null && nestParts.has(f.part);
                      const barPct = Math.max(3, (weightOfFolder(f) / row.largest) * 100);
                      const counts = [
                        countFiles(f.files),
                        f.running.length ? `${f.running.length} rodando` : unreadRuns ? "rodando não lido" : null,
                        f.planned.length ? `${f.planned.length} na fila` : unreadPlans ? "fila não lida" : null,
                        f.sensitive ? (f.sensitive === 1 ? "1 sensível" : `${f.sensitive} sensíveis`) : null,
                      ].filter(Boolean).join(" · ");
                      return (
                        <div
                          key={row.key}
                          data-row-key={row.key}
                          role="treeitem"
                          aria-level={row.depth + 1}
                          aria-posinset={row.index}
                          aria-setsize={row.siblingCount}
                          aria-expanded={row.open}
                          aria-selected={isFocused}
                          tabIndex={isFocused ? 0 : -1}
                          onClick={() => { onFocus(row.key); onToggle(row.key); }}
                          style={{ height: rowPx, paddingLeft: `${0.5 + row.depth * 1.1}rem` }}
                          className={`flex cursor-pointer items-center gap-[0.75rem] rounded-control border-t border-hair pr-[0.7rem] hover:bg-wash ${isFocused ? "bg-chosen" : ""}`}
                        >
                          <Icon name={row.open ? "caret" : "chevron-right"} className="text-soft" />
                          <Mark kind="folder" running={f.running.length > 0} changed={null} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-[0.55rem]">
                              <span className="max-w-full shrink-0 truncate font-semibold" title={f.path || f.name}>{f.name}</span>
                              <span className="min-w-0 truncate text-note text-soft" title={counts}>{counts}</span>
                            </div>
                            {f.running.length ? (
                              <TaskLine issue={f.running[0]} tasks={tasks} className="text-note" />
                            ) : (
                              <p className={`truncate text-note ${f.about ? "text-soft" : "text-faint"}`} title={f.about ?? f.about_file ?? undefined}>
                                {aboutOf(f)}
                              </p>
                            )}
                          </div>
                          {canAsk(f) ? renderPurposeButton(f, true) : null}
                          {isNestPart ? (
                            <button
                              type="button"
                              aria-label={`Ver ${f.name} no ninho`}
                              title="Ver no ninho"
                              onClick={(e) => { e.stopPropagation(); if (e.detail < 2) onGoNest(f.part!); }}
                              className="grid min-h-[24px] min-w-[24px] shrink-0 place-items-center rounded-control text-soft hover:bg-wash hover:text-hot"
                            >
                              <Icon name="nest" />
                            </button>
                          ) : null}
                          <div className="w-[8.5rem] shrink-0" title={`${countFiles(f.files)} · ${sizeOf(f.size)}`}>
                            <span className="block h-[0.42rem] rounded-full bg-hair">
                              <i className={`block h-full rounded-full ${f.running.length ? "bg-hot" : "bg-soft"}`} style={{ width: `${barPct}%` }} />
                            </span>
                            <span className="mt-[0.25rem] block truncate text-right text-note text-soft">{folderWeekOf(f.changed_week)}</span>
                          </div>
                        </div>
                      );
                    }
                    const f = row.file, isOpened = openedFile?.path === f.path;
                    const barPct = Math.max(3, (weightOfFile(f) / row.largest) * 100);
                    return (
                      <div
                        key={row.key}
                        data-row-key={row.key}
                        role="treeitem"
                        aria-level={row.depth + 1}
                        aria-posinset={row.index}
                        aria-setsize={row.siblingCount}
                        aria-selected={isOpened || isFocused}
                        tabIndex={isFocused ? 0 : -1}
                        onClick={() => { onFocus(row.key); onOpenFile(f, row.part); }}
                        style={{ height: rowPx, paddingLeft: `${1.8 + row.depth * 1.1}rem` }}
                        className={`flex cursor-pointer items-center gap-[0.75rem] rounded-control border-t border-hair pr-[0.7rem] hover:bg-wash ${isOpened || isFocused ? "bg-chosen" : ""}`}
                      >
                        <Mark kind="file" running={f.running.length > 0} changed={f.changed_week} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-[0.5rem]">
                            <span className="truncate" title={f.path}>{f.name}</span>
                            {f.sensitive.length ? (
                              <button
                                type="button"
                                aria-label={`Arquivo sensível: ${f.name}, ver por quê`}
                                aria-expanded={sensitiveFile?.path === f.path}
                                title="Arquivo sensível: clique para saber por quê"
                                onClick={(e) => { e.stopPropagation(); onSensitive(sensitiveFile?.path === f.path ? null : f); }}
                                className="grid min-h-[24px] min-w-[24px] shrink-0 place-items-center rounded-control text-soft hover:bg-wash hover:text-line aria-expanded:text-hot"
                              >
                                <Icon name="shield" />
                              </button>
                            ) : null}
                            {f.planned.length ? <span className="shrink-0 text-note text-soft">{f.planned.length === 1 ? "1 na fila" : `${f.planned.length} na fila`}</span> : null}
                          </div>
                          {f.running.length ? (
                            <TaskLine issue={f.running[0]} tasks={tasks} className="text-note" />
                          ) : f.planned.length ? (
                            <p className="truncate text-note text-soft">Na fila: {f.planned.map((n) => tasks.get(n)?.title ?? `Tarefa ${n}`).join(", ")}</p>
                          ) : (
                            <p className="truncate text-note text-soft">{sizeOf(f.size)}</p>
                          )}
                        </div>
                        <div className="w-[8.5rem] shrink-0" title={sizeOf(f.size)}>
                          {f.size !== null ? (
                            <span className="block h-[0.42rem] rounded-full bg-hair">
                              <i className={`block h-full rounded-full ${f.running.length ? "bg-hot" : "bg-soft"}`} style={{ width: `${barPct}%` }} />
                            </span>
                          ) : null}
                          <span className="mt-[0.25rem] block truncate text-right text-note text-soft">{fileWeekOf(f.changed_week)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {openedFile ? <Reader file={openedFile} result={fileResult} tasks={tasks} onClose={onCloseFile} /> : null}
      </div>
    </section>
  );
}

type Props = {
  land: Land;
  board: Board | null;
  /** Part id to open expanded and focused at, or null for project root. */
  initialPart: string | null;
  onGoNest: (partId: string) => void;
  onClose: () => void;
};

/** "Estrutura": formal branching list of a project's parts, folders and files, with side-by-side reader. */
export function Structure({ land, board, initialPart, onGoNest, onClose }: Props) {
  const [levels, setLevels] = useState<Map<string, TreeLevel>>(() => new Map());
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState<Set<string>>(() => new Set());
  const [errors, setErrors] = useState<Map<string, string>>(() => new Map());
  const [rootFailed, setRootFailed] = useState<string | null>(null);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const [openedFile, setOpenedFile] = useState<TreeFile | null>(null);
  const [fileResult, setFileResult] = useState<TreeFileText | null>(null);
  const [sensitiveFile, setSensitiveFile] = useState<TreeFile | null>(null);
  const [requested, setRequested] = useState<Record<string, "busy" | "done" | string>>({});
  const [indexing, setIndexing] = useState(false);

  const levelsRef = useRef(levels), crawledAt = useRef(-Infinity), alive = useRef(true), jumped = useRef(false), fileSeq = useRef(0), expandedRef = useRef(expanded);
  levelsRef.current = levels;
  expandedRef.current = expanded;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  /** Asks for one level again, and changes nothing when it is what is here already. */
  const fetchLevel = useCallback(async (key: string): Promise<TreeLevel | null> => {
    const sep = key.indexOf("::"), known = levelsRef.current.get(key);
    if (!known) setLoading((s) => new Set(s).add(key));
    try {
      const res = await callBridge("tree", { project: land.index, part: key.slice(0, sep) || null, path: key.slice(sep + 2), stamp: known?.stamp ?? null });
      if (!alive.current) return null;
      if (key === ROOT_KEY) setRootFailed(null);
      else setErrors((prev) => { if (!prev.has(key)) return prev; const next = new Map(prev); next.delete(key); return next; });
      if (!("folders" in res)) return known ?? null;
      setLevels((prev) => new Map(prev).set(key, res));
      return res;
    } catch (err: unknown) {
      if (!alive.current) return null;
      const msg = err instanceof Error ? err.message : String(err);
      if (key === ROOT_KEY) setRootFailed(msg);
      else setErrors((prev) => (prev.get(key) === msg ? prev : new Map(prev).set(key, msg)));
      return null;
    } finally {
      if (alive.current) setLoading((s) => { if (!s.has(key)) return s; const next = new Set(s); next.delete(key); return next; });
    }
  }, [land.index]);

  const root = levels.get(ROOT_KEY);
  const rootReading = (!root && !rootFailed) || (root?.reading === true && root.folders === null);

  // Poll quickly while the root is read for the first time, then quietly. Each open folder too: what changes inside it can leave the root as it was.
  useEffect(() => {
    const look = () => { for (const key of [ROOT_KEY, ...expandedRef.current]) void fetchLevel(key); };
    look();
    const timer = window.setInterval(() => { if (!document.hidden) look(); }, rootReading ? POLL_READING_MS : POLL_IDLE_MS);
    return () => window.clearInterval(timer);
  }, [fetchLevel, rootReading]);

  // When opened from a chamber's name in the nest, expand and focus that part once root arrives.
  useEffect(() => {
    if (jumped.current || !initialPart || !root?.folders) return;
    const target = root.folders.find((f) => f.part === initialPart);
    jumped.current = true;
    if (!target) return;
    const key = levelKey(target.part, target.path);
    setExpanded((prev) => new Set(prev).add(key));
    setFocusedKey(key);
    void fetchLevel(key);
  }, [initialPart, root, fetchLevel]);

  const expandKey = useCallback((key: string) => {
    setExpanded((prev) => (prev.has(key) ? prev : new Set(prev).add(key)));
    void fetchLevel(key); // also when it is known: it was not asked for while closed
  }, [fetchLevel]);

  const collapseKey = useCallback((key: string) => {
    setExpanded((prev) => { if (!prev.has(key)) return prev; const next = new Set(prev); next.delete(key); return next; });
  }, []);

  const toggleKey = useCallback((key: string) => {
    if (expanded.has(key)) collapseKey(key);
    else expandKey(key);
  }, [expanded, collapseKey, expandKey]);

  const openFile = useCallback((file: TreeFile) => {
    const seq = ++fileSeq.current;
    setOpenedFile(file);
    setFileResult(null);
    void callBridge("tree_file", { project: land.index, path: file.path }).then(
      (res) => { if (alive.current && fileSeq.current === seq) setFileResult(res); },
      (err: unknown) => { if (alive.current && fileSeq.current === seq) setFileResult({ path: file.path, size: file.size, limit: 256 * 1024, text: null, why: "failed", said: err instanceof Error ? err.message : String(err) }); },
    );
  }, [land.index]);

  const closeFile = useCallback(() => { fileSeq.current++; setOpenedFile(null); setFileResult(null); }, []);

  const [{ answer: told }] = useIdeas(land.index, false);
  const asked = useMemo(() => ({ // what was asked for before the list opened, less what the person put away
    ...Object.fromEntries((told?.ideas ?? []).filter(({ became, ended }) => became !== null || ended === null).map(({ text }) => [text, "done"])),
    ...requested,
  }), [told, requested]);
  const requestPurpose = useCallback((folder: Pick<TreeFolder, "name" | "path">) => {
    const text = purposeIdeaText(folder);
    if (requested[text] === "busy" || requested[text] === "done") return;
    setRequested((prev) => ({ ...prev, [text]: "busy" }));
    void callBridge("tell_idea", { project: land.index, text }).then(
      () => { if (alive.current) setRequested((prev) => ({ ...prev, [text]: "done" })); },
      (err: unknown) => { if (alive.current) setRequested((prev) => ({ ...prev, [text]: err instanceof Error ? err.message : String(err) })); },
    );
  }, [land.index, requested]);

  // Asks for every folder when the person searches, so that Find reaches every depth, and what is new since the last search.
  const startCrawl = useCallback(() => { if (performance.now() - crawledAt.current >= POLL_IDLE_MS) setIndexing(true); }, []);
  const rootRead = Boolean(root?.folders);
  useEffect(() => { // a search can come before the first level, and then waits for it
    if (!indexing || !rootRead) return;
    void (async () => {
      const queue = [ROOT_KEY], seen = new Set(queue);
      while (queue.length && alive.current) {
        const fetched = await Promise.all(queue.splice(0, CRAWL_BATCH).map(fetchLevel));
        for (const f of fetched.flatMap((lvl) => lvl?.folders ?? [])) {
          const key = levelKey(f.part, f.path);
          if (!seen.has(key)) { seen.add(key); queue.push(key); }
        }
      }
      crawledAt.current = performance.now();
      if (alive.current) setIndexing(false);
    })();
  }, [fetchLevel, indexing, rootRead]);

  const selectHit = useCallback((hit: SearchHit) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      for (const anc of hit.ancestors) next.add(anc.key);
      if (hit.kind === "folder") next.add(hit.key);
      return next;
    });
    for (const anc of hit.ancestors) void fetchLevel(anc.key);
    if (hit.kind === "folder") void fetchLevel(hit.key);
    setFocusedKey(hit.key);
    if (hit.kind === "file" && hit.file) openFile(hit.file);
  }, [fetchLevel, openFile]);

  const retry = useCallback(() => {
    setRootFailed(null);
    void fetchLevel(ROOT_KEY);
  }, [fetchLevel]);

  const tasks = useMemo(() => taskMapOf(land, board), [land, board]);
  const nestParts = useMemo(() => new Set((board?.parts.list ?? []).map((p) => p.id)), [board]);

  return (
    <StructureView
      land={land}
      levels={levels}
      expanded={expanded}
      loading={loading}
      errors={errors}
      rootFailed={rootFailed}
      focusedKey={focusedKey}
      openedFile={openedFile}
      fileResult={fileResult}
      sensitiveFile={sensitiveFile}
      requested={asked}
      indexing={indexing}
      tasks={tasks}
      nestParts={nestParts}
      onToggle={toggleKey}
      onExpand={expandKey}
      onCollapse={collapseKey}
      onFocus={setFocusedKey}
      onOpenFile={openFile}
      onCloseFile={closeFile}
      onSensitive={setSensitiveFile}
      onRequestPurpose={requestPurpose}
      onGoNest={onGoNest}
      onSelectHit={selectHit}
      onStartCrawl={startCrawl}
      onRetry={retry}
      onClose={onClose}
    />
  );
}
