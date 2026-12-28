import { useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";

import { Icon, type IconName } from "@/components/Icon";
import { Key } from "@/components/OutlineButton";
import { useFocusBack } from "@/components/useFocusBack";
import type { AllTasks as Answer, Land, Listed } from "@/lib/bridge";
import { agoOf, best, GROUPS, minutesOf, shortWhyOf, silentOf, stopsOf, titleOf, underOf, whyOf, wordsOf, WORKS } from "@/lib/projects";

const SIGN: Record<Listed["group"], { icon: IconName; color: string }> = {
  waits: { icon: "bell", color: "text-need" }, runs: { icon: "ant", color: "text-hot" }, queue: { icon: "leaf", color: "text-soft" }, unplanned: { icon: "minus", color: "text-faint" }, done: { icon: "check", color: "text-soft" },
};

/** One task in one line: its sign, its title, and what there is to say of it. */
function Row({ task, land, now }: { task: Listed; land: Land; now: Date }) {
  const failure = land.failed.find(({ issue }) => issue === task.issue), live = land.running.find(({ issue }) => issue === task.issue);
  const { icon, color } = failure ? { icon: "alert" as const, color: "text-bad" } : SIGN[task.group], why = failure ? "falhou" : task.why && shortWhyOf(task.why);
  return (
    <>
      <Icon name={live?.work ? WORKS[live.work].icon : icon} className={color} />
      <span className={`truncate ${task.group === "waits" ? "font-semibold" : ""}`} title={underOf(titleOf(task), task.original)}>{titleOf(task)}</span>
      <span className={`truncate text-right text-note ${failure ? "text-bad" : "text-soft"}`} title={failure ? stopsOf(failure.why) : task.why ? whyOf(task.why) : undefined}>{why}</span>
      <span className="whitespace-nowrap text-right text-note text-soft tabular-nums">{live ? minutesOf(live.minutes) : task.at ? agoOf(task.at, now) : ""}</span>
    </>
  );
}

type Props = {
  land: Land;
  /** null: Python did not answer yet. */
  answer: Answer | null;
  /** Python itself did not answer, and why. */
  failed: string | null;
  now: Date;
  /** The task that is open beside the list. */
  picked: number | null;
  style: CSSProperties;
  onTask: (task: Listed) => void;
  /** Read GitHub again now. */
  onAgain: () => void;
  onClose: () => void;
};

/** Every task of a project, in groups, over its nest: the field has the focus, the arrows walk, Enter opens, Esc closes. */
export function AllTasks({ land, answer, failed, now, picked, style, onTask, onAgain, onClose }: Props) {
  const [typed, setTyped] = useState(""), [only, setOnly] = useState<Listed["group"] | null>(null), [hand, setHand] = useState<number | null>(null);
  const id = useId(), field = useRef<HTMLInputElement>(null), body = useRef<HTMLDivElement>(null), walkedAt = useRef(0);
  useFocusBack(field);
  const all = answer?.tasks;
  const groups = useMemo(() => GROUPS.map((group) => {
    const tasks = all?.filter((task) => task.group === group.id) ?? [];
    return { ...group, count: tasks.length, shown: only && only !== group.id ? [] : typed.trim() ? best(tasks, (task) => `${wordsOf({ ...task, title: titleOf(task) })} ${task.issue}`, typed.replace("#", ""), Infinity) : tasks };
  }), [all, typed, only]);
  const shown = groups.flatMap((group) => group.shown), inHand = shown.find(({ issue }) => issue === hand) ?? null;
  const back = () => { body.current?.scrollTo(0, 0); field.current?.focus({ preventScroll: true }); };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); return onClose(); }
    if (event.target !== field.current || !shown.length) return;
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[event.key], place = inHand ? shown.indexOf(inHand) : -1;
    if (step) {
      event.preventDefault();
      const to = place < 0 ? (step > 0 ? 0 : shown.length - 1) : Math.max(0, Math.min(shown.length - 1, place + step));
      walkedAt.current = performance.now();
      setHand(shown[to].issue);
      body.current?.querySelectorAll('[role="option"]')[to]?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter") { event.preventDefault(); onTask(shown[Math.max(0, place)]); }
  };
  const whole = Boolean(answer?.at); // before, only what waits, runs and is next is known
  const age = answer?.failed ? `${silentOf([{ github: answer }])}${answer.at ? `, visto ${agoOf(answer.at, now)}` : ""}`
    : failed && answer ? `A última leitura falhou${answer.at ? `, visto ${agoOf(answer.at, now)}` : ""}` : answer?.at ? `Lido ${agoOf(answer.at, now)}` : null;
  const foot = age && age + (!all?.length ? "" : !answer?.done ? whole ? ". Faltam as prontas" : ". Faltam as outras tarefas" : answer.done === answer.at ? "" : `. Prontas de ${agoOf(answer.done, now)}`), bad = answer?.failed || failed;
  const loading = !answer?.failed && !failed && (!whole || !answer?.done);
  return (
    <section aria-label={`Tarefas de ${land.name}`} onKeyDown={onKey} tabIndex={-1} style={style} className="part absolute left-screen top-[calc(22px+var(--spacing-control))] z-10 flex max-h-[calc(100%-22px-var(--spacing-control)-8px-max(34px,2.9rem)-12px)] flex-col overflow-hidden rounded-panel border border-frame bg-cave shadow-panel outline-none! transition-[opacity,translate] duration-200 starting:-translate-x-[22px] starting:opacity-0">
      <div className="flex items-center gap-[0.6rem] pb-[0.6rem] pl-[1rem] pr-[0.9rem] pt-[0.9rem]">
        <label className="flex h-field min-w-0 flex-1 items-center gap-[0.6rem] rounded-control border border-edge px-[0.9rem] focus-within:border-hot">
          <Icon name="search" />
          <input
            ref={field} value={typed} onChange={(event) => { setTyped(event.target.value); setHand(null); body.current?.scrollTo(0, 0); }}
            placeholder="Achar uma tarefa" aria-label="Achar uma tarefa" autoComplete="off" spellCheck={false}
            role="combobox" aria-expanded aria-controls={`${id}-all`} aria-activedescendant={inHand ? `${id}-${inHand.issue}` : undefined} className="w-full min-w-0 flex-1 outline-none!"
          />
        </label>
        <button type="button" aria-label="Fechar" onClick={onClose} className="flex h-[2.6rem] items-center gap-[0.45rem] rounded-control px-[0.4rem] text-soft hover:text-line"><Icon name="x" /><Key>Esc</Key></button>
      </div>
      <div className="flex flex-wrap gap-[0.45rem] pb-[0.7rem] pl-[1rem] pr-[0.9rem] empty:hidden">
        {groups.filter(({ id, count }) => count || only === id).map(({ id, count, one, many }) => (
          <button key={id} type="button" aria-pressed={only === id} onClick={() => { setOnly(only === id ? null : id); back(); }} className="flex h-[max(26px,2.3rem)] items-center gap-[0.45rem] whitespace-nowrap rounded-full border border-frame px-[0.8rem] transition-colors hover:border-line aria-pressed:border-hot aria-pressed:bg-chosen">
            <b className={`font-semibold tabular-nums ${id === "waits" || id === "runs" ? SIGN[id].color : ""}`}>{count}</b>{count === 1 ? one : many}
          </button>
        ))}
      </div>
      <div ref={body} id={`${id}-all`} role="listbox" aria-label="Tarefas" className="scroll-thin min-h-0 flex-1 overflow-y-auto" onPointerLeave={() => { if (performance.now() - walkedAt.current > 300) setHand(null); }}>
        {groups.filter(({ shown }) => shown.length).map(({ id: group, name, shown }) => (
          <div key={group} role="group" aria-label={name}>
            <p aria-hidden="true" className="sticky top-0 z-10 flex h-[max(24px,2.2rem)] items-center gap-[0.6rem] border-b border-rule bg-cave px-[1rem] text-note text-soft">{name}<b className="font-semibold tabular-nums text-line">{shown.length}</b></p>
            {shown.map((task) => (
              <div
                key={task.issue} id={`${id}-${task.issue}`} role="option" aria-selected={task === inHand || task.issue === picked}
                onClick={() => onTask(task)} onPointerMove={(event) => { if (event.movementX || event.movementY) setHand(task.issue); }}
                className={`relative grid h-[max(30px,calc(1.7rem+0.7rem*var(--air)))] cursor-pointer scroll-mt-[2.4rem] grid-cols-[1.5rem_minmax(0,1fr)_fit-content(11rem)_minmax(5.4rem,auto)] items-center gap-x-[0.6rem] px-[1rem] after:absolute after:bottom-0 after:left-[3.1rem] after:right-[1rem] after:h-px after:bg-hair after:content-[''] ${task === inHand || task.issue === picked ? "bg-chosen" : ""} ${task.issue === picked ? "before:absolute before:inset-y-0 before:left-0 before:w-[2px] before:bg-hot before:content-['']" : ""}`}
              >
                <Row task={task} land={land} now={now} />
              </div>
            ))}
          </div>
        ))}
        {shown.length || loading ? null : (
          <p className="px-[1rem] py-[1.6rem] text-center text-soft">
            {typed.trim() ? <>Nada com esse nome.<button type="button" onClick={() => { setTyped(""); setOnly(null); back(); }} className="ml-[0.9rem] min-h-[24px] text-hot underline underline-offset-[3px]">Ver todas</button></> : whole ? "Nenhuma tarefa ainda" : "As tarefas não foram lidas"}
          </p>
        )}
        {loading ? <p role="status" className="flex items-center gap-[0.55rem] px-[1rem] py-[0.9rem] text-soft"><Icon name="history" />{whole ? "Lendo as prontas" : all?.length ? "Lendo as outras tarefas" : "Lendo as tarefas"}</p> : null}
      </div>
      {foot ? (
        <p className="flex min-h-[max(28px,2.5rem)] shrink-0 items-center gap-[0.8rem] border-t border-rule px-[1rem] text-note text-soft">
          <span role="status" className={`truncate ${bad ? "text-bad" : ""}`} title={[foot, answer?.why ?? failed].filter(Boolean).join("\n")}>{foot}</span>
          {answer?.goals && !bad ? <span className="truncate" title="Um objetivo junta outras tarefas. As tarefas dele estão na lista.">{answer.goals === 1 ? "1 objetivo fora da lista" : `${answer.goals} objetivos fora da lista`}</span> : null}
          <span className="ml-auto shrink-0">{answer?.reading ? "Lendo" : <button type="button" onClick={onAgain} className="min-h-[24px] text-hot underline underline-offset-[3px]">Ler de novo</button>}</span>
        </p>
      ) : null}
    </section>
  );
}
