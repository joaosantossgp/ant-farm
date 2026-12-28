import { useLayoutEffect, useRef, type ReactNode } from "react";

import { Icon, type IconName } from "@/components/Icon";
import { Bar, BarButton } from "@/components/OutlineButton";
import { useFocusKept } from "@/components/useFocusBack";
import { oneClick } from "@/lib/acts";
import type { Board, Land, Lands } from "@/lib/bridge";
import { saysOf, type partOf } from "@/lib/farm";
import { agoOf, endsOf, percentOf, underOf, whyOf, WORKS } from "@/lib/projects";

import { Ideas } from "./Ideas";
import { renewsOf, Room } from "./Limits";

export type PanelName = "tasks" | "queue" | "delivered" | "ideas" | "limit" | "part";

const BUTTONS: { name: Exclude<PanelName, "part">; words: string; icon: IconName }[] = [
  { name: "tasks", words: "Tarefas", icon: "rows" }, { name: "queue", words: "Fila", icon: "leaf" }, { name: "delivered", words: "Entregas", icon: "history" }, { name: "ideas", words: "Ideias", icon: "thought" }, { name: "limit", words: "Limite", icon: "coins" },
];

export function Panel({ title, beside = "", children }: { title: string; beside?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="part scroll-thin max-h-[min(34rem,60vh)] w-[26rem] overflow-y-auto rounded-panel border border-frame bg-cave p-panel shadow-panel transition-[opacity,translate] starting:translate-y-[8px] starting:opacity-0">
      <h2 className="mb-[0.45rem] flex items-baseline justify-between gap-[0.8rem] text-name font-semibold">{title}<small className="text-note font-normal text-soft">{beside}</small></h2>
      {children}
    </section>
  );
}
export const Empty = ({ children }: { children: string }) => <p className="py-[0.8rem] text-soft">{children}</p>;

/** `look`: the color of its sign. `original`: the title of its issue, when `title` is another. `onFirst`: its sign is a button of its own, which puts the task first. */
export function Item({ icon, look = "text-soft", title, original, beside, note, onFirst, onOpen }: { icon: IconName; look?: string; title: string; original?: string | null; beside: string; note?: string; onFirst?: () => void; onOpen: () => void }) {
  if (onFirst) return (
    <div className="grid grid-cols-[1.8rem_minmax(0,1fr)] items-center">
      <button type="button" aria-label={`Pôr em primeiro: ${title}`} title="Pôr em primeiro" onClick={oneClick(onFirst)} className="grid h-[max(24px,1.8rem)] w-[max(24px,1.8rem)] -translate-x-[0.25rem] place-items-center rounded-control text-soft hover:bg-wash hover:text-hot"><Icon name={icon} /></button>
      <button type="button" onClick={onOpen} className="group grid min-h-[max(32px,calc(2rem+0.5rem*var(--air)))] grid-cols-[minmax(0,1fr)_auto] items-center text-left -outline-offset-2!"><span className="truncate group-hover:text-hot" title={underOf(title, original)}>{title}</span><small className="pl-[0.8rem] text-note text-soft">{beside}</small></button>
    </div>
  );
  return (
    <button type="button" onClick={onOpen} className="group grid min-h-[max(32px,calc(2rem+0.5rem*var(--air)))] w-full grid-cols-[1.8rem_minmax(0,1fr)_auto] items-center text-left -outline-offset-2!">
      <Icon name={icon} className={look} />
      <span className="truncate group-hover:text-hot" title={underOf(title, original)}>{title}</span>
      <small className="pl-[0.8rem] text-note text-soft">{beside}</small>
      {note ? <small className="col-span-2 col-start-2 truncate text-note text-soft" title={note}>{note}</small> : null}
    </button>
  );
}

type OnTask = (issue: number) => void;
function Queue({ land, board, now, onTask, onFirst }: { land: Land; board: Board | null; now: Date; onTask: OnTask; onFirst: OnTask | null }) {
  const ends = board ? endsOf(land, board, now) : [];
  const foot = ends.length ? <div className="mt-[0.6rem] border-t border-rule pt-[0.6rem] text-note text-soft">{ends.map((end) => <p key={end} title={end} className="mt-[0.3rem] line-clamp-3 wrap-anywhere first:mt-0">{end}</p>)}</div> : null;
  if (!board || land.queued === null) return <Panel title="Fila"><Empty>A fila ainda não foi lida</Empty>{foot}</Panel>;
  const can = board.next.filter(({ why }) => why === null), cannot = board.next.filter(({ why }) => why !== null), alone = land.driver === "none";
  return (
    <Panel title="Fila" beside={can.length ? `${can.length} ${alone ? (can.length === 1 ? "anotada" : "anotadas") : `${can.length === 1 ? "pode" : "podem"} começar`}` : ""}>
      {alone && can.length ? <p className="mb-[0.4rem] text-note text-soft">Aqui ninguém começa tarefas sozinho ainda</p> : null}
      {can.map((task, place) => <Item key={task.issue} icon="leaf" title={task.title} original={task.original}beside={place || alone ? "" : "é a próxima"} onFirst={place && onFirst ? () => onFirst(task.issue) : undefined} onOpen={() => onTask(task.issue)} />)}
      {can.length ? null : <Empty>Nada na fila</Empty>}
      {cannot.length ? <h3 className="mt-[0.6rem] text-note text-soft">Não podem começar ainda</h3> : null}
      {cannot.map((task) => <Item key={task.issue} icon="minus" title={task.title} original={task.original}beside="" note={whyOf(task.why!)} onOpen={() => onTask(task.issue)} />)}
      {foot}
    </Panel>
  );
}

