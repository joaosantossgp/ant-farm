import { useEffect, useRef, useState } from "react";

import { Icon } from "@/components/Icon";
import { Key, OutlineButton } from "@/components/OutlineButton";
import { Segments } from "@/components/Segments";
import { useFocusBack, useFocusKept } from "@/components/useFocusBack";
import type { Act, Deed, Land } from "@/lib/bridge";
import { agoOf, fromOf, waitOf } from "@/lib/projects";
import { isReady, KINDS } from "@/lib/request";
import { useBoard } from "@/lib/usePoll";
import { lostOf } from "@/lib/day";
import { aboutOf, keyOf, unknownOf, waitingOf, type Waiting } from "@/lib/waiting";

import { Task } from "./Task";

/** Where a request opens: beside its nest, or on the "Mesa". */
export const Where = ({ desk, onChange }: { desk: boolean; onChange: (desk: boolean) => void }) => <Segments label="Onde abrir os pedidos" value={desk ? "desk" : "place"} onChange={(to) => { if ((to === "desk") !== desk) onChange(!desk); }} options={[{ value: "place", label: "No lugar" }, { value: "desk", label: "Mesa" }]} />;

type Props = {
  lands: Land[]; now: Date;
  /** The ones left for later, by `keyOf`. */
  later: ReadonlySet<string>; onLater: (one: Waiting) => void;
  acts: Act[]; unread: string | null; onAct: (project: number, issue: number, deed: Deed) => Promise<Act>; onAway: (project: number) => void;
  onClose: () => void;
  /** Which one it opens on. null: the first of its list. */
  first: { project: number; issue: number } | null;
  /** Back to requests in their place, with this one open there. */
  onPlace: (one: Waiting | undefined) => void;
};

/** "Mesa": everything that waits on one side, and the open one large beside it. The same card as beside the nest. */
export function Desk({ lands, now, later, onLater, acts, unread, onAct, onAway, onClose, first, onPlace }: Props) {
  const all = waitingOf(lands), ref = useRef<HTMLElement>(null), [chosen, setChosen] = useState<Waiting | null>(all.find(({ land, wait }) => land.index === first?.project && wait.issue === first.issue) ?? null); // as it was when a click brought it: what waits can change, and it stays
  useFocusBack(ref);
  useFocusKept(ref); // one that was answered goes away with its buttons, and the keys go on
  const groups = [
    { name: "Prontos para decidir", list: all.filter((one) => isReady(one.wait) && !later.has(keyOf(one))) },
    { name: "Falta explicação", list: all.filter((one) => !isReady(one.wait) && !later.has(keyOf(one))) },
    { name: "Ficaram para depois", list: all.filter((one) => later.has(keyOf(one))) },
  ].filter(({ list }) => list.length), order = groups.flatMap(({ list }) => list);
  const one = chosen ?? order[0] as Waiting | undefined, here = one && keyOf(one), at = order.findIndex((other) => keyOf(other) === here), land = one && (lands.find(({ index }) => index === one.land.index) ?? one.land);
  const [{ answer }] = useBoard(one?.land.index ?? null, null), board = answer?.error === null && answer.repo === one?.land.repo ? answer : null;
  const go = (to: number) => { if (order.length) setChosen(order[(to + order.length) % order.length]); };
  useEffect(() => { if (!chosen && one) setChosen(one); }, [one, chosen]);
  useEffect(() => { // of the page, and not of what has the keyboard: a button that was clicked and waits gives it up
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") { event.preventDefault(); return onClose(); }
    if (event.ctrlKey || event.altKey || event.metaKey || (event.target instanceof HTMLElement && event.target.matches("input, textarea"))) return;
    const choice = /^[1-9]$/.test(event.key) ? ref.current!.querySelectorAll<HTMLButtonElement>("[data-choice]")[Number(event.key) - 1] : null, by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (choice) choice.focus(); // and Enter is the click of the person
    else if (by) go(Math.max(at, 0) + by);
    else if (event.key === "Enter" && !(event.target instanceof HTMLElement && event.target.closest("button, a"))) return event.stopPropagation(); // the land behind enters a project with it
    else return;
    event.preventDefault();
  };
  return (
    <section ref={ref} tabIndex={-1} aria-label="O que espera você" className="part absolute inset-0 z-30 grid grid-cols-[21rem_minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] bg-ground outline-none!">
      <header className="col-span-2 flex items-center gap-[1rem] border-b border-rule px-screen py-[0.5rem]">
        <OutlineButton icon="arrow-left" hotkey="Esc" onClick={onClose}>Voltar</OutlineButton>
        <h2 className="text-lead font-semibold">O que espera você</h2>
        <p className="min-w-0 flex-1 truncate text-soft">{lostOf(unknownOf(lands))}</p><Where desk onChange={() => onPlace(one)} />
      </header>
      <nav aria-label="Pedidos" className="scroll-thin flex min-h-0 flex-col gap-[0.15rem] overflow-y-auto border-r border-rule bg-sky p-[0.6rem]">
        {groups.map(({ name, list }) => (
          <div key={name} className="grid gap-[0.15rem] pb-[0.6rem]">
            <h3 className="flex justify-between px-[0.6rem] py-[0.3rem] text-note text-soft"><span>{name}: {list.length}</span><span>{name === "Prontos para decidir" ? aboutOf(list) : ""}</span></h3>
            {list.map((item) => (
              <button key={keyOf(item)} type="button" aria-current={keyOf(item) === here || undefined} title={item.wait.title ?? undefined} onClick={() => setChosen(item)} className="flex items-start gap-[0.6rem] rounded-control border border-transparent px-[0.6rem] py-[0.4rem] text-left hover:bg-wash aria-[current]:border-hot aria-[current]:bg-chosen">
                <Icon name={KINDS[item.wait.questions[0]?.kind ?? item.wait.kind].icon} className="mt-[0.1em] shrink-0 text-need" />
                <span className="min-w-0 flex-1"><b className="line-clamp-2 font-semibold">{waitOf(item.wait)}</b><small className="block truncate text-note text-soft">{fromOf(item.land, item.wait)}{item.wait.since ? `, ${agoOf(item.wait.since, now)}` : ""}</small></span>
              </button>
            ))}
          </div>
        ))}
        {order.length ? <p className="mt-auto flex flex-wrap items-center gap-[0.4rem] px-[0.6rem] pt-[0.6rem] text-note text-soft"><Key>1</Key><Key>2</Key> escolhe, <Key>Enter</Key> responde, <Key>↓</Key> o próximo</p> : null}
      </nav>
      {one && land ? <Task key={here} big land={land} lands={lands} board={board} issue={one.wait.issue} now={now} acts={acts} unread={unread} onAct={(issue, deed) => onAct(one.land.index, issue, deed)} onAway={() => onAway(one.land.index)} onMoved={() => setChosen(order.find(({ land, wait }) => land.index === one.land.index && wait.issue === one.wait.issue) ?? order[0] ?? null)} onLater={at >= 0 && order.length > 1 ? () => { onLater(one); go(at + 1); } : undefined} />
        : <p className="grid place-items-center text-lead text-soft">Nada espera você agora</p>}
    </section>
  );
}
