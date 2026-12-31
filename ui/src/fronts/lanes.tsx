/** "Esteira": a lane for each front, and its tasks go from left to right until they are in. */
import { Icon } from "@/components/Icon";

import { factsOf, type Task } from "./data";
import { Blocks, CLOSED, Detail, Left, SIGNS, type Shown } from "./parts";

const COLUMNS = ["Falta", "Andando", "Com você", "Entrou"];
const EDGE = { waits: "border-need", failed: "border-bad", runs: "border-hot/65", queued: "border-rule", done: "border-rule" };
function Chip({ task, note }: { task: Task; note?: string }) {
  const { icon, look } = SIGNS[task.state];
  return <span title={task.title} className={`grid grid-cols-[1.5rem_minmax(0,1fr)] items-center rounded-control border bg-cave px-[0.6rem] py-[0.25rem] ${EDGE[task.state]}`}><Icon name={icon} className={look} /><span className="truncate">{task.title}</span>{note ? <small className={`col-start-2 truncate text-note ${look}`}>{note}</small> : null}</span>;
}
const Rest = ({ count }: { count: number }) => (count > 0 ? <small className="pl-[0.6rem] text-note text-soft">mais {count}</small> : null);

export function Lanes({ fronts, open, onOpen, loose }: Shown) {
  const chosen = fronts.find(({ id }) => id === open), cols = "grid grid-cols-[minmax(14rem,1.25fr)_repeat(4,minmax(0,1fr))] gap-x-[0.8rem]";
  return (
    <div className="flex h-full min-h-0 gap-[0.9rem] p-screen">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className={`${cols} shrink-0 px-[0.8rem] pb-[0.4rem] text-soft`}><span>Frente</span>{COLUMNS.map((name) => <span key={name}>{name}</span>)}</div>
        <div className="grid min-h-0 flex-1 auto-rows-fr gap-[0.5rem]">
          {fronts.map((front) => {
            const facts = factsOf(front), { next, runs, waits, failed, came, stuck } = facts, asks = [...waits, ...failed];
            return (
              <button key={front.id} type="button" aria-expanded={open === front.id} onClick={() => onOpen(open === front.id ? null : front.id)} className={`${cols} min-h-0 items-center overflow-hidden rounded-panel border bg-ground px-[0.8rem] py-[0.4rem] text-left hover:border-line ${open === front.id ? "border-hot" : "border-rule"}`}>
                <span className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-[0.3rem]"><span className="flex items-baseline justify-between gap-[0.5rem]"><b className="truncate font-semibold">{front.name}</b><Left {...facts} /></span><small className="truncate text-note text-soft" title={front.gain}>{front.gain}</small><Blocks front={front} className="h-[0.4rem]" /></span>
                <span className="grid min-w-0 gap-[0.25rem]">{next[0] ? <Chip task={next[0]} note={next[0].after ? `espera a vez em ${next[0].part}` : undefined} /> : <span className="text-faint">Nada</span>}<Rest count={next.length - 1} /></span>
                <span className="grid min-w-0 gap-[0.25rem]">{runs[0] ? <Chip task={runs[0]} note={`${runs[0].minutes} min`} /> : <span className="text-faint">{facts.closed ? "" : stuck && !stuck.bad && front.still ? stuck.says : "Ninguém"}</span>}<Rest count={runs.length - 1} /></span>
                <span className="grid min-w-0 gap-[0.25rem]">{asks[0] ? <Chip task={asks[0]} note={asks[0].why} /> : <span className={facts.closed ? "text-soft" : "text-faint"}>{facts.closed ? CLOSED : "Nada"}</span>}<Rest count={asks.length - 1} /></span>
                <span className="grid min-w-0 gap-[0.25rem]">{came[0] ? <Chip task={came[0]} /> : null}<Rest count={came.length - 1} /></span>
              </button>
            );
          })}
        </div>
        {loose ? <div className="mt-[0.6rem] shrink-0 rounded-panel border border-frame bg-cave px-panel py-[0.5rem]">{loose}</div> : null}
      </div>
      {chosen ? <div className="flex w-[27rem] shrink-0 flex-col"><Detail key={chosen.id} front={chosen} onClose={() => onOpen(null)} /></div> : null}
    </div>
  );
}