const SHOWN = 30, ICON = { waits: "bell", failed: "alert", runs: "ant", called: "leaf", queued: "leaf", done: "check" } as const;
/** What is in one part: who is there now, the ones that need the person first, and what was let in. */
function PartPanel({ part: { name, delivered, here, done, behind }, driver, now, onTask }: { part: ReturnType<typeof partOf>; driver: Land["driver"]; now: Date; onTask: OnTask }) {
  const shown = done?.slice(0, SHOWN) ?? [];
  return (
    <Panel title={name} beside={delivered === null ? "" : `${delivered} ${delivered === 1 ? "entrega" : "entregas"}`}>
      {here.map((leaf) => <Item key={leaf.id} icon={leaf.state === "runs" && leaf.work ? WORKS[leaf.work].icon : ICON[leaf.state]} title={leaf.title} original={leaf.original}beside={saysOf(leaf)} onOpen={() => onTask(leaf.id)} />)}
      {here.length && shown.length ? <hr className="my-[0.4rem] border-rule" /> : null}
      {shown.map((task) => <Item key={task.issue} icon="check" title={task.title} original={task.original}beside={agoOf(task.at, now)} onOpen={() => onTask(task.issue)} />)}
      {shown.length ? null : delivered === null ? <Empty>O que já foi entregue aqui não foi lido</Empty> : !done ? <Empty>A lista de entregas não foi lida</Empty> : delivered ? <Empty>O que já entrou aqui não está na lista de entregas</Empty> : here.length ? null : <Empty>Nada aqui ainda</Empty>}
      {shown.length && (shown.length < done!.length || shown.length < (delivered ?? 0)) ? <p className="mt-[0.4rem] text-note text-soft">{`Das entregas, só as ${driver === "none" ? "mais recentes do GitHub" : `${shown.length < done!.length ? `${SHOWN} últimas ` : ""}que o executor registrou`}`}</p> : null}
      {behind ? <p className="mt-[0.4rem] text-note text-soft">O GitHub tem entregas mais novas, que este computador ainda não baixou</p> : null}
    </Panel>
  );
}
function Delivered({ board, now, onTask }: { board: Board | null; now: Date; onTask: OnTask }) {
  const list = board?.delivered;
  if (!list) return <Panel title="Entregas"><Empty>As entregas não foram lidas</Empty></Panel>;
  return (
    <Panel title="Entregas" beside={list.length > SHOWN ? `as últimas ${SHOWN} de ${list.length}` : ""}>
      {list.slice(0, SHOWN).map((task) => <Item key={task.issue} icon="check" title={task.title} original={task.original}beside={agoOf(task.at, now)} onOpen={() => onTask(task.issue)} />)}
      {list.length ? null : <Empty>Nada entregue ainda</Empty>}
    </Panel>
  );
}

