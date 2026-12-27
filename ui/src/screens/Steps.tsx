import { AuiConfig, AuiProvider, DataRenderers, MessagePrimitive, ReadonlyThreadProvider, ThreadPrimitive, Tools, type ThreadMessage } from "@assistant-ui/react";
import { useMemo, useState } from "react";

import { Icon } from "@/components/Icon";
import type { Stage, Step } from "@/lib/bridge";
import { formatClock, formatMinutes } from "@/lib/format";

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
    <div className="flex gap-3 py-0.5">
      <time dateTime={step.at} className="shrink-0 font-mono text-xs leading-[18px] text-[var(--color-text-tertiary)]">{formatClock(step.at)}</time>
      <div className="min-w-0 flex-1 whitespace-pre-wrap wrap-anywhere text-[var(--color-text-secondary)]">
        {step.kind === "refused" ? <span className="font-medium text-[var(--color-state-warn)]">▲ Refused {step.tool} </span> : null}
        {step.kind === "tool" ? <span className="font-medium text-[var(--color-text-primary)]">{step.tool} </span> : null}
        {step.tool && step.text ? <span className="font-mono">{step.text}</span> : step.text}
      </div>
    </div>
  );
}

function StageBlock({ stage, steps, newest }: { stage: Stage; steps: Map<string, Step>; newest: boolean }) {
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? newest; // the newest one opens by itself and closes when the next begins, until someone decides
  const count = stage.steps.length;
  const took = stage.until ? formatMinutes((new Date(stage.until).getTime() - new Date(stage.at).getTime()) / 60000) : null;
  return (
    <MessagePrimitive.Root className="border-b border-[var(--color-border-subtle)]">
      <button
        type="button"
        aria-expanded={open}
        disabled={!count}
        onClick={() => setChosen(!open)}
        className="flex w-full items-baseline gap-2 py-1.5 text-left -outline-offset-1! enabled:cursor-pointer enabled:hover:bg-[var(--color-surface-3)]"
      >
        <Icon name={open && count ? "chevron-down" : "chevron-right"} size={12} className={`self-center ${count ? "" : "opacity-0"}`} />
        <span className="min-w-0 flex-1">
          {stage.number ? <span className="text-[var(--color-text-tertiary)]">Stage {stage.number} </span> : null}
          <span className="font-medium">{stage.name}</span>
        </span>
        <span className="shrink-0 text-xs text-[var(--color-text-tertiary)]">
          {[count ? `${count} ${count === 1 ? "line" : "lines"}` : null, took, formatClock(stage.at).slice(0, 5)].filter(Boolean).join(" · ")}
        </span>
      </button>
      {open && count ? (
        <div className="pb-2 pl-5">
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
export default function Steps({ stages }: { stages: Stage[] }) {
  const messages = useMemo(() => stages.map(asMessage), [stages]);
  const byId = useMemo(() => new Map(stages.map((stage) => [stage.id, stage])), [stages]);
  const steps = useMemo(() => new Map(stages.flatMap((stage) => stage.steps.map((step) => [step.id, step]))), [stages]);
  const newest = stages.findLast((stage) => stage.steps.length)?.id;
  return (
    <AuiProvider config={SCOPES}>
    <ReadonlyThreadProvider messages={messages}>
      <ThreadPrimitive.Viewport tabIndex={0} aria-label="Steps of the run" className="min-h-0 flex-1 overflow-auto max-md:min-h-48 pr-2 -outline-offset-1!">
        <ThreadPrimitive.Messages>
          {({ message }) => {
            const stage = byId.get(message.id);
            return stage ? <StageBlock stage={stage} steps={steps} newest={stage.id === newest} /> : <></>;
          }}
        </ThreadPrimitive.Messages>
      </ThreadPrimitive.Viewport>
    </ReadonlyThreadProvider>
    </AuiProvider>
  );
}
