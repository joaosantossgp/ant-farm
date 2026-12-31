import { Icon, type IconName } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import { oneClick } from "@/lib/acts";
import type { Board, Land } from "@/lib/bridge";
import { tellsOf, type partOf } from "@/lib/farm";
import { agoOf, endsOf, underOf, whyOf, WORKS } from "@/lib/projects";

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
/** What is next in a project, in its order, what cannot begin yet and why, and how the last queue ended. */
export function Queue({ land, board, now, onTask, onFirst }: { land: Land; board: Board | null; now: Date; onTask: OnTask; /** null: nothing can be put in order now. */ onFirst: OnTask | null }) {
  const ends = board ? endsOf(land, board, now) : [];
  const foot = ends.length ? <div className="mt-[0.6rem] border-t border-rule pt-[0.6rem] text-note text-soft">{ends.map((end, place) => <p key={end} title={underOf(end, place ? board?.last_run?.original : null)} className="mt-[0.3rem] line-clamp-3 wrap-anywhere first:mt-0">{end}</p>)}</div> : null;
  if (!board || land.queued === null) return <Sheet title="Fila" icon="leaf"><Empty>A fila ainda não foi lida</Empty>{foot}</Sheet>;
  const can = board.next.filter(({ why }) => why === null), cannot = board.next.filter(({ why }) => why !== null), alone = land.driver === "none";
  return (
    <Sheet title="Fila" icon="leaf" walks beside={can.length ? `${can.length} ${alone ? (can.length === 1 ? "anotada" : "anotadas") : `${can.length === 1 ? "pode" : "podem"} começar`}` : ""}>
      {alone && can.length ? <p className="mb-[0.4rem] text-note text-soft">Aqui ninguém começa tarefas sozinho ainda</p> : null}
      {can.map((task, place) => <Item key={task.issue} icon="leaf" title={task.title} original={task.original} beside={place || alone ? "" : "é a próxima"} onFirst={place && onFirst ? () => onFirst(task.issue) : undefined} onOpen={() => onTask(task.issue)} />)}
      {can.length ? null : <Empty>Nada na fila</Empty>}
      {cannot.length ? <h3 className="mt-[0.6rem] text-note text-soft">Não podem começar ainda</h3> : null}
      {cannot.map((task) => <Item key={task.issue} icon="minus" title={task.title} original={task.original} beside="" note={whyOf(task.why!)} onOpen={() => onTask(task.issue)} />)}
      {foot}
    </Sheet>
  );
}

const SHOWN = 30, ICON = { waits: "bell", failed: "alert", runs: "ant", called: "leaf", queued: "leaf", done: "check" } as const;
/** What is in one part: who is there now, the ones that need the person first, and what was let in. */
export function PartPanel({ part: { name, delivered, here, done, behind, reading }, driver, now, onTask, onStructure }: { part: ReturnType<typeof partOf>; driver: Land["driver"]; now: Date; onTask: OnTask; onStructure?: () => void }) {
  const shown = done?.slice(0, SHOWN) ?? [];
  const foot = onStructure ? (
    <div className="shrink-0 border-t border-rule px-panel py-[0.5rem]">
      <button type="button" onClick={onStructure} className="flex min-h-[max(24px,2.2rem)] items-center gap-[0.5rem] text-hot underline underline-offset-[3px]">
        <Icon name="rows" />Ver pastas e arquivos
      </button>
    </div>
  ) : undefined;
  return (
    <Sheet title={name} icon="nest" walks beside={delivered === null ? "" : `${delivered} ${delivered === 1 ? "entrega" : "entregas"}`} foot={foot}>
      {here.map((leaf) => <Item key={leaf.id} icon={leaf.state === "runs" && leaf.work ? WORKS[leaf.work].icon : ICON[leaf.state]} title={leaf.title} original={leaf.original} beside={tellsOf(leaf)} onOpen={() => onTask(leaf.id)} />)}
      {here.length && shown.length ? <hr className="my-[0.4rem] border-rule" /> : null}
      {shown.map((task) => <Item key={task.issue} icon="check" title={task.title} original={task.original} beside={agoOf(task.at, now)} onOpen={() => onTask(task.issue)} />)}
      {shown.length ? null : delivered === null ? <Empty>{reading ? "Lendo o que já foi entregue aqui" : "O que já foi entregue aqui não foi lido"}</Empty> : !done ? <Empty>A lista de entregas não foi lida</Empty> : delivered ? <Empty>O que já entrou aqui não está na lista de entregas</Empty> : here.length ? null : <Empty>Nada aqui ainda</Empty>}
      {shown.length && (shown.length < done!.length || shown.length < (delivered ?? 0)) ? <p className="mt-[0.4rem] text-note text-soft">{`Das entregas, só as ${driver === "none" ? "mais recentes do GitHub" : `${shown.length < done!.length ? `${SHOWN} últimas ` : ""}que o executor registrou`}`}</p> : null}
      {behind ? <p className="mt-[0.4rem] text-note text-soft">O GitHub tem entregas mais novas, que este computador ainda não baixou</p> : null}
    </Sheet>
  );
}