function Limit({ land, limit, now }: { land: Land; limit: Lands["limit"]; now: Date }) {
  const { five_hour: short, seven_day: week } = limit, own = land.spent.week_share;
  // Each window can be read apart: the age is of the oldest figure shown, as in the header
  const live = [short, week].flatMap((fit) => (fit && !fit.over ? fit.at : [])).sort((a, b) => Date.parse(a) - Date.parse(b));
  const at = live[0] ?? week?.at ?? short?.at, beside = at ? `lido ${agoOf(at, now)}` : "";
  const foot = <><Room limit={limit} />{short && !short.over ? <p className="mt-[0.6rem] text-soft">{`Do limite de 5 horas, ${percentOf(short.share)} usado, ${renewsOf(short, now)}`}</p> : null}</>;
  if (!week || week.over) return <Panel title="Limite da semana" beside={beside}>{foot}</Panel>;
  const mine = own === null ? null : Math.min(own, week.share), rest = week.share - (mine ?? 0);
  const row = (mark: string, name: string, share: number | null) => (
    <p className="flex min-h-[2.2rem] items-center gap-[0.7rem]"><i className={`h-[0.8rem] w-[0.8rem] rounded-full border border-edge ${mark}`} /><span className="min-w-0 flex-1 truncate">{name}</span><span className="text-soft tabular-nums">{share === null ? "não medido" : percentOf(share)}</span></p>
  );
  return (
    <Panel title="Limite da semana" beside={beside}>
      <div aria-hidden="true" className="mb-[0.5rem] mt-[0.2rem] flex h-[10px] overflow-hidden rounded-full border border-edge">
        <i className="bg-hot" style={{ width: `${(mine ?? 0) * 100}%` }} /><i className="bg-faint" style={{ width: `${rest * 100}%` }} />
      </div>
      {row("bg-hot", mine === null ? land.name : `${land.name}, cerca de`, mine)}
      {row("bg-faint", mine === null ? "Usado por todos" : "Os outros", rest)}
      {row("", "Livre", Math.max(0, 1 - week.share))}
      <p className="text-note text-soft">{renewsOf(week, now)}</p>
      <hr className="my-[0.6rem] border-rule" />
      {foot}
    </Panel>
  );
}

type Props = {
  /** The panel of a part goes to the left, for its chamber is seen from near beside it. */
  aside: boolean;
  /** What the card takes at the right. */
  right: number;
  land: Land;
  board: Board | null;
  limit: Lands["limit"];
  now: Date;
  /** Whose panel is open, with `open` at "part". */
  part: ReturnType<typeof partOf> | null;
  open: PanelName | null;
  onOpen: (name: PanelName | null) => void;
  onTask: OnTask;
  /** null: nothing can be put in order now. */
  onFirst: OnTask | null;
  onSearch: () => void;
};

/** What there is to see in a project, at the foot of its nest, and the panel that each button opens over it. The one of all the
 * tasks is `AllTasks`: it is larger, and stays beside the nest. */
export function NestBar({ aside, right, land, board, limit, now, part, open, onOpen, onTask, onFirst, onSearch }: Props) {
  const holder = useRef<HTMLDivElement>(null), panel = useRef<HTMLDivElement>(null);
  useFocusKept(holder);
  useLayoutEffect(() => { // over its button, and that of a part beside its name, under it if there is room, or at the left
    const button = holder.current?.querySelector<HTMLElement>('[aria-expanded="true"]'), name = document.querySelector(".scene-name [aria-expanded=true]")?.getBoundingClientRect(), el = panel.current;
    if (button && el) el.style.left = `${button.offsetLeft + button.offsetWidth / 2}px`;
    if (!el || !part) return;
    const at = holder.current!.getBoundingClientRect(), { offsetWidth: w, offsetHeight: h } = el, put = (x: number, foot: number) => Object.assign(el.style, { left: `${x - at.left}px`, bottom: `${at.bottom - foot}px` });
    if (aside) return void put(18 + w / 2, Math.min(76 + h, at.top - 8));
    if (name) put(Math.max(w / 2 + 12, Math.min(innerWidth - right - w / 2 - 12, (name.left + name.right) / 2)), name.bottom + 8 + h < at.top - 8 ? name.bottom + 8 + h : name.top - 8 - h > 64 ? name.top - 8 : at.top - 8);
  });
  return (
    <div ref={holder} tabIndex={-1} className="outline-none! absolute bottom-[8px] left-1/2 z-10 -translate-x-1/2">
      {open ? (
        <div key={open} ref={panel} className="absolute bottom-[calc(100%+8px)] -translate-x-1/2">
          {open === "tasks" ? null : open === "part" ? part && <PartPanel part={part} driver={land.driver} now={now} onTask={onTask} /> : open === "queue" ? <Queue land={land} board={board} now={now} onTask={onTask} onFirst={onFirst} /> : open === "delivered" ? <Delivered board={board} now={now} onTask={onTask} /> : open === "ideas" ? <Ideas land={land} now={now} onTask={onTask} onClose={() => onOpen(null)} /> : <Limit land={land} limit={limit} now={now} />}
        </div>
      ) : null}
      <Bar label="O que dá para ver aqui">
        {BUTTONS.filter(({ name }) => name !== "limit" || land.driver !== "none").map(({ name, words, icon }) => <BarButton key={name} icon={icon} aria-expanded={open === name} onClick={() => onOpen(open === name ? null : name)}>{words}{name === "queue" && land.queued ? <b className="font-semibold tabular-nums">{land.queued}</b> : null}</BarButton>)}
        <BarButton icon="search" hotkey="/" onClick={onSearch}>Procurar</BarButton>
      </Bar>
    </div>
  );
}
