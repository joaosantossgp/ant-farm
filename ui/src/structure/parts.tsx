import { useId, useMemo, useState, type KeyboardEvent } from "react";

import { Icon } from "@/components/Icon";
import { Key } from "@/components/OutlineButton";
import { best, WORKS } from "@/lib/projects";
import { HEATS } from "@/scene/soils";

import { aboutOf, changedOf, countOf, filesOf, foldersIn, grewOf, heatOf, linesOf, plain, wayTo, type Folder, type Node, type Task } from "./tree";

const DOES = { scout: "pesquisa", carrier: "constrói", gardener: "testa", soldier: "revisa" };
/** Who is there, and what for. */
export function TaskLine({ task, className = "" }: { task: Task; className?: string }) {
  return <p className={`flex min-w-0 items-center gap-[0.5rem] ${className}`}><Icon name={WORKS[task.work].icon} className="text-hot" /><span className="truncate"><span className="text-hot">{task.ai} {DOES[task.work]}:</span> {task.title}</span></p>;
}

/** Where the person is, each step a way back. */
export function Way({ at, onGo }: { at: Folder; onGo: (folder: Folder) => void }) {
  const way = wayTo(at);
  return (
    <nav aria-label="Onde estou" className="flex min-w-0 items-center gap-[0.35rem]">
      {way.map((one) => (
        <span key={one.path} className="flex min-w-0 shrink items-center gap-[0.35rem]">
          <button type="button" onClick={() => onGo(one)} className="h-control truncate rounded-control px-[0.6rem] text-soft hover:bg-wash hover:text-line">{one.name}</button>
          <span aria-hidden="true" className="text-faint">›</span>
        </span>
      ))}
      <b className="truncate px-[0.4rem] text-name font-semibold" aria-current="page">{at.name}</b>
    </nav>
  );
}

/** One field for a name or a word of what it is for. The names it finds light up in the drawing too. */
export function Find({ root, onFound, onGo }: { root: Folder; onFound: (paths: Set<string>) => void; onGo: (node: Node) => void }) {
  const [typed, setTyped] = useState(""), [at, setAt] = useState(0), [open, setOpen] = useState(false), id = useId();
  const all = useMemo((): Node[] => [...foldersIn(root), ...filesOf(root)], [root]);
  /** The name itself first, then a name that starts so, then one that has it, then what is only told about it. */
  const far = (n: Node, words: string) => { const name = plain(n).toLowerCase(), at = name.indexOf(words.trim().toLowerCase()); return at < 0 ? 3 : at ? 2 : +(name.length > words.trim().length); };
  const look = (words: string) => (words.trim().length < 2 ? [] : best(all, (n) => plain(n).replace(/[-_/.]|(?<=[a-z])(?=[A-Z])/g, " ") + ` ${n.name} ${n.about ?? ""}`, words, 60).sort((a, b) => far(a, words) - far(b, words)));
  const [found, setFound] = useState<Node[]>([]), shown = found.slice(0, 7);
  const put = (words: string) => { setTyped(words); setAt(0); setOpen(true); const now = look(words); setFound(now); onFound(new Set(now.map((n) => n.path))); };
  const go = (node: Node | undefined) => { if (!node) return; put(""); setOpen(false); (document.activeElement as HTMLElement | null)?.blur(); onGo(node); };
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step && shown.length) { e.preventDefault(); setAt((at + step + shown.length) % shown.length); }
    if (e.key === "Enter") go(shown[at]);
    if (e.key === "Escape" && (typed || open)) { e.stopPropagation(); put(""); setOpen(false); (e.target as HTMLElement).blur(); }
  };
  return (
    <div className="part relative w-[21rem] shrink-0" onKeyDown={onKey}>
      <label className="flex h-control items-center gap-[0.6rem] rounded-control border border-edge bg-cave px-control-side focus-within:border-hot">
        <Icon name="search" />
        <input id="find" value={typed} onChange={(e) => put(e.target.value)} onBlur={() => setTimeout(() => setOpen(false), 150)} onFocus={() => setOpen(true)} placeholder="Procurar um nome" aria-label="Procurar um nome" autoComplete="off" spellCheck={false}
          role="combobox" aria-expanded={open && shown.length > 0} aria-controls={`${id}-all`} className="min-w-0 flex-1 outline-none!" />
        <Key>/</Key>
      </label>
      {open && typed.trim().length > 1 ? (
        <div id={`${id}-all`} role="listbox" aria-label="Achados" className="absolute right-0 top-[calc(100%+6px)] z-30 w-[30rem] rounded-panel border border-edge bg-cave p-[0.4rem] shadow-panel">
          {shown.map((n, i) => (
            <div key={n.path} role="option" aria-selected={i === at} onPointerDown={(e) => { e.preventDefault(); go(n); }} onPointerMove={() => setAt(i)} className={`flex cursor-pointer items-center gap-[0.7rem] rounded-[0.5rem] px-[0.7rem] py-[0.35rem] ${i === at ? "bg-chosen" : ""}`}>
              <Mark node={n} /><span className="min-w-0 flex-1"><span className="block truncate">{plain(n)}</span><span className="block truncate text-note text-soft">{wayTo(n).slice(1).map((f) => f.name).join(" › ")}</span></span>
            </div>
          ))}
          {found.length > shown.length ? <p className="px-[0.7rem] py-[0.3rem] text-note text-soft">e mais {found.length === 60 ? "de 50" : found.length - shown.length}: escreva mais uma letra</p> : null}
          {found.length ? null : <p className="px-[0.7rem] py-[0.5rem] text-soft">Nada com esse nome</p>}
        </div>
      ) : null}
    </div>
  );
}

/** A folder is a hollow, a file is a grain in the color of how lately it changed. */
export function Mark({ node }: { node: Node }) {
  if (node.kind === "folder") return <Icon name="nest" className={node.tasks.length ? "text-hot" : "text-soft"} />;
  return <span className="grid w-[1.3em] shrink-0 place-items-center"><i style={{ background: HEATS.grains[node.made ? 0 : heatOf(node)] }} className="heat block size-[0.8em] rounded-full" /></span>;
}

/** What the pointer is on. It stays out of the way of the pointer. */
export function Tip({ node, x, y }: { node: Node; x: number; y: number }) {
  const left = Math.max(190, Math.min(innerWidth - 190, x)), below = y < 190, facts = [node.kind === "folder" ? `${countOf(node)}, ${linesOf(node)}` : linesOf(node), changedOf(node), grewOf(node)].filter(Boolean);
  return (
    <div role="status" className="part pointer-events-none fixed z-20 w-max max-w-[25rem] rounded-panel border border-edge bg-cave px-[1rem] py-[0.6rem] shadow-panel" style={{ left, top: below ? y + 22 : y - 16, transform: `translate(-50%, ${below ? "0" : "-100%"})` }}>
      <p className="font-semibold">{plain(node)}</p>
      <p className={node.about ? "" : "text-soft"}>{aboutOf(node)}</p>
      <p className="mt-[0.2rem] text-note text-soft">{facts.join(" · ")}</p>
      {node.tasks.map((task) => <TaskLine key={task.id} task={task} className="mt-[0.2rem] text-note" />)}
    </div>
  );
}
