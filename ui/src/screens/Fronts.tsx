import { useLayoutEffect, useRef, useState } from "react";

import { Icon, type IconName } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import type { Front, Fronts, Land, Parts } from "@/lib/bridge";
import { blocksOf, countOf, NO_SENTENCE, NOTHING_OPEN, oldFronts, stuckOf, touchedBy, waitsOf, type State } from "@/lib/fronts";
import { minutesOf, stopsOf, titleOf, underOf, waitOf, whyOf } from "@/lib/projects";

import { Item } from "./Queue";

const BLOCK: Record<State, { look: string; says: string }> = {
  done: { look: "bg-line", says: "entrou" }, runs: { look: "bg-hot", says: "rodando" }, waits: { look: "bg-need", says: "espera você" },
  back: { look: "bg-soft", says: "voltou para o agente" }, failed: { look: "bg-bad", says: "parou" }, to_come: { look: "border border-frame", says: "falta" },
};

/** One block for each task: whole when it came in, colored when it moves, waits or stopped, empty when it is to come. */
function Blocks({ front, land, className }: { front: Front; land: Land; className: string }) {
  const blocks = blocksOf(front, land), counts = (Object.keys(BLOCK) as State[]).flatMap((state) => { const many = blocks.filter((one) => one.state === state).length; return many ? [`${BLOCK[state].says}: ${many}`] : []; });
  return (
    <span role="img" aria-label={counts.join(", ") || "nenhuma tarefa"} className={`flex ${blocks.length > 80 ? "gap-0" : blocks.length > 30 ? "gap-px" : "gap-[3px]"} ${className}`}>
      {blocks.map(({ state, title }, at) => <i key={at} title={title === null ? undefined : `${title}: ${BLOCK[state].says}`} className={`min-w-0 flex-1 rounded-block ${BLOCK[state].look}`} />)}
    </span>
  );
}

/** One thing that a front says, in a line. */
function Says({ icon, look = "text-soft", strong = false, under, end, children }: { icon: IconName; look?: string; strong?: boolean; under?: string; end?: string; children: string }) {
  return (
    <span className={`flex min-w-0 items-center gap-[0.5rem] ${strong ? `font-semibold ${look}` : ""}`}>
      <Icon name={icon} className={look} /><span className="min-w-0 flex-1 truncate" title={under ?? children}>{children}</span>
      {end ? <small className="text-note font-normal whitespace-nowrap text-soft tabular-nums">{end}</small> : null}
    </span>
  );
}
const Stuck = ({ bad, says }: { bad: boolean; says: string }) => <Says icon={bad ? "alert" : "history"} look={bad ? "text-bad" : undefined} strong={bad}>{says}</Says>;
const timeOf = (land: Land, issue: number) => { const run = land.running.find((one) => one.issue === issue); return run && run.minutes !== null ? minutesOf(run.minutes) : ""; };

/** A front with no click: its name, what the person gets, how much came in, what waits for the person, what runs, and whether it is stuck and why. */
function Row({ front, land, open, onOpen }: { front: Front; land: Land; open: boolean; onOpen: () => void }) {
  const { turn: [first, ...others] } = waitsOf(front, land), [run, ...runs] = front.running, stuck = front.nothing_open ? undefined : stuckOf(front)[0];
  const asks = first && (first.wait ? waitOf(first.wait) : titleOf(first.task));
  return (
    <button type="button" aria-expanded={open} onClick={onOpen} className={`grid w-full grid-cols-1 rounded-control border px-[0.55rem] py-[calc(0.2rem*var(--air))] text-left leading-[1.3] -outline-offset-2! hover:bg-wash ${open ? "border-hot bg-chosen" : "border-transparent"}`}>
      <span className="flex items-baseline justify-between gap-[0.5rem]"><b className="truncate font-semibold" title={underOf(front.name, front.original)}>{front.name}</b><small className="text-note whitespace-nowrap text-soft tabular-nums">{countOf(front)}</small></span>
      <small className="truncate text-note leading-[1.3] text-soft" title={front.sentence ?? NO_SENTENCE}>{front.sentence ?? NO_SENTENCE}</small>
      <Blocks front={front} land={land} className="my-[0.3rem] h-[0.45rem]" />
      {asks ? <span data-waits={1 + others.length} className="grid grid-cols-1"><Says icon="bell" look="text-need" strong under={underOf(asks, first.task.original)} end={others.length ? `mais ${others.length}` : ""}>{asks}</Says></span> : null}
      {stuck?.bad ? <Stuck {...stuck} /> : null}
      {run ? <Says icon="ant" look="text-hot" under={underOf(titleOf(run), run.original)} end={runs.length ? `mais ${runs.length}` : timeOf(land, run.issue)}>{titleOf(run)}</Says> : null}
      {stuck && !stuck.bad ? <Stuck {...stuck} /> : null}
      {front.nothing_open ? <span className="truncate text-soft">{NOTHING_OPEN}</span> : null}
    </button>
  );
}

