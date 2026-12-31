import { useEffect, useState, type ReactNode } from "react";

import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import { callBridge, type Land, type Management as Answer } from "@/lib/bridge";
import {
  gapsOf, INITIAL_SORT, linesOf, monthsOf, monthsSummaryOf, nextSort, tasksOf, tasksSummaryOf,
  type Day, type Line, type MonthRow, type Part, type TaskColumn, type TaskRow, type TaskSort,
} from "@/lib/management";
import { agoOf, underOf } from "@/lib/projects";

/** One thin bar for each day, with its figure under it. One that was not read is a broken outline with "?". The details say the same in words. */
function Days({ days }: { days: Day[] }) {
  const most = Math.max(1, ...days.map(({ count }) => count ?? 0));
  return (
    <span aria-hidden="true" className="mt-[0.3rem] flex justify-between">
      {days.map(({ day, count }) => (
        <span key={day} title={`${day}: ${count ?? "não lido"}`} className="grid w-[1.8rem] justify-items-center text-note text-soft tabular-nums">
          <span className="flex h-[2.2rem] items-end">{count === null ? <i className="h-full w-[0.6rem] border border-dashed border-edge" /> : <i className="min-h-px w-[0.6rem] bg-line" style={{ height: `${(count / most) * 100}%` }} />}</span>
          {count ?? "?"}
        </span>
      ))}
    </span>
  );
}

const SHADES = ["bg-line", "bg-faint", "bg-frame", "bg-rule"];
function Parts({ parts }: { parts: Part[] }) {
  return (
    <>
      <span aria-hidden="true" className="flex h-[10px] gap-[2px] overflow-hidden rounded-full border border-edge">{parts.map(({ share }, place) => <i key={place} className={SHADES[place]} style={{ flex: `${share} 0 0` }} />)}</span>
      <span className="mt-[0.3rem] flex flex-wrap gap-x-[1.2rem]">
        {parts.map(({ name, says }, place) => <span key={place} className="flex items-center gap-[0.45rem]"><i aria-hidden="true" className={`h-[0.8rem] w-[0.8rem] rounded-full border border-edge ${SHADES[place]}`} />{name}, <span className="text-soft">{says}</span></span>)}
      </span>
    </>
  );
}

