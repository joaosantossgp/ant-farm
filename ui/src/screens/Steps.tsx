import { MessagePrimitive, ReadonlyThreadProvider, ThreadPrimitive, useThreadViewportStore, type ThreadMessage } from "@assistant-ui/react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";

import { Icon } from "@/components/Icon";
import type { Stage, Step } from "@/lib/bridge";
import { formatClock } from "@/lib/format";
import { minutesOf, stageOf, whyOf } from "@/lib/projects";
import { afterOf, countOf, isSentence, rowsOf, type Row } from "@/lib/steps";

/** How many lines of a stage show at first, the newest, and how many commands of a fold: a run has hundreds, and each costs memory. */
const SHOWN = 60;

/** A stage of the driver as a message. `StageBlock` draws its lines itself, so the thread holds no copy of them. */
const asMessage = ({ id, at }: Stage): ThreadMessage => ({
  id,
  role: "assistant",
  createdAt: new Date(at),
  status: { type: "complete", reason: "unknown" },
  metadata: { unstable_state: null, unstable_annotations: [], unstable_data: [], steps: [], custom: {} },
  content: [],
});

/** The lines of a run whose agent speaks: the hour and the minute, then the words. */
const BESIDE = "grid grid-cols-[2.7rem_minmax(0,1fr)] gap-x-[0.6rem]";
/** The same where it never does: with the seconds. */
const APART = "grid grid-cols-[auto_minmax(0,1fr)] gap-[0.7rem]";

function StepLine({ step, beside = false }: { step: Step; beside?: boolean }) {
  const words = step.kind === "note" ? whyOf(step.text) : step.text; // a note is of the driver, the rest is of the agent
  return (
    <div className={`${beside ? BESIDE : APART} py-[0.15rem] text-note`}>
      <time dateTime={step.at} className="tabular-nums text-soft">{formatClock(step.at).slice(0, beside ? 5 : 8)}</time>
      <div className="whitespace-pre-wrap wrap-anywhere text-soft" title={words === step.text ? undefined : step.text}>
        {step.kind === "refused" ? <b className="font-semibold text-need">Negado: </b> : null}
        {step.tool ? <b className="font-semibold text-line">{step.tool} </b> : null}
        {words}
      </div>
    </div>
  );
}

/** What the agent says or thinks. The newest one of the run is what the eye lands on. */
function Sentence({ step, newest }: { step: Step; newest: boolean }) {
  const thought = step.kind === "thought";
  return (
    <div className={`${BESIDE} items-baseline pb-[0.1rem] ${newest ? "pt-[0.7rem]" : "pt-[0.5rem]"}`}>
      <time dateTime={step.at} className="text-note tabular-nums text-soft">{formatClock(step.at).slice(0, 5)}</time>
      <p className={`whitespace-pre-wrap wrap-anywhere ${newest ? "text-lead text-line" : "text-read text-soft"} ${thought ? "font-light italic" : newest ? "font-medium" : ""}`}>
        {thought ? <><Icon name="thought" className="mr-[0.35em] inline align-[-0.25em] text-soft" /><span className="sr-only">Pensamento: </span></> : null}
        {step.text}
      </p>
    </div>
  );
}

const Before = ({ count, onAll }: { count: number; onAll: () => void }) => (count > 0 ? <button type="button" onClick={onAll} className="min-h-[24px] text-note text-hot underline underline-offset-[3px]">Mostrar os {count} de antes</button> : null);

/** Whether the list goes on to its end after a part opened or closed: only by a click, with the end in sight, and with no group of commands
 * open, which somebody reads. */
export const goesOn = (list: HTMLElement, byHand: boolean) => byHand && !list.querySelector('[data-group][aria-expanded="true"]') && list.scrollHeight - list.scrollTop - list.clientHeight <= 1;

/** The thread stops following the run when a click opens something, and by itself goes on only after a scroll, which a list that fits never has.
 * So this makes it go on when `goesOn` says so. What opens by itself never stopped it. In a longer list, who scrolls to the end follows again,
 * also with a group open: the thread does that without asking `goesOn`. */
function useFollowing(open: boolean, byHand: boolean) {
  const thread = useThreadViewportStore(), was = useRef(open);
  useLayoutEffect(() => {
    const { element: { viewport: list }, scrollToBottom } = thread.getState();
    if (was.current !== open && list && goesOn(list, byHand)) scrollToBottom();
    was.current = open;
  }, [open, byHand, thread]);
}

/** A line that opens to what somebody reads: closed at first. `button`: what its button needs. */
function useGroup(onOpen: () => void) {
  const [open, setOpen] = useState(false), ref = useRef<HTMLDivElement>(null);
  useFollowing(open, true);
  useLayoutEffect(() => { if (open) ref.current!.scrollIntoView({ block: "nearest" }); }, [open]); // the last one opens under the edge
  return { open, ref, button: { type: "button", "data-group": true, "aria-expanded": open, onClick: () => { setOpen(!open); if (!open) onOpen(); } } as const };
}

