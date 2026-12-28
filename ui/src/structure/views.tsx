import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";

import { Icon } from "@/components/Icon";
import { Helper } from "@/scene/helper";
import { PartsNest } from "@/scene/partsNest";
import { HEATS } from "@/scene/soils";
import type { Leaf, Look } from "@/scene/types";

import { Inside, type Hollow } from "./inside";
import { FieldMap, wordsAt, type Field } from "./map";
import { Mark, TaskLine } from "./parts";
import { aboutOf, countOf, grewOf, heatOf, isGrown, linesOf, plain, rowsOf, wayTo, whenOf, type Folder, type Node, type Task } from "./tree";

export type Over = { node: Node; x: number; y: number } | null;
type Sized = { size(width: number, height: number, scale: number): void };
const SOIL = "terra-roxa", helper = new Helper();
/** Tells a drawing the size of its box, also when it changes. */
function useSize(box: RefObject<HTMLElement | null>, view: RefObject<Sized | null>) {
  useEffect(() => {
    const look = new ResizeObserver(() => { const el = box.current; if (el?.clientWidth && el.clientHeight) view.current?.size(el.clientWidth, el.clientHeight, Math.min(2, devicePixelRatio || 1)); });
    look.observe(box.current!);
    return () => look.disconnect();
  }, [box, view]);
}
const COLUMN = "absolute inset-0 h-full w-full";

