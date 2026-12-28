import { oneClick } from "@/lib/acts";
import type { Work } from "@/lib/bridge";
import { aiOf, WORKS } from "@/lib/projects";

import { Icon } from "./Icon";

/** The sign goes with the color: neither is the only cue. */
const LOOK = {
  runs: { box: "border-hot", sign: "text-hot", icon: "ant" },
  waits: { box: "border-need bg-need text-on-need font-semibold", sign: "", icon: "bell" },
  failed: { box: "border-bad text-bad font-semibold", sign: "", icon: "alert" },
  queued: { box: "border-edge", sign: "text-soft", icon: "leaf" },
  done: { box: "border-edge", sign: "text-soft", icon: "check" },
} as const;

type Props = {
  title: string;
  state: keyof typeof LOOK;
  /** The sign of a task that runs. null: the kind is not known, and it is a plain ant. */
  work: Work | null;
  /** Of a task that runs only. null: nobody named it, and the card of the task says so. */
  ai: string | null;
  /** How long it runs, in words. */
  time: string | null;
  /** There is no room: only the sign, and the rest with the pointer or the focus. */
  alone?: boolean;
  /** The sign was asked what it means. */
  onWork?: (work: Work) => void;
  /** The task was asked for. */
  onOpen?: () => void;
  className?: string;
};

/** The name of a task over the soil: a round plate with the sign of the work. */
export function Tag({ title, state, work, ai, time, alone = false, onWork, onOpen, className = "" }: Props) {
  const look = LOOK[state], runs = state === "runs", kind = runs ? work : null;
  const sign = <Icon name={kind ? WORKS[kind].icon : look.icon} className={look.sign} />;
  const rest = alone ? "hidden group-hover:flex group-focus-within:flex group-focus:flex" : "flex";
  return (
    <div
      tabIndex={alone && !kind && !onOpen ? 0 : undefined}
      aria-label={alone ? title : undefined}
      role={alone ? "group" : undefined}
      className={`part group relative inline-flex max-w-full items-center justify-center gap-[0.5em] whitespace-nowrap rounded-full border ${look.box.includes("bg-") ? "" : "bg-cave"} ${look.box} ${alone ? "h-[max(28px,2.2rem)] min-w-[max(28px,2.2rem)] hover:px-[0.8rem] focus-within:px-[0.8rem] focus:px-[0.8rem]" : "min-h-[max(26px,calc(1.4rem+0.46rem*var(--air)))] px-[0.8rem]"} ${className}`}
    >
      {kind && onWork
        ? <button type="button" aria-label={`${WORKS[kind].does}: quem é a ${WORKS[kind].ant}`} title={`${WORKS[kind].does}. Quem é ela?`} onClick={() => onWork(kind)} className="relative z-10 grid min-h-[24px] min-w-[24px] place-items-center rounded-full">{sign}</button>
        : sign}
      {onOpen ? <button type="button" aria-label={title} title={title} onClick={oneClick(onOpen)} className="absolute inset-0 rounded-full" /> : null}
      <span className={`${rest} min-w-0`}><span className="truncate">{title}</span></span>
      {runs ? <span className={`${rest} gap-[0.55em] text-note text-soft`}>{ai ? <span>{aiOf(ai)}</span> : null}{time ? <span className="tabular-nums">{time}</span> : null}</span> : null}
    </div>
  );
}
