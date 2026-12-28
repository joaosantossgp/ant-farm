import { AuiConfig, AuiProvider, DataRenderers, MessagePrimitive, ReadonlyThreadProvider, ThreadPrimitive, Tools, type ThreadMessage } from "@assistant-ui/react";
import { useMemo, useState } from "react";

import { Icon } from "@/components/Icon";
import type { Stage, Step } from "@/lib/bridge";
import { formatClock } from "@/lib/format";
import { minutesOf } from "@/lib/projects";

/** How many steps of a stage show at first, the newest: a run has hundreds, and each costs memory. */
const SHOWN = 60;

/** A stage of the driver as a message: what an agent did is a tool call, what the driver said is text. */
function asMessage(stage: Stage): ThreadMessage {
  return {
    id: stage.id,
    role: "assistant",
    createdAt: new Date(stage.at),
    status: { type: "complete", reason: "unknown" },
    metadata: { unstable_state: null, unstable_annotations: [], unstable_data: [], steps: [], custom: {} },
    content: stage.steps.map((step) => step.tool
      ? { type: "tool-call", toolCallId: step.id, toolName: step.tool, args: {}, argsText: step.text, isError: step.kind === "refused", result: null }
      : { type: "text", id: step.id, text: step.text }),
  };
}

function StepLine({ step }: { step: Step }) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-[0.7rem] py-[0.15rem] text-note">
      <time dateTime={step.at} className="tabular-nums text-soft">{formatClock(step.at)}</time>
      <div className="whitespace-pre-wrap wrap-anywhere text-soft">
        {step.kind === "refused" ? <b className="font-semibold text-need">Negado: </b> : null}
        {step.tool ? <b className="font-semibold text-line">{step.tool} </b> : null}
        {step.text}
      </div>
    </div>
  );
}

function StageBlock({ stage, steps, newest, before, onAll }: { stage: Stage; steps: Map<string, Step>; newest: boolean; before: number; onAll: () => void }) {
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? newest; // the newest one opens by itself and closes when the next begins, until someone decides
  const count = stage.steps.length;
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
        <span className="min-w-0 flex-1 truncate" title={stage.name}>{stage.number ? <span className="text-soft">{stage.number}. </span> : null}{stage.name}</span>
        <span className="shrink-0 text-note text-soft">{[took, formatClock(stage.at).slice(0, 5)].filter(Boolean).join(" · ")}</span>
      </button>
      {open && count ? (
        <div className="pb-[0.6rem] pl-[1.8rem]">
          {before ? <button type="button" onClick={onAll} className="min-h-[24px] text-note text-hot underline underline-offset-[3px]">Mostrar os {before} de antes</button> : null}
          <MessagePrimitive.Parts>
            {({ part }) => {
              const step = steps.get((part.type === "tool-call" ? part.toolCallId : part.type === "text" ? part.id : undefined) ?? "");
              return step ? <StepLine step={step} /> : <></>;
            }}
          </MessagePrimitive.Parts>
        </div>
      ) : null}
    </MessagePrimitive.Root>
  );
}

// The read-only thread looks for these two in what is around it, also when nothing is registered in them.
const SCOPES = AuiConfig({ tools: Tools({}), dataRenderers: DataRenderers() });

/** The run log of one task, stage by stage, read-only. It stays at the end while the end is in sight. */
export default function Steps({ stages: whole }: { stages: Stage[] }) {
  const [all, setAll] = useState(false);
  const stages = useMemo(() => (all ? whole : whole.map((stage) => ({ ...stage, steps: stage.steps.slice(-SHOWN) }))), [whole, all]);
  const messages = useMemo(() => stages.map(asMessage), [stages]);
  const byId = useMemo(() => new Map(stages.map((stage) => [stage.id, stage])), [stages]);
  const steps = useMemo(() => new Map(stages.flatMap((stage) => stage.steps.map((step) => [step.id, step]))), [stages]);
  const newest = stages.findLast((stage) => stage.steps.length)?.id;
  return (
    <AuiProvider config={SCOPES}>
      <ReadonlyThreadProvider messages={messages}>
        <ThreadPrimitive.Viewport tabIndex={0} aria-label="Passos da tarefa" className="scroll-thin min-h-[8rem] flex-1 select-text overflow-auto pr-[0.4rem] -outline-offset-2!">
          <ThreadPrimitive.Messages>
            {({ message }) => {
              const stage = byId.get(message.id);
              return stage ? <StageBlock stage={stage} steps={steps} newest={stage.id === newest} before={whole.find(({ id }) => id === stage.id)!.steps.length - stage.steps.length} onAll={() => setAll(true)} /> : <></>;
            }}
          </ThreadPrimitive.Messages>
        </ThreadPrimitive.Viewport>
      </ReadonlyThreadProvider>
    </AuiProvider>
  );
}