function Section({ name, says, note, known, open, onOpen, head, children }: {
  name: string; says: string; note: string; known: boolean; open: boolean; onOpen: () => void; head?: ReactNode; children: ReactNode;
}) {
  return (
    <div className="not-first:border-t not-first:border-rule">
      <button type="button" aria-expanded={open} onClick={onOpen} className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-[0.8rem] px-panel py-[calc(0.3rem+0.25rem*var(--air))] text-left -outline-offset-2! hover:bg-wash">
        <span className="min-w-0">
          <span className="block text-note text-soft">{name}</span>
          {says ? <span className={`block ${known ? "font-semibold" : "text-soft"}`}>{says}</span> : null}
          {note ? <span className="block text-note text-soft">{note}</span> : null}
          {head}
        </span>
        <Icon name="caret" className={`text-soft ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? children : null}
    </div>
  );
}

function Row({ line: { name, says, note, known, details, days, parts }, open, onOpen }: { line: Line; open: boolean; onOpen: () => void }) {
  return (
    <Section name={name} says={says} note={note} known={known} open={open} onOpen={onOpen} head={<>{days ? <Days days={days} /> : null}{parts ? <Parts parts={parts} /> : null}</>}>
      <ul className="select-text px-panel pb-[0.6rem] text-note text-soft">{details.map((detail, place) => <li key={place}>{detail}</li>)}</ul>
    </Section>
  );
}

const COLUMNS: { by: TaskColumn; name: string; title?: string; right?: boolean }[] = [
  { by: "title", name: "Tarefa" },
  { by: "minutes", name: "Tempo", right: true },
  { by: "share", name: "5 h", title: "Parte do limite de 5 horas", right: true },
  { by: "rework", name: "Correção", title: "Correção ou mais de um começo", right: true },
];

export function TaskList({ tasks, known, sort, onSort, onTask }: { tasks: TaskRow[]; known: boolean; sort: TaskSort; onSort: (by: TaskColumn) => void; onTask: (issue: number) => void }) {
  if (!tasks.length) return <p className="px-panel pb-[0.6rem] text-note text-soft">{known ? "Nenhuma tarefa pronta nos últimos 30 dias" : "Não lido"}</p>;
  return (
    <div className="scroll-thin max-h-[20rem] overflow-y-auto px-panel pb-[0.6rem]">
      <table className="w-full border-collapse text-note">
        <thead className="sticky top-0 bg-cave">
          <tr>
            {COLUMNS.map(({ by, name, title, right }) => (
              <th key={by} scope="col" aria-sort={sort.by === by ? (sort.dir === "asc" ? "ascending" : "descending") : undefined} className={`py-[0.2rem] ${right ? "pl-[0.5rem] text-right" : "text-left"}`}>
                <button type="button" title={title} onClick={() => onSort(by)} className={`inline-flex min-h-[24px] min-w-[24px] items-center gap-[0.2rem] whitespace-nowrap font-normal text-soft hover:text-line ${right ? "justify-end" : ""}`}>
                  {name}
                  {sort.by === by ? <Icon name="caret" className={sort.dir === "asc" ? "rotate-180" : ""} /> : null}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tasks.map((task) => (
            <tr key={task.issue} onClick={() => onTask(task.issue)} className="cursor-pointer border-t border-hair hover:bg-wash">
              <td className="w-full max-w-0 py-[0.2rem]">
                <button type="button" onClick={(event) => { event.stopPropagation(); onTask(task.issue); }} title={underOf(task.title, task.original)} className="flex min-h-[24px] w-full items-center text-left">
                  <span className="truncate">{task.title}</span>
                </button>
              </td>
              <td className={`whitespace-nowrap py-[0.2rem] pl-[0.5rem] text-right tabular-nums ${task.minutesKnown ? "" : "text-soft"}`}>{task.minutes}</td>
              <td className={`whitespace-nowrap py-[0.2rem] pl-[0.5rem] text-right tabular-nums ${task.shareKnown ? "" : "text-soft"}`}>{task.share}</td>
              <td className={`py-[0.2rem] pl-[0.5rem] text-right ${task.rework === null ? "whitespace-nowrap text-soft" : ""}`}>
                {task.rework === "none" ? null : task.rework === null ? task.reworkSays : <span className="inline-flex items-center justify-end gap-[0.25rem] text-soft"><Icon name="history" /><span>{task.reworkSays}</span></span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function MonthList({ months, known }: { months: MonthRow[]; known: boolean }) {
  if (!months.length) return <p className="px-panel pb-[0.6rem] text-note text-soft">{known ? "Nenhum mês medido ainda" : "Não lido"}</p>;
  return (
    <div className="scroll-thin max-h-[20rem] overflow-y-auto px-panel pb-[0.6rem]">
      <table className="w-full border-collapse text-note">
        <thead className="sticky top-0 bg-cave text-soft">
          <tr>
            <th scope="col" className="py-[0.25rem] text-left font-normal">Mês</th>
            <th scope="col" className="py-[0.25rem] pl-[0.5rem] text-right font-normal">Prontas</th>
            <th scope="col" className="py-[0.25rem] pl-[0.5rem] text-right font-normal">Tempo</th>
            <th scope="col" title="Parte do limite de 5 horas" className="py-[0.25rem] pl-[0.5rem] text-right font-normal">5 h</th>
            <th scope="col" className="py-[0.25rem] pl-[0.5rem] text-right font-normal">Correção</th>
          </tr>
        </thead>
        <tbody>
          {months.map((month) => (
            <tr key={month.month} className="border-t border-hair">
              <th scope="row" className="whitespace-nowrap py-[0.3rem] text-left font-normal">{month.name}</th>
              <td className="whitespace-nowrap py-[0.3rem] pl-[0.5rem] text-right tabular-nums">{month.tasks}</td>
              {month.enough ? (
                <>
                  <td className={`whitespace-nowrap py-[0.3rem] pl-[0.5rem] text-right tabular-nums ${month.minutesKnown ? "" : "text-soft"}`}>{month.minutes}</td>
                  <td className={`whitespace-nowrap py-[0.3rem] pl-[0.5rem] text-right tabular-nums ${month.shareKnown ? "" : "text-soft"}`}>{month.share}</td>
                  <td className={`whitespace-nowrap py-[0.3rem] pl-[0.5rem] text-right tabular-nums ${month.correctedKnown ? "" : "text-soft"}`}>{month.corrected}</td>
                </>
              ) : <td colSpan={3} className="py-[0.3rem] pl-[0.5rem] text-right text-soft">{month.note}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Asked = { land: Land; now: Date; onTask: (issue: number) => void };
type FiguresProps = Asked & {
  /** The last one that came. null: none yet. */
  heard: Answer | null;
  reading: boolean;
  /** Why the last reading did not come. */
  failed: string | null;
  onAgain: () => void;
};
/** The figures as they are drawn. */
export function Figures({ land, now, onTask, heard, reading, failed, onAgain }: FiguresProps) {
  const [open, setOpen] = useState<string | null>(null), [sort, setSort] = useState<TaskSort>(INITIAL_SORT);
  const toggle = (name: string) => setOpen((was) => (was === name ? null : name));
  const gaps = heard ? gapsOf(heard) : [], tasksSummary = heard && tasksSummaryOf(heard), monthsSummary = heard && monthsSummaryOf(heard);
  return (
    <Sheet
      title="Gestão" icon="history" beside={land.name} inner="empty:hidden"
      foot={<p className="flex min-h-[max(28px,2.5rem)] shrink-0 items-center justify-between gap-[0.8rem] border-t border-rule px-panel text-note text-soft">
        <span>{heard ? `Lido ${agoOf(heard.at, now)}` : ""}</span>
        <button type="button" aria-disabled={reading} onClick={reading ? undefined : onAgain} className="min-h-[24px] text-hot underline underline-offset-[3px] aria-disabled:cursor-default aria-disabled:text-soft aria-disabled:no-underline"><span aria-live="polite">{reading ? "Lendo os registros" : "Ler de novo"}</span></button>
      </p>}
    >
      {failed ? <div role="alert" className="px-panel py-[0.6rem]"><p className="flex items-center gap-[0.5rem] text-bad"><Icon name="alert" />{heard ? "A última leitura falhou, estas são as medidas de antes" : "As medidas não foram lidas"}</p><p className="select-text wrap-anywhere text-note text-soft">{failed}</p></div> : null}
      {heard ? (
        <>
          {linesOf(heard).map((line) => <Row key={line.name} line={line} open={open === line.name} onOpen={() => toggle(line.name)} />)}
          <Section name="Tarefas" {...tasksSummary!} open={open === "Tarefas"} onOpen={() => toggle("Tarefas")}>
            <TaskList tasks={tasksOf(heard, sort)} known={tasksSummary!.known} sort={sort} onSort={(by) => setSort((was) => nextSort(was, by))} onTask={onTask} />
          </Section>
          <Section name="Meses" {...monthsSummary!} open={open === "Meses"} onOpen={() => toggle("Meses")}>
            <MonthList months={monthsOf(heard)} known={monthsSummary!.known} />
          </Section>
        </>
      ) : null}
      {gaps.length ? <div className="border-t border-rule px-panel py-[0.6rem] text-note text-bad">{gaps.map((gap) => <p key={gap} className="flex items-start gap-[0.5rem] wrap-anywhere"><Icon name="alert" className="mt-[0.05em]" />{gap}</p>)}</div> : null}
    </Sheet>
  );
}

/** How the work of a project goes. Asked when it opens and by "Ler de novo", never by itself: every log is read. */
export function Management(props: Asked) {
  const [{ heard, reading, failed }, setKept] = useState<Pick<FiguresProps, "heard" | "reading" | "failed">>({ heard: null, reading: true, failed: null });
  const ask = () => void callBridge("management", { project: props.land.index }).then(
    (answer) => setKept({ heard: answer, reading: false, failed: null }),
    (error: unknown) => setKept((kept) => ({ ...kept, reading: false, failed: error instanceof Error ? error.message : String(error) })),
  );
  useEffect(ask, []); // eslint-disable-line -- once, when it opens
  return <Figures {...props} heard={heard} reading={reading} failed={failed} onAgain={() => { setKept((kept) => ({ ...kept, reading: true })); ask(); }} />;
}