// ---------------------------------------------------------------- the nest by parts, as it is in the branch of issue 65
type NestProps = { root: Folder; tasks: Task[]; look: Look; seen: boolean; at: Folder | null; view: RefObject<PartsNest | null>; onEnter: (part: Folder) => void; onTask: (task: Task) => void };
export function Nest({ root, tasks, look, seen, at, view, onEnter, onTask }: NestProps) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), words = useRef<HTMLDivElement>(null), now = useRef({ root, tasks, onEnter, onTask });
  const [tags, setTags] = useState<[string | null, [HTMLElement, HTMLElement]][]>([]), [lit, setLit] = useState<string | null>(null);
  now.current = { root, tasks, onEnter, onTask };
  useEffect(() => {
    view.current = new PartsNest(canvas.current!, words.current!, {
      onTags: (all) => setTags([...all]),
      onPick: (id) => { const task = now.current.tasks.find((t) => t.id === id); if (task) now.current.onTask(task); },
      onEnter: (part) => { const one = now.current.root.folders.find((f) => f.path === part); if (one) now.current.onEnter(one); },
      onFail: (message) => console.error(message),
    }, helper);
  }, [view]);
  useSize(box, view);
  const part = at && (wayTo(at)[1] ?? at).path;
  useEffect(() => {
    const nest = view.current!, touched = (t: Task) => root.folders.find((f) => f.tasks.some((q) => q.id === t.id))?.path ?? null;
    nest.restart();
    // the grains in the gardens are of invented deliveries: only the tasks of GitHub would tell the real ones
    nest.show(root.folders.map((f, i) => ({ id: f.path, name: f.name, size: f.lines, delivered: 3 + ((i * 11) % 29), recent: 1 + (i % 4) })), tasks.map((t): Leaf => ({ id: t.id, title: t.title, part: touched(t), state: "runs", work: t.work, ai: t.ai, cut: 0.5 })), look, SOIL);
  }, [root, tasks, look, view]);
  useEffect(() => { const nest = view.current!; nest.ring = lit ?? part ?? undefined; if (seen) nest.loop.start(); else nest.loop.stop(); }, [seen, part, lit, view]);
  return (
    <div ref={box} className={`${COLUMN} overflow-hidden ${seen ? "" : "invisible"}`}>
      <canvas ref={canvas} className={COLUMN} />
      <div ref={words} id="words" className="part">
        {tags.map(([id, [name, below]]) => {
          const f = root.folders.find((one) => one.path === id);
          return f ? [
            createPortal(<button type="button" className="part-pill pointer-events-auto hover:border-line!" title={f.about ?? undefined} onClick={() => onEnter(f)} onPointerEnter={() => setLit(f.path)} onPointerLeave={() => setLit(null)}>{f.name}</button>, name, `${id}n`),
            createPortal(f.tasks.map((t) => <button key={t.id} type="button" className="part-task runs max-w-[15rem]" title={t.title} onClick={() => onTask(t)}><Icon name="ant" /><span className="truncate">{t.title}</span></button>), below, `${id}t`),
          ] : null;
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- 1. inside the chamber
type ViewProps = { at: Folder; look: Look; marked: Set<string>; onGo: (node: Node) => void; onOver: (over: Over) => void };
export function InsideView({ at, look, marked, opened, nest, onGo, onOver, onSide }: ViewProps & { opened: string | null; nest: RefObject<PartsNest | null>; onSide: (free: "left" | "right") => void }) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), view = useRef<Inside | null>(null), tell = useRef({ onGo, onOver });
  const [hollows, setHollows] = useState<Hollow[]>([]);
  tell.current = { onGo, onOver };
  useLayoutEffect(() => {
    const made = (view.current = new Inside(canvas.current!, { onPlaced: setHollows, onOver: (node, x, y) => tell.current.onOver(node && { node, x, y }), onPick: (node) => tell.current.onGo(node), onFail: (message) => console.error(message) }, helper));
    Object.assign(window, { inside: made });
    made.loop.start();
    return () => { made.loop.stop(); made.clear(); };
  }, []);
  useSize(box, view);
  const first = useRef(true);
  useEffect(() => {
    const room = first.current ? nest.current?.where((wayTo(at)[1] ?? at).path) : undefined;
    first.current = false;
    setHollows([]);
    view.current!.show(at, look, SOIL, room && nest.current ? { canvas: nest.current.canvas, x: room.x, y: room.y } : undefined);
  }, [at, look, nest]);
  useEffect(() => view.current!.mark(marked), [marked]);
  useLayoutEffect(() => { const free = opened && view.current!.freeSide(opened); if (free) onSide(free); }, [opened, hollows, onSide]);
  const alone = hollows.length === 1;
  return (
    <div ref={box} className={`${COLUMN} overflow-hidden`}>
      <canvas ref={canvas} className={COLUMN} />
      {hollows.length ? <div key={at.path} className="words part pointer-events-none absolute inset-0">
        {hollows.map(({ node, room, hidden }) => (
          <div key={node.path}>
            <div className="drawn" style={{ left: room.x, top: room.y - room.tall - 20 }}>
              {alone ? null : <button type="button" onClick={() => onGo(node)} onPointerEnter={() => view.current?.point(node)} onPointerLeave={() => view.current?.point(null)} title={aboutOf(node)} className="part-pill pointer-events-auto hover:border-line!">
                <span className="max-w-[14rem] truncate">{node.name}</span>{node.gathered ? null : <b>{node.count}</b>}{isGrown(node) ? <Icon name="grew" /> : null}
              </button>}
            </div>
            {node.gathered && !alone ? null : <p className={`two absolute w-max -translate-x-1/2 rounded-[0.8rem] bg-cave px-[0.8rem] py-[0.15rem] text-center text-note/[1.3] ${alone || node.about ? "" : "text-soft"}`} title={alone ? undefined : aboutOf(node)} style={{ left: room.x, top: room.floor + 9, maxWidth: Math.max(232, room.half * 1.9) }}>
              {alone ? [aboutOf(at), hidden ? `mais ${hidden} arquivos menores não aparecem aqui: procure pelo nome` : ""].filter(Boolean).join(" · ") : node.about ?? "ninguém escreveu"}
            </p>}
          </div>
        ))}
        {alone || !at.about ? null : <p className="absolute left-1/2 top-[0.8rem] max-w-[70%] -translate-x-1/2 truncate rounded-full bg-cave px-[1.1rem] py-[0.25rem]">{at.about}</p>}
      </div> : null}
    </div>
  );
}

// ---------------------------------------------------------------- 2. the map
export function MapView({ at, look, marked, onGo, onOver }: ViewProps) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), view = useRef<FieldMap | null>(null), tell = useRef({ onGo, onOver }), [fields, setFields] = useState<Field[]>([]);
  tell.current = { onGo, onOver };
  useLayoutEffect(() => {
    const made = (view.current = new FieldMap(canvas.current!, { onPlaced: setFields, onOver: (node, x, y) => tell.current.onOver(node && { node, x, y }), onPick: (node) => tell.current.onGo(node) }));
    Object.assign(window, { fields: made });
    made.loop.start();
    return () => made.loop.stop();
  }, []);
  useSize(box, view);
  useEffect(() => view.current!.show(at, look, SOIL), [at, look]);
  useEffect(() => view.current!.mark(marked), [marked]);
  return (
    <div className="flex h-full flex-col">
      <div ref={box} className="relative min-h-0 flex-1 overflow-hidden">
        <canvas ref={canvas} className={COLUMN} />
        <div key={at.path} className="words part pointer-events-none absolute inset-0">
          {fields.filter((f) => f.room > 25).map((f) => ({ ...f, at: wordsAt(f) })).map(({ node, room, at: [x, y, wide] }) => (
            <button key={node.path} type="button" tabIndex={0} onClick={() => onGo(node)} onFocus={(e) => { const r = e.currentTarget.getBoundingClientRect(); if (e.currentTarget.matches(":focus-visible")) onOver({ node, x: r.x + r.width / 2, y: r.y }); }} onBlur={() => onOver(null)}
              className={`drawn w-max rounded-[0.7rem] bg-cave py-[0.2rem] text-center ${room > 40 ? "px-[0.65rem]" : "px-[0.4rem]"}`} style={{ left: x, top: y, maxWidth: Math.max(116, Math.min(300, wide - 10)) }}>
              <span className={`flex items-center justify-center gap-[0.35rem] ${node.kind === "folder" ? "font-semibold" : ""} ${room > 74 ? "text-name" : room > 40 ? "" : "text-note"}`}>{node.tasks.length ? <Icon name="ant" className="text-hot" /> : null}<span className="truncate">{plain(node)}</span>{isGrown(node) && room > 40 ? <Icon name="grew" /> : null}</span>
              {room > 72 ? <span className={`two text-note ${node.about ? "text-soft" : "text-faint"}`}>{node.about ?? "ninguém escreveu"}</span> : null}
            </button>
          ))}
        </div>
      </div>
      <p className="part flex min-h-[2.8rem] shrink-0 flex-wrap items-center justify-center gap-x-[1.2rem] gap-y-[0.2rem] whitespace-nowrap py-[0.4rem] border-t border-rule bg-cave text-note">
        {["há meses parado", "há semanas", "mudou na semana", "mudou muito"].map((name, i) => <span key={name} className="flex items-center gap-[0.5rem]"><i className="block size-[1.05em] rounded-[0.35em] border border-edge" style={{ background: HEATS[look.mode][i] }} />{name}</span>)}
        <span className="flex items-center gap-[0.5rem]"><i className="block size-[1.05em] rounded-[0.35em] border-2 border-dashed border-line" />grande demais</span>
      </p>
    </div>
  );
}

