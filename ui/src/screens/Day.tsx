import { useState, type ReactNode, type RefObject } from "react";

import { Icon, type IconName } from "@/components/Icon";
import { Key, OutlineButton } from "@/components/OutlineButton";
import { useFocusKept, walkButtons } from "@/components/useFocusBack";
import type { Fronts, Land } from "@/lib/bridge";
import { callWords, dayOf, lostOf, namesOf, signOf, type Day as Held } from "@/lib/day";
import { outsideOf, unreadFronts } from "@/lib/fronts";
import { agoOf, fromOf, minutesOf, sentBack, staleOf, stopsOf, titleOf, underOf, unreadOf, waitOf, WAITS } from "@/lib/projects";
import { isReady, KINDS } from "@/lib/request";
import { aboutOf, keyOf, type Waiting } from "@/lib/waiting";

import { FrontList } from "./Fronts";
import { Ideas } from "./Ideas";

type LineProps = { icon: IconName; look?: string; title: string; under?: string; beside?: string; note?: string; current?: boolean; onOpen: () => void };
/** One thing of the day, whole under the pointer. With a `note` its title has two lines, for the person has to know what it is. */
function Line({ icon, look = "text-soft", title, under = title, beside, note, current = false, onOpen }: LineProps) {
  return (
    <button type="button" aria-current={current || undefined} title={under} onClick={onOpen} className="group grid min-h-[max(26px,calc(1.7rem+0.4rem*var(--air)))] w-full grid-cols-[1.4rem_minmax(0,1fr)_auto] items-center gap-x-[0.5rem] rounded-control px-[0.5rem] py-[calc(0.2rem*var(--air))] text-left -outline-offset-2! hover:bg-wash aria-[current]:bg-chosen">
      <Icon name={icon} className={look} />
      <span className={`group-hover:text-hot ${note ? "line-clamp-2 font-semibold wrap-anywhere" : "truncate"}`}>{title}</span>
      <small className="text-note whitespace-nowrap text-soft tabular-nums">{beside}</small>
      {note ? <small className="col-span-2 col-start-2 truncate text-note text-soft">{note}</small> : null}
    </button>
  );
}
const Words = ({ children }: { children: string }) => <p className="px-[0.5rem] py-[calc(0.25rem*var(--air))] text-soft">{children}</p>;
const Lost = ({ children, why }: { children: string; why?: string }) => <p title={why} className="flex gap-[0.5rem] px-[0.5rem] py-[calc(0.25rem*var(--air))] text-note text-bad"><Icon name="alert" className="mt-[0.1em] w-[1.4rem]!" /><span>{children}</span></p>;

function Part({ name, count = 0, need = false, beside, children }: { name: string; count?: number; need?: boolean; beside?: string; children: ReactNode }) {
  return (
    <section aria-label={name} className="not-first:mt-[calc(0.5rem*var(--air))]">
      <h2 className="flex min-h-[1.8rem] items-center gap-[0.6rem] px-[0.5rem]">
        <span className={`font-semibold ${need ? "text-need" : ""}`}>{name}</span><small className="ml-auto text-note text-soft">{beside}</small>
        {count ? <b className={`min-w-[1.6rem] rounded-full border px-[0.4rem] text-center text-note font-semibold tabular-nums ${need ? "border-need bg-need text-on-need" : "border-frame"}`}>{count}</b> : null}
      </h2>
      {children}
    </section>
  );
}

/** As many as there is room for, and one line for the others, which opens them in their place. */
function Some({ most, children }: { most: number; children: ReactNode[] }) {
  const [all, setAll] = useState(false), more = children.length > most + 1; // one alone takes the room of the line that would hide it
  return <>
    {more && !all ? children.slice(0, most) : children}
    {more ? <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="flex min-h-[max(24px,2rem)] w-full items-center gap-[0.5rem] rounded-control px-[0.5rem] text-soft -outline-offset-2! hover:bg-wash"><Icon name="caret" className={`w-[1.4rem]! ${all ? "rotate-180" : ""}`} />{all ? "menos" : `mais ${children.length - most}`}</button> : null}
  </>;
}

const noteOf = ({ land, wait }: Waiting, inside: boolean, now: Date) => [
  inside ? (Object.values(WAITS).includes(waitOf(wait)) ? `tarefa ${wait.issue}` : "") : land.name,
  wait.since ? agoOf(wait.since, now) : "sem data", sentBack(wait) ? "voltou para o agente" : isReady(wait) ? "" : "falta explicação",
].filter(Boolean).join(" · ");
/** What could not be read of each, one line each. */
const whyOf = (lands: Land[], now: Date) => lands.map((land) => `${land.name}: ${[unreadOf(land), staleOf(land, now)].filter(Boolean).join(". ")}`).join("\n");

