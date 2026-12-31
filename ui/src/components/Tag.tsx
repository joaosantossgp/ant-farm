import type { ReactNode } from "react";

import { oneClick } from "@/lib/acts";
import { saysOf, tellsOf } from "@/lib/farm";
import { WORKS } from "@/lib/projects";
import { GARDEN } from "@/scene/soils";
import type { Leaf, Part } from "@/scene/types";

import { Icon, type IconName } from "./Icon";

/** The sign goes with the color: neither is the only cue. */
const LOOK: Partial<Record<Leaf["state"], { box: string; sign: string; icon: IconName }>> = {
  waits: { box: "border-need bg-need text-on-need font-semibold", sign: "", icon: "bell" },
  failed: { box: "border-bad bg-cave text-bad font-semibold", sign: "", icon: "alert" },
};
const RUNS = { box: "border-hot/65 bg-cave", sign: "text-hot", icon: "ant" as IconName };
const TIP = "pointer-events-none whitespace-nowrap rounded-full border border-edge bg-cave px-[0.8rem] py-[0.2rem] font-normal text-line";

/** What a task is, by its name and in a word or two. */
export const Tip = ({ leaf }: { leaf: Leaf }) => <>{leaf.title}<span className="text-soft">{` · ${tellsOf(leaf)}`}</span></>;
export const TIP_LOOK = TIP;

type Props = { leaf: Leaf; /** Its card is open. */ picked: boolean; onOpen: () => void; /** The pointer or the keys are on it, or left it. */ onPoint: (id: number | null) => void };
const lights = ({ leaf: { id }, onPoint }: Props) => ({ onPointerEnter: () => onPoint(id), onPointerLeave: () => onPoint(null), onFocus: () => onPoint(id), onBlur: () => onPoint(null) });

/** A task under the chamber where it is. Where its box is `alone` there is room for the sign only. */
export function Tag(props: Props) {
  const { leaf, picked, onOpen } = props, look = LOOK[leaf.state] ?? RUNS;
  return (
    <button
      type="button" aria-label={`${leaf.title}: ${saysOf(leaf)}`} title={leaf.original ?? undefined} aria-current={picked || undefined} onClick={oneClick(onOpen)} {...lights(props)}
      className={`part group relative flex h-[max(24px,1.9rem)] max-w-[15rem] items-center justify-center gap-[0.45em] rounded-full border pl-[0.55rem] pr-[0.75rem] in-[.few]:max-w-[11rem] in-[.alone]:w-[max(24px,1.9rem)] in-[.alone]:px-0 aria-[current]:outline-2 aria-[current]:outline-offset-1 aria-[current]:outline-line ${look.box}`}
    >
      <Icon name={leaf.state === "runs" && leaf.work ? WORKS[leaf.work].icon : look.icon} className={`shrink-0 ${look.sign}`} />
      <span className="truncate in-[.alone]:hidden">{leaf.title}</span>
      <span className={`absolute bottom-[calc(100%+3px)] left-1/2 hidden -translate-x-1/2 group-hover:block group-focus-visible:block ${TIP}`}><Tip leaf={leaf} /></span>
    </button>
  );
}

const MORE: Partial<Record<Leaf["state"], string>> = { waits: "border-need font-semibold text-need", failed: "border-bad font-semibold text-bad" };
/** Beside the first task of a chamber where there is no room for all of them: how many `leaves` more are there, the one that asks most first. */
export function More({ leaves, onOpen }: { leaves: Leaf[]; onOpen: () => void }) {
  const words = `mais ${leaves.length}`, names = leaves.map((leaf) => `${leaf.title}, ${saysOf(leaf)}`);
  return (
    <button
      type="button" onClick={onOpen} aria-label={`${words}: ${names.join("; ")}`} title={names.join("\n")}
      className={`part more flex h-[max(24px,1.9rem)] shrink-0 items-center whitespace-nowrap rounded-full border bg-cave px-[0.75rem] ${MORE[leaves[0].state] ?? "border-hot/65"}`}
    >
      {words}
    </button>
  );
}

/** Over a leaf that waits outside, for the keys, the pointer and a screen reader: the leaf itself is drawn. */
export function LeafName(props: Props) {
  const { leaf, picked, onOpen } = props;
  return (
    <button type="button" aria-label={`${leaf.title}: ${saysOf(leaf)}`} title={leaf.original ?? undefined} aria-current={picked || undefined} onClick={oneClick(onOpen)} {...lights(props)} className="part group relative block h-full w-full rounded-control">
      <span className={`absolute left-1/2 top-[calc(100%+3px)] hidden -translate-x-1/2 group-hover:block group-focus-visible:block ${TIP}`}><Tip leaf={leaf} /></span>
    </button>
  );
}

/** The name of a chamber, with how much was delivered there: a grain and its number, "?" when nobody knows, and nothing while it is being read.
 * `lost`: what belongs nowhere. `fronts`: how many have somebody there now. `lit`: whether the front that is open touches it; null: none is open. */
export function PartName({ name, delivered, tasks, fronts = 0, lit = null, lost = false, reading = false, open, onOpen }: Pick<Part, "name" | "delivered"> & { tasks: number; fronts?: number; lit?: boolean | null; lost?: boolean; reading?: boolean; open: boolean; onOpen: () => void }) {
  const pale = lit === false, crowd = fronts > 1 ? `${fronts} frentes` : "", much = delivered === null ? "entregas não lidas" : `${delivered} ${delivered === 1 ? "entrega" : "entregas"}`;
  const number: ReactNode = (lost && !delivered) || (reading && delivered === null) ? null : (
    <span className={`flex items-center gap-[0.3rem] font-normal tabular-nums ${pale ? "" : "text-soft"}`}><i className="h-[0.62rem] w-[0.62rem] rounded-full border border-cave" style={{ background: GARDEN.grain }} />{delivered ?? "?"}</span>
  );
  return (
    <button
      type="button" aria-expanded={open} onClick={onOpen} aria-label={[name, number ? much : "", tasks ? `${tasks} ${tasks === 1 ? "tarefa" : "tarefas"}` : "", crowd, lit ? "a frente aberta mexe aqui" : ""].filter(Boolean).join(", ")} title={`${name}${number ? `: ${much}` : ""}${crowd ? `\n${crowd} têm tarefas aqui agora` : ""}`}
      className={`part flex h-[max(24px,1.9rem)] max-w-full items-center gap-[0.5rem] rounded-full border bg-cave px-[0.8rem] hover:border-line aria-expanded:border-hot ${lost ? "border-dashed" : pale ? "" : "font-semibold"} ${lit ? "border-hot" : pale ? "border-rule text-faint" : lost ? "border-line/60" : "border-edge"}`}
    >
      <span className="min-w-0 truncate">{name}</span>{number}{crowd ? <small className={`shrink-0 text-note font-normal whitespace-nowrap ${pale ? "" : "text-soft"}`}>{crowd}</small> : null}
    </button>
  );
}