/** The fronts in the place of the list of the day. Where they do not all fit they scroll, and what waits for the person out of sight is said under them. */
export function FrontList({ fronts, list, land, now, open, onOpen }: { fronts: Fronts; list: Front[]; land: Land; now: Date; /** The front that is in the sheet. */ open: number | null; onOpen: (front: number) => void }) {
  const holder = useRef<HTMLDivElement>(null), [hidden, setHidden] = useState({ above: 0, below: 0 });
  const out = () => {
    const box = holder.current!.getBoundingClientRect(), all = [...holder.current!.querySelectorAll<HTMLElement>("[data-waits]")].map((one) => ({ one, at: one.getBoundingClientRect() }));
    return { above: all.filter(({ at }) => at.top < box.top - 1), below: all.filter(({ at }) => at.bottom > box.bottom + 1) };
  };
  const many = (rows: ReturnType<typeof out>["above"]) => rows.reduce((sum, { one }) => sum + Number(one.dataset.waits), 0); // tasks, and not fronts
  const look = () => { const { above, below } = out(), now = { above: many(above), below: many(below) }; setHidden((old) => (old.above === now.above && old.below === now.below ? old : now)); };
  useLayoutEffect(look); // eslint-disable-line -- each time: a front can grow by a line
  useLayoutEffect(() => { const sized = new ResizeObserver(look); sized.observe(holder.current!); return () => sized.disconnect(); }, []); // eslint-disable-line -- once
  const go = () => { const { above, below } = out(); (below[0] ?? above.at(-1))?.one.scrollIntoView({ block: "center" }); };
  const count = hidden.below || hidden.above;
  return (
    <>
      <div ref={holder} data-lines="" onScroll={look} className="scroll-thin min-h-0 flex-1 overflow-y-auto p-[0.35rem]">
        {oldFronts(fronts, now).map((says) => <p key={says} className="px-[0.55rem] pb-[0.2rem] text-note text-soft">{says}</p>)}
        {list.map((front) => <Row key={front.number} front={front} land={land} open={front.number === open} onOpen={() => onOpen(front.number)} />)}
      </div>
      {count ? (
        <button type="button" onClick={go} className="flex min-h-[max(24px,1.9rem)] shrink-0 items-center gap-[0.5rem] border-t border-rule px-[0.9rem] font-semibold text-need -outline-offset-2! hover:bg-wash">
          <Icon name="bell" />{`${count === 1 ? "1 espera" : `${count} esperam`} você mais ${hidden.below ? "abaixo" : "acima"}`}
        </button>
      ) : null}
    </>
  );
}

/** What a front holds, in groups. `front` null: it is not among the open ones any more. */
export function FrontPanel({ front, land, places, parts, onTask, onAll }: { front: Front | null; land: Land; places: Parts["tasks"]; parts: Parts["list"]; onTask: (issue: number) => void; /** Every task of the project, with what came in. */ onAll: () => void }) {
  if (!front) return <Sheet title="Frente" icon="leaf"><p className="text-soft">Esta frente não está mais entre as abertas</p></Sheet>;
  const { turn, back } = waitsOf(front, land), opened = front.running.length + front.waits.length + front.failed.length + front.to_come.length;
  const partOf = (issue: number) => { const part = places[issue]?.part; return part === undefined ? "" : parts?.find(({ id }) => id === part)?.name ?? "sem lugar certo"; };
  const groups = [
    { name: "Com você", items: turn.map(({ task, wait }) => <Item key={task.issue} icon="bell" look="text-need" title={wait ? waitOf(wait) : titleOf(task)} original={task.original} beside={partOf(task.issue)} onOpen={() => onTask(task.issue)} />) },
    { name: "Andando", items: [
      ...front.failed.map((task) => <Item key={task.issue} icon="alert" look="text-bad" title={titleOf(task)} original={task.original} beside="falhou" note={stopsOf(task.why)} onOpen={() => onTask(task.issue)} />),
      ...front.running.map((task) => <Item key={task.issue} icon="ant" look="text-hot" title={titleOf(task)} original={task.original} beside={timeOf(land, task.issue)} onOpen={() => onTask(task.issue)} />),
      ...back.map(({ task, wait }) => <Item key={task.issue} icon="history" title={waitOf(wait)} original={task.original} beside="" note="Voltou para o agente" onOpen={() => onTask(task.issue)} />),
    ] },
    { name: "Falta", items: front.to_come.map((task) => <Item key={task.issue} icon="leaf" title={titleOf(task)} original={task.original} beside={partOf(task.issue)} note={task.why ? whyOf(task.why) : task.ready ? undefined : "Sem plano ainda"} onOpen={() => onTask(task.issue)} />) },
    { name: "Já entrou", items: front.done ? [<Item key="done" icon="check" title={front.done === 1 ? "1 tarefa" : `${front.done} tarefas`} beside="ver todas" onOpen={onAll} />] : [] },
  ];
  return (
    <Sheet title={front.name} under={underOf(front.name, front.original)} icon="leaf" walks top={
      <div className="grid shrink-0 grid-cols-1 gap-[0.5rem] border-b border-rule p-panel">
        <p className={front.sentence ? "" : "text-soft"}>{front.sentence ?? NO_SENTENCE}</p>
        <span className="flex items-center gap-[0.6rem]"><Blocks front={front} land={land} className="h-[0.55rem] min-w-0 flex-1" /><small className="text-note whitespace-nowrap text-soft tabular-nums">{countOf(front)}</small></span>
        {stuckOf(front).map((one) => <Stuck key={one.says} {...one} />)}
        {opened && !touchedBy(front, places) ? <p className="text-note text-soft">Não se sabe que partes do ninho ela toca</p> : null}
        {front.cut ? <p className="text-note text-soft">Pode haver mais tarefas dela no GitHub do que as que foram lidas</p> : null}
      </div>
    }>
      {front.nothing_open ? <p className="mb-[0.6rem] text-soft">{`${NOTHING_OPEN} O app não fecha a frente sozinho: quem diz que acabou é você.`}</p> : null}
      {groups.map(({ name, items }) => (items.length ? <section key={name} aria-label={name} className="not-first:mt-[0.7rem]"><h3 className="text-note text-soft">{name}</h3>{items}</section> : null))}
    </Sheet>
  );
}