type ListProps = {
  lands: Land[];
  /** The project the person is in. null: on the land, and the list is of all of them. */
  inside: Land | null;
  now: Date;
  /** The last reading failed, so this is how it was before. */
  old: boolean;
  /** How many lines there is room for: of what waits, of what failed or runs, and of what came in. */
  most: readonly [number, number, number];
  /** The task that is open. */
  picked: number | null;
  onTask: (project: number, issue: number | null) => void;
  /** What is next: the queue of this project, or the list of all of them. */
  onQueue: () => void;
  /** Why something of this project could not be read. */
  onUnread: () => void;
  /** Every task of this project, with what came in before today. */
  onAll: () => void;
  /** To where all that waits is, when it is in several other projects. */
  onLand: () => void;
};

type HeldProps = Omit<ListProps, "lands"> & { day: Held };
/** The lines of the day: what waits, what failed or runs, what came in, and what waits elsewhere or was not read. */
function linesOf({ day, inside, now, picked, onTask, onQueue, onUnread, onLand }: HeldProps) {
  const lost = lostOf(day.lost), from = new Set(day.others.map(({ land }) => land)), is = (land: Land, issue: number) => land === inside && issue === picked, on = (land: Land) => (inside ? "" : `\n${land.name}`);
  const waits = day.waits.map((one) => <Line key={`${one.land.index} ${keyOf(one)}`} icon={KINDS[one.wait.questions[0]?.kind ?? one.wait.kind].icon} look={sentBack(one.wait) ? undefined : "text-need"} title={waitOf(one.wait)} under={underOf(`${waitOf(one.wait)}\n${fromOf(one.land, one.wait)}`, one.wait.original)} note={noteOf(one, inside !== null, now)} current={is(one.land, one.wait.issue)} onOpen={() => onTask(one.land.index, one.wait.issue)} />);
  const today = (day.today ?? []).map(({ land, issue, at, ...task }) => <Line key={`${land.index} ${issue}`} icon="check" title={titleOf({ issue, ...task })} under={underOf(`${titleOf({ issue, ...task })}${on(land)}`, task.original)} beside={agoOf(at, now)} current={is(land, issue)} onOpen={() => onTask(land.index, issue)} />);
  const others = <>
    {from.size ? <Line icon="bell" look="text-need" title={`mais ${day.others.length} em ${namesOf([...from])}`} onOpen={() => (from.size === 1 ? onTask(day.others[0].land.index, null) : onLand())} /> : null}
    {day.reading.length ? <Words>{`Ainda lendo ${namesOf(day.reading)}`}</Words> : null}
    {lost ? <Lost why={whyOf(day.lost, now)}>{lost}</Lost> : null}
  </>;
  const moving = [
    ...day.failed.map(({ land, issue, why, ...task }) => <Line key={`f${land.index} ${issue}`} icon="alert" look="text-bad" title={titleOf({ issue, ...task })} under={underOf(`${titleOf({ issue, ...task })}${on(land)}\n${stopsOf(why)}`, task.original)} beside="falhou" current={is(land, issue)} onOpen={() => onTask(land.index, issue)} />),
    ...(day.broken.length ? [<Line key="b" icon="alert" look="text-bad" title={inside ? unreadOf(inside)! : day.broken.length === 1 ? `${day.broken[0].name}: ${unreadOf(day.broken[0])}` : `Com problema: ${namesOf(day.broken)}`} under={whyOf(day.broken, now)} onOpen={() => (inside ? onUnread() : day.broken.length === 1 ? onTask(day.broken[0].index, null) : onQueue())} />] : []),
    ...day.runs.map(({ land, issue, minutes, ...task }) => <Line key={`r${land.index} ${issue}`} icon="ant" look="text-hot" title={titleOf({ issue, ...task })} under={underOf(`${titleOf({ issue, ...task })}${on(land)}`, task.original)} beside={minutes === null ? "" : minutesOf(minutes)} current={is(land, issue)} onOpen={() => onTask(land.index, issue || null)} />),
  ];
  return { waits, moving, today, others };
}

