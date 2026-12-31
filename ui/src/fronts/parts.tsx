/** What the three ways share: the bar in blocks, one task, and what a front holds when it is opened. */
import type { ReactNode } from "react";

import { Icon, type IconName } from "@/components/Icon";
import { InSheet, Sheet } from "@/components/Sheet";

import { factsOf, LOOSE, titleOf, type Facts, type Front, type State, type Task } from "./data";

export const SIGNS: Record<State, { icon: IconName; look: string; name: string }> = {
  waits: { icon: "bell", look: "text-need", name: "espera você" }, failed: { icon: "alert", look: "text-bad", name: "parou" }, runs: { icon: "ant", look: "text-hot", name: "rodando" },
  done: { icon: "check", look: "text-soft", name: "entrou" }, queued: { icon: "leaf", look: "text-soft", name: "falta" },
};
const BLOCK: Record<State, string> = { done: "bg-line", waits: "bg-need", failed: "bg-bad", runs: "bg-hot", queued: "border border-frame" }, ORDER: State[] = ["done", "runs", "waits", "failed", "queued"];
export type Shown = { fronts: Front[]; /** The front that is open. */ open: string | null; onOpen: (id: string | null) => void; mode: "dark" | "light"; loose: ReactNode };

/** One block for each task: whole when it came in, colored when it moves or waits, empty when it is to come. */
export function Blocks({ front, className = "h-[0.55rem]" }: { front: Front; className?: string }) {
  const { came, total } = factsOf(front);
  return (
    <span role="img" aria-label={`${came.length} de ${total} entraram`} className={`flex gap-[3px] ${className}`}>
      {[...front.tasks].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state)).map((task) => <i key={task.id} title={`${task.title}: ${SIGNS[task.state].name}`} className={`min-w-0 flex-1 rounded-[2px] ${BLOCK[task.state]}`} />)}
    </span>
  );
}
export const Left = ({ came, total, closed }: Facts) => <span className="whitespace-nowrap tabular-nums text-soft">{closed ? "tudo entrou" : <><b className="font-semibold text-line">{came.length}</b> de {total}</>}</span>;

export function Says({ icon, look = "text-soft", strong = false, end, children }: { icon: IconName; look?: string; strong?: boolean; end?: string; children: string }) {
  return <span className={`flex min-w-0 items-center gap-[0.5rem] ${strong ? `font-semibold ${look}` : ""}`}><Icon name={icon} className={`shrink-0 ${look}`} /><span className="min-w-0 flex-1 truncate" title={children}>{children}</span>{end ? <small className="text-note font-normal text-soft tabular-nums">{end}</small> : null}</span>;
}
const more = (all: Task[]) => (all.length > 1 ? `mais ${all.length - 1}` : undefined);
export const waitsLine = ({ waits }: Facts) => (waits.length ? <Says icon="bell" look="text-need" strong end={more(waits)}>{waits[0].why!}</Says> : null);
export const runsLine = ({ runs }: Facts) => (runs.length ? <Says icon="ant" look="text-hot" end={more(runs) ?? `${runs[0].minutes} min`}>{runs[0].title}</Says> : null);
export const stuckLine = ({ stuck }: Facts) => (stuck ? <Says icon={stuck.bad ? "alert" : "history"} look={stuck.bad ? "text-bad" : "text-soft"} strong={stuck.bad}>{stuck.says}</Says> : null);
export const CLOSED = "Nada aberto. Falta alguma coisa?";

function Row({ task }: { task: Task }) {
  const { icon, look } = SIGNS[task.state], note = task.why ?? (task.after ? `Espera “${titleOf(task.after)}”: as duas mexem em ${task.part}` : null);
  return (
    <li className="grid grid-cols-[1.6rem_minmax(0,1fr)_auto] items-center py-[calc(0.32rem*var(--air))]">
      <Icon name={icon} className={look} /><span className="truncate" title={task.title}>{task.title}</span><small className="pl-[0.6rem] text-note text-soft">{task.minutes ? `${task.minutes} min` : task.part}</small>
      {note ? <small className={`col-span-2 col-start-2 text-note ${task.why ? look : "text-soft"}`}>{note}</small> : null}
    </li>
  );
}
/** What a click on a front opens, the same in the three ways. */
export function Detail({ front, onClose }: { front: Front; onClose: () => void }) {
  const facts = factsOf(front), groups: [string, Task[]][] = [["Com você", [...facts.waits, ...facts.failed]], ["Andando", facts.runs], ["Falta", facts.next], ["Já entrou", facts.came]];
  return (
    <InSheet.Provider value={{ on: true, deep: false, takes: true, onBack: onClose, onClose }}>
      <Sheet title={front.name} icon="leaf" beside={facts.closed ? "tudo entrou" : `${facts.came.length} de ${facts.total}`} top={<div className="grid gap-[0.6rem] px-panel pt-panel"><p>{front.gain}</p><Blocks front={front} /></div>}>
        {facts.closed ? <p className="mb-[0.6rem] text-soft">{CLOSED} O app não fecha a frente sozinho: quem diz que acabou é você.</p> : null}
        {groups.map(([name, tasks]) => (tasks.length ? <section key={name} className="not-first:mt-[0.7rem]"><h3 className="text-note text-soft">{name}</h3><ul>{tasks.map((task) => <Row key={task.id} task={task} />)}</ul></section> : null))}
      </Sheet>
    </InSheet.Provider>
  );
}
/** A task in no front: the program proposes, and the person corrects. */
export function Loose({ fronts, onPut }: { fronts: Front[]; onPut: (into: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-x-[0.7rem] gap-y-[0.2rem]">
      <span className="flex min-w-0 items-center gap-[0.5rem]"><Icon name="leaf" className="shrink-0 text-soft" /><span className="truncate"><span className="text-soft">Sem frente: </span>{LOOSE.task.title}</span></span>
      <button type="button" onClick={() => onPut(LOOSE.into)} className="min-h-[26px] text-hot underline underline-offset-[3px]">{`Pôr em ${fronts.find(({ id }) => id === LOOSE.into)!.name}`}</button>
      <select aria-label="Pôr em outra frente" value="" onChange={(event) => onPut(event.target.value)} className="h-[26px] w-[6.4rem] rounded-control border border-edge bg-cave px-[0.3rem]"><option value="" disabled>Em outra</option>{fronts.filter(({ id }) => id !== LOOSE.into).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select>
    </div>
  );
}