// ---------------------------------------------------------------- 3. the list
export function ListView({ at, opened, marked, onGo }: { at: Folder; opened: string | null; marked: Set<string>; onGo: (node: Node) => void }) {
  const box = useRef<HTMLDivElement>(null), [most, setMost] = useState(9), way = [...wayTo(at), at];
  useLayoutEffect(() => {
    const el = box.current!, look = new ResizeObserver(() => { const row = parseFloat(getComputedStyle(document.documentElement).fontSize) * 4.1; setMost(Math.max(3, Math.floor(el.clientHeight / row))); });
    look.observe(el);
    return () => look.disconnect();
  }, []);
  const rows = useMemo(() => rowsOf(at, most), [at, most]), largest = Math.max(1, ...rows.map((n) => n.lines));
  return (
    <section aria-label="Pastas e arquivos" className="part flex h-full flex-col border-l border-frame bg-cave px-[1.2rem] pb-[0.8rem] pt-[0.7rem]">
      {way.map((f, i) => {
        const last = i === way.length - 1;
        return (
          <button key={f.path} type="button" onClick={() => onGo(way[Math.max(0, last ? i - 1 : i)])} disabled={!i && last} aria-expanded className={`flex shrink-0 items-center gap-[0.7rem] rounded-control py-[0.4rem] pr-[0.6rem] text-left enabled:hover:bg-wash ${last ? "" : "text-soft"}`} style={{ paddingLeft: `${0.6 + i * 1.1}rem` }}>
            <Icon name={i ? "caret" : "nest"} /><span className={last ? "shrink-0 text-name font-semibold" : "shrink-0"}>{f.name}</span>{f.about ? <span className="min-w-0 flex-1 truncate text-note text-soft">{f.about}</span> : <span className="flex-1" />}
            {last ? <span className="shrink-0 text-note text-soft">{countOf(f)}</span> : null}
          </button>
        );
      })}
      <div ref={box} className="mt-[0.3rem] min-h-0 flex-1 overflow-hidden" style={{ paddingLeft: `${way.length * 1.1}rem` }}>
        <ul key={at.path} className="rows">
          {rows.map((n, i) => (
            <li key={n.path} style={{ animationDelay: `${i * 18}ms` }}>
              <button type="button" onClick={() => onGo(n)} aria-pressed={n.path === opened} className={`flex h-[4.1rem] w-full items-center gap-[0.9rem] rounded-control border-t border-hair px-[0.7rem] text-left hover:bg-wash aria-pressed:bg-chosen ${marked.has(n.path) ? "bg-chosen" : ""}`}>
                <Mark node={n} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-[0.6rem]"><span className={`truncate ${n.kind === "folder" ? "font-semibold" : ""}`}>{plain(n)}</span>{grewOf(n) ? <span className="flex shrink-0 items-center gap-[0.35rem] text-note text-soft"><Icon name="grew" />{grewOf(n)}</span> : null}</span>
                  {n.tasks.length ? <TaskLine task={n.tasks[0]} className="text-note" /> : <span className={`block truncate text-note ${n.about ? "text-soft" : "text-faint"}`}>{n.about ?? "ninguém escreveu"}</span>}
                </span>
                <span className="w-[8.5rem] shrink-0" title={linesOf(n)}>
                  <span className="block h-[0.42rem] rounded-full bg-hair"><i className={`block h-full rounded-full ${n.tasks.length ? "bg-hot" : "bg-soft"}`} style={{ width: `${Math.max(3, (n.lines / largest) * 100)}%` }} /></span>
                  <span className="mt-[0.3rem] block text-right text-note text-soft">{n.week ? (heatOf(n) === 3 ? "mudou muito" : "nesta semana") : whenOf(n.days)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