/** The sections of the day: each says when there is nothing, when nobody knows, and when it is from before. */
export function List(props: HeldProps) {
  const { day, inside, old, most: [waits, runs, done], onQueue, onAll } = props, { waits: waiting, moving, today, others } = linesOf(props);
  const known = inside ? !day.lost.includes(inside) && !day.reading.includes(inside) : day.lost.length + day.reading.length === 0; // or the line under it says what is not
  return <>
    <Part name="Com você" count={day.asks} need={day.asks > 0} beside={aboutOf(day.waits.filter(({ wait }) => isReady(wait)))}>
      <Some most={waits}>{waiting}</Some>
      {waiting.length ? null : old ? <Words>Nada esperava você na última leitura</Words> : known ? <Words>Nada espera você agora</Words> : null}
      {others}
    </Part>
    <Part name="Andando" count={day.runs.length}>
      <Some most={runs}>{moving}</Some>
      {moving.length ? null : inside?.driver === "none" ? <Words>Ninguém trabalha aqui sozinho ainda</Words> : <Words>{old ? "Nada rodava na última leitura" : "Nada roda agora"}</Words>}
      {inside?.next && !inside.failed.some(({ issue }) => issue === inside.next!.issue) ? <Line icon="leaf" title={inside.next.title} under={underOf(inside.next.title, inside.next.original)} beside={`${day.queued} na fila`} onOpen={onQueue} />
        : day.queued || inside ? <Line icon="leaf" title={day.queued ? `${day.queued} na fila${day.queueLost ? ", do que foi lido" : ""}` : day.queueLost ? "A fila não foi lida" : "Nada na fila"} onOpen={onQueue} /> : day.queueLost ? <Words>A fila não foi lida</Words> : null}
    </Part>
    <Part name="Entregue hoje" count={day.today?.length} beside={day.today?.length && day.todayLost ? "só do que foi lido" : ""}>
      <Some most={done}>{today}</Some>
      {day.today === null ? <Lost>As entregas não foram lidas</Lost> : day.today.length ? null : <Words>{old ? "Nada até a última leitura" : day.todayLost ? "Nada ainda, do que foi lido" : "Nada ainda"}</Words>}
      {inside ? <Line icon="history" title="As de antes" onOpen={onAll} /> : null}
    </Part>
  </>;
}

/** Under the fronts of a nest, short: what waits, failed or runs and is in none of them, how much waits elsewhere, what came in today and the queue. */
export function Rest(props: HeldProps) {
  const { day, onQueue, onAll } = props, { waits, moving, today, others } = linesOf(props), [came, setCame] = useState(false);
  const many = today.length, turn = day.waits.filter(({ wait }) => !sentBack(wait)).length, doubt = day.todayLost ? "?" : "", foot = "flex min-h-[max(24px,2rem)] min-w-0 items-center gap-[0.5rem] rounded-control px-[0.5rem] text-soft -outline-offset-2! hover:bg-wash";
  const queue = day.queued ? `${signOf(day.queued, day.queueLost)} na fila` : day.queueLost ? "fila não lida" : "nada na fila", arrived = day.today === null ? "entregas não lidas" : `${many || !doubt ? many : ""}${doubt} ${many === 1 ? "entregue" : "entregues"} hoje`;
  return (
    <div role="group" aria-label="Fora das frentes" className="scroll-thin max-h-[36vh] shrink-0 overflow-y-auto border-t border-rule p-[0.35rem]">
      {waits.length + moving.length ? <><h2 className="px-[0.5rem] text-note text-soft">Sem frente{turn ? <b className="font-semibold text-need">{` · ${turn === 1 ? "1 espera" : `${turn} esperam`} você`}</b> : null}</h2><Some most={2}>{[...waits, ...moving]}</Some></> : null}
      {others}
      <div className="flex flex-wrap gap-x-[0.3rem]">
        <button type="button" aria-expanded={came} onClick={() => setCame(!came)} title={doubt ? "Só do que foi lido" : undefined} className={foot}><Icon name={day.today === null ? "alert" : "check"} className={day.today === null ? "text-bad" : ""} /><span className="truncate">{arrived}</span><Icon name="caret" className={came ? "rotate-180" : ""} /></button>
        <button type="button" onClick={onQueue} title={queue} className={foot}><Icon name="leaf" /><span className="truncate">{queue}</span></button>
      </div>
      {came ? <>{today}<Line icon="history" title="As de antes" onOpen={onAll} /></> : null}
    </div>
  );
}