/** A command that failed: its sign, and behind a click what it answered and what the agent did next. */
function Failed({ step, after, beside, onOpen }: { step: Step; after: Step | undefined; beside: boolean; onOpen: () => void }) {
  const { open, ref, button } = useGroup(onOpen), answer = step.failed!.answer;
  return (
    <div ref={ref} className={`${beside ? BESIDE : APART} items-start text-note`}>
      <time dateTime={step.at} className="flex min-h-[24px] items-center tabular-nums text-soft">{formatClock(step.at).slice(0, beside ? 5 : 8)}</time>
      <div className="min-w-0">
        <button {...button} title={`${step.tool ?? ""} ${step.text}`.trim()} className="flex min-h-[24px] w-full items-center gap-[0.4rem] text-left text-soft -outline-offset-2! hover:bg-wash hover:text-line">
          <Icon name="alert" className="text-bad" />
          <b className="shrink-0 font-semibold text-bad">Falhou</b>
          <span className="min-w-0 flex-1 truncate">{step.tool ? <b className="font-semibold text-line">{step.tool} </b> : null}{step.text}</span>
          <Icon name="caret" className={open ? "" : "-rotate-90"} />
        </button>
        {open ? (
          <div className="grid gap-[0.3rem] pb-[0.5rem] wrap-anywhere">
            <p>{answer ? "O comando não deu certo e respondeu:" : "O comando não deu certo e não respondeu nada."}</p>
            {answer ? <p className="whitespace-pre-wrap border-l border-rule pl-[0.7rem] text-soft">{answer}</p> : null}
            {after ? <p className="text-soft"><b className="font-semibold text-line">Depois: </b>{after.tool} {after.text}</p> : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** The commands between two sentences: one quiet line, until somebody opens it. */
function Fold({ steps, shown, onAll, onOpen }: { steps: Step[]; shown: number; onAll: () => void; onOpen: () => void }) {
  const { open, ref, button } = useGroup(onOpen), [commands, refused] = countOf(steps);
  return (
    <div ref={ref}>
      <button {...button} className={`${BESIDE} min-h-[24px] w-full items-center text-left text-note text-soft -outline-offset-2! hover:bg-wash hover:text-line`}>
        <Icon name="caret" className={`justify-self-end ${open ? "" : "-rotate-90"}`} />
        <span>{commands}{refused ? <>, <span className="font-semibold text-need">{refused}</span></> : null}</span>
      </button>
      {open ? <div className="pb-[0.4rem] pl-[3.3rem]"><Before count={steps.length - shown} onAll={onAll} />{steps.slice(-shown).map((step) => <StepLine key={step.id} step={step} />)}</div> : null}
    </div>
  );
}

type BlockProps = { stage: Stage; rows: Row[]; speaks: boolean; opens: boolean; newest: string | undefined; shown: number; onAll: () => void };
function StageBlock({ stage, rows, speaks, opens, newest, shown, onAll }: BlockProps) {
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? opens; // the newest one opens by itself and closes when the next begins, until someone decides
  useFollowing(open, chosen !== null);
  const count = rows.length, name = stageOf(stage.name);
  const took = stage.until ? minutesOf((new Date(stage.until).getTime() - new Date(stage.at).getTime()) / 60000).replace("agora", "menos de 1 min") : null;
  return (
    <MessagePrimitive.Root className="border-b border-hair">
      <button
        type="button"
        aria-expanded={open}
        disabled={!count}
        onClick={() => setChosen(!open)}
        className="flex min-h-[max(28px,2.4rem)] w-full items-center gap-[0.5rem] text-left -outline-offset-2! hover:bg-wash disabled:cursor-default disabled:hover:bg-transparent"
      >
        <Icon name="caret" className={`text-soft ${count ? (open ? "" : "-rotate-90") : "opacity-0"}`} />
        <span className="min-w-0 flex-1 truncate" title={name}>{stage.number ? <span className="text-soft">{stage.number}. </span> : null}{name}</span>
        <span className="shrink-0 text-note text-soft">{[took, formatClock(stage.at).slice(0, 5)].filter(Boolean).join(" · ")}</span>
      </button>
      {open && count ? (
        <div className={`pb-[0.6rem] ${speaks ? "" : "pl-[1.8rem]"}`}>
          <Before count={count - shown} onAll={onAll} />
          {rows.slice(-shown).map((row) => "folded" in row ? <Fold key={row.id} steps={row.folded} shown={shown} onAll={onAll} onOpen={() => setChosen(true)} />
            : row.step.failed ? <Failed key={row.id} step={row.step} after={afterOf(row.step, stage.steps)} beside={speaks} onOpen={() => setChosen(true)} />
            : isSentence(row.step) ? <Sentence key={row.id} step={row.step} newest={row.id === newest} /> : <StepLine key={row.id} step={row.step} beside={speaks} />)}
        </div>
      ) : null}
    </MessagePrimitive.Root>
  );
}

/** The run log of one task, stage by stage, read-only. It stays at the end while the end is in sight. Where the agent speaks, its
 * sentences are what shows, and the commands stay folded between them; one that never does shows each step. */
export default function Steps({ stages }: { stages: Stage[] }) {
  const [all, setAll] = useState(false);
  const messages = useMemo(() => stages.map(asMessage), [stages]);
  const { spoken, rows } = useMemo(() => {
    const spoken = stages.findLast(({ steps }) => steps.some(isSentence));
    return { spoken, rows: new Map(stages.map((stage) => [stage.id, { stage, rows: rowsOf(stage.steps, Boolean(spoken)) }])) };
  }, [stages]);
  const opens = [stages.findLast(({ steps }) => steps.length)?.id, spoken?.id], newest = spoken?.steps.findLast(isSentence)?.id;
  return (
    <ReadonlyThreadProvider messages={messages}>
      <ThreadPrimitive.Viewport tabIndex={0} aria-label="Passos da tarefa" className="scroll-thin min-h-[6rem] flex-1 select-text overflow-auto pr-[0.4rem] -outline-offset-2!">
        <ThreadPrimitive.Messages>
          {({ message }) => {
            const found = rows.get(message.id);
            return found ? <StageBlock {...found} speaks={Boolean(spoken)} opens={opens.includes(message.id)} newest={newest} shown={all ? Infinity : SHOWN} onAll={() => setAll(true)} /> : <></>;
          }}
        </ThreadPrimitive.Messages>
      </ThreadPrimitive.Viewport>
    </ReadonlyThreadProvider>
  );
}