/** The same in signs, at the foot, where a list beside a nest and the sheet leaves no room for the nest. */
export function Folded({ day, onOpen }: { day: Held; onOpen: () => void }) {
  const waits = day.asks + day.others.length, more = day.lost.length + day.reading.length > 0, failed = day.failed.length, stuck = failed + day.broken.length;
  const parts = [
    { icon: "bell" as const, count: signOf(waits, more), words: callWords(waits, more), look: waits ? "text-need" : "" },
    ...(stuck ? [{ icon: "alert" as const, count: stuck, words: [failed ? `${failed} ${failed === 1 ? "falhou" : "falharam"}` : "", ...day.broken.map(unreadOf)].filter(Boolean).join(", "), look: "text-bad" }] : []),
    { icon: "ant" as const, count: day.blind ? "?" : day.runs.length, words: day.blind ? "não se sabe o que roda" : `${day.runs.length} rodando`, look: day.runs.length ? "text-hot" : "" },
    { icon: "leaf" as const, count: signOf(day.queued, day.queueLost), words: day.queued ? `${day.queued} na fila${day.queueLost ? ", do que foi lido" : ""}` : day.queueLost ? "a fila não foi lida" : "nada na fila", look: "" },
    { icon: "check" as const, count: signOf(day.today?.length ?? 0, day.todayLost), words: day.today ? `${day.today.length} hoje${day.todayLost ? ", do que foi lido" : ""}` : "entregas não lidas", look: "" },
  ], says = `O seu dia: ${parts.map(({ words }) => words).join(", ")}`;
  return <OutlineButton aria-expanded={false} aria-label={says} title={says} hotkey="D" onClick={onOpen}>{parts.map(({ icon, count, look }) => <span key={icon} className={`flex items-center gap-[0.3em] tabular-nums ${look}`}><Icon name={icon} />{count}</span>)}</OutlineButton>;
}

type Props = ListProps & {
  holder: RefObject<HTMLElement | null>;
  width: number;
  /** Whether it is folded, and what a click on it does; null: it is always open. `onClose` null: there is no folding it. */
  onUnfold: (() => void) | null; onClose: (() => void) | null;
  /** Of the project the person is in: null before its board came, and `unheard` when that failed. */
  fronts: Fronts | null; unheard: boolean;
  /** The front that is in the sheet. */
  front: number | null; onFront: (front: number) => void;
};

/** The day in one list, always at the left: what waits for the person, what goes on, what came in today, and the field for an idea. The arrows walk it.
 * In a nest that has fronts, they take the place of its sections, and what is in none of them goes under them. */
export function Day({ holder, width, onUnfold, onClose, fronts, unheard, front, onFront, ...list }: Props) {
  const day = dayOf(list.lands, list.inside), shown = list.inside && fronts?.list?.length ? { land: list.inside, fronts, list: fronts.list } : null, unread = list.inside && unreadFronts(fronts, unheard);
  useFocusKept(holder);
  return (
    <aside ref={holder} tabIndex={-1} aria-label={shown ? "Frentes" : "O seu dia"} onKeyDown={(event) => walkButtons(event, holder.current!)} className={`part pointer-events-none absolute left-screen top-[calc(22px+var(--spacing-control))] z-10 flex flex-col items-start outline-none! *:pointer-events-auto ${onUnfold || onClose ? "bottom-[8px] justify-end" : "bottom-[12px]"}`}>
      {onUnfold ? <Folded day={day} onOpen={onUnfold} /> : (
        <div style={{ width }} className="flex min-h-0 flex-col rounded-panel border border-frame bg-cave shadow-panel">
          {onClose ? <button type="button" onClick={onClose} data-close="" aria-label={shown ? "Fechar as frentes" : "Fechar o seu dia"} className="mr-[0.6rem] mt-[0.5rem] flex min-h-[24px] items-center gap-[0.45rem] self-end rounded-control px-[0.4rem] text-soft hover:text-line"><Icon name="x" /><Key>Esc</Key></button> : null}
          {shown ? <FrontList key={`fronts ${shown.land.index}`} {...shown} now={list.now} open={front} onOpen={onFront} /> : (
            <div data-lines="" className="scroll-thin min-h-0 flex-1 overflow-y-auto p-[0.5rem]">
              {!unread ? null : unread.bad ? <Lost>{unread.says}</Lost> : <Words>{unread.says}</Words>}
              <List key={list.inside?.index} day={day} {...list} />
            </div>
          )}
          {shown ? <Rest key={`rest ${shown.land.index}`} {...list} day={outsideOf(day, shown.list)} /> : null}
          <Ideas land={list.inside} lands={list.lands} now={list.now} onTask={(issue) => list.onTask(list.inside!.index, issue)} />
        </div>
      )}
    </aside>
  );
}
