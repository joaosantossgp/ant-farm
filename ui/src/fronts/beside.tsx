/** "Ao lado do ninho": the fronts take the place of the list of the day, and the one that is open lights in the nest what it touches. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { Tag } from "@/components/Tag";
import { Scene } from "@/scene/scene";
import type { Inside, Leaf, Look, Margin, NestTags, Plot } from "@/scene/types";

import { factsOf, PARTS, type Front } from "./data";
import { Blocks, CLOSED, Detail, Left, runsLine, stuckLine, waitsLine, type Shown } from "./parts";

const NONE: NestTags = { parts: new Map(), leaves: new Map() }, WIDE = 372, SHEET = 390;
const PLOTS: Plot[] = [{ id: "ant-farm", name: "Ant Farm", soil: "terra-roxa", star: 0, running: [], needs: null, line: null, dim: false }];

function Nest({ fronts, open, mode, margin, onOpen }: Pick<Shown, "fronts" | "open" | "mode" | "onOpen"> & { margin: Margin }) {
  const stage = useRef<HTMLDivElement>(null), scene = useRef<Scene | null>(null), [tags, setTags] = useState(NONE), [still, setStill] = useState(true), told = useRef(onOpen);
  useLayoutEffect(() => { told.current = onOpen; });
  const look = useMemo<Look>(() => ({ mode, motion: still ? "little" : "normal", letter: 14, spacing: "normal" }), [mode, still]);
  const leaves = useMemo(() => fronts.flatMap(({ tasks }) => tasks.filter(({ state }) => state !== "done").map((task): Leaf => ({ id: task.id, title: task.title, part: task.part, state: task.state as Leaf["state"], work: task.work ?? null, ai: "claude", cut: task.state === "queued" ? 0 : Math.min(0.8, (task.minutes ?? 40) / 60) }))), [fronts]);
  const inside = useMemo<Inside>(() => ({ parts: PARTS.map(([name, size, delivered]) => ({ id: name, name, size, delivered, recent: 0 })), lost: { delivered: 0, recent: 0 }, leaves }), [leaves]);
  const whose = (id: number) => fronts.find(({ tasks }) => tasks.some((task) => task.id === id))!.id;
  useLayoutEffect(() => {
    const one = scene.current = new Scene(stage.current!, { land: { onFail: (why) => console.error(why) }, nest: { onPick: (id) => told.current(whose(id)), onTags: setTags, onFail: (why) => console.error(why) } });
    return () => { one.stop(); scene.current = null; };
  }, []); // eslint-disable-line -- once
  useLayoutEffect(() => { scene.current!.nest.margin = margin; }, [margin]);
  useLayoutEffect(() => { scene.current!.show(PLOTS, look, { plot: PLOTS[0], inside }); scene.current!.enter("ant-farm"); }, [look, inside]);
  useEffect(() => { const time = setTimeout(() => setStill(false), 900); return () => clearTimeout(time); }, []);
  const front = fronts.find(({ id }) => id === open), mine = new Set(front?.tasks.filter(({ state }) => state !== "done").map(({ part }) => part)), first = front?.tasks.find(({ state }) => state === "runs" || state === "waits" || state === "failed");
  useLayoutEffect(() => { scene.current!.nest.focus(first?.id ?? null); }, [first?.id]);
  useLayoutEffect(() => { scene.current!.nest.fit(); }, [tags, open]);
  /** How many fronts have somebody in this chamber now. */
  const at = (part: string) => fronts.filter(({ tasks }) => tasks.some((task) => task.part === part && (task.state === "runs" || task.state === "waits" || task.state === "failed"))).length;
  return <>
    <div className="absolute inset-0"><div ref={stage} className="h-full" /></div>
    {[...tags.parts].flatMap(([id, { name, tasks }]) => {
      if (id === null) return [];
      const on = !front || mine.has(id), here = leaves.filter((leaf) => leaf.part === id && leaf.state !== "queued" && (!front || whose(leaf.id) === front.id)), many = at(id);
      return [
        createPortal(<span className={`part flex h-[max(24px,1.9rem)] items-center gap-[0.5em] whitespace-nowrap rounded-full border bg-cave px-[0.8rem] ${front && on ? "border-hot font-semibold" : "border-edge"} ${on ? "" : "opacity-45"}`}>{id}{many > 1 ? <small className="text-note font-normal text-soft">{many} frentes</small> : null}</span>, name, `name ${id}`),
        createPortal(<>{here.map((leaf) => <Tag key={leaf.id} leaf={leaf} picked={leaf.id === first?.id} onOpen={() => onOpen(whose(leaf.id))} onPoint={(point) => scene.current?.nest.point(point)} />)}</>, tasks, `tasks ${id}`),
      ];
    })}
  </>;
}

function Row({ front, on, onOpen }: { front: Front; on: boolean; onOpen: () => void }) {
  const facts = factsOf(front);
  return (
    <button type="button" aria-expanded={on} onClick={onOpen} className={`grid w-full gap-[0.1rem] rounded-control border px-[0.65rem] py-[0.3rem] text-left -outline-offset-2! hover:bg-wash ${on ? "border-hot bg-chosen" : "border-transparent"}`}>
      <span className="flex items-baseline justify-between gap-[0.5rem]"><b className="truncate font-semibold">{front.name}</b><Left {...facts} /></span>
      <small className="truncate text-note text-soft" title={front.gain}>{front.gain}</small>
      <Blocks front={front} className="my-[0.2rem] h-[0.45rem]" />
      {waitsLine(facts)}{facts.stuck?.bad ? stuckLine(facts) : null}{runsLine(facts)}{facts.stuck && !facts.stuck.bad ? stuckLine(facts) : null}
      {facts.closed ? <span className="text-soft">{CLOSED}</span> : null}
    </button>
  );
}

export function Beside({ fronts, open, onOpen, mode, loose }: Shown) {
  const chosen = fronts.find(({ id }) => id === open), margin = useMemo<Margin>(() => ({ left: WIDE + 18, top: 12, right: chosen ? SHEET + 18 : 0, bottom: 12 }), [!chosen]); // eslint-disable-line
  return (
    <div className="relative h-full">
      <Nest fronts={fronts} open={open} mode={mode} margin={margin} onOpen={onOpen} />
      <aside aria-label="Frentes" style={{ width: WIDE }} className="absolute bottom-screen left-screen top-screen flex flex-col">
        <div className="flex max-h-full min-h-0 flex-col rounded-panel border border-frame bg-cave shadow-panel">
          <div className="scroll-thin grid min-h-0 gap-[0.05rem] overflow-y-auto p-[0.35rem]">{fronts.map((front) => <Row key={front.id} front={front} on={front.id === open} onOpen={() => onOpen(front.id === open ? null : front.id)} />)}</div>
          {loose ? <div className="shrink-0 border-t border-rule px-[0.9rem] py-[0.4rem]">{loose}</div> : null}
        </div>
      </aside>
      {chosen ? <div style={{ width: SHEET }} className="absolute bottom-screen right-screen top-screen flex flex-col"><Detail key={chosen.id} front={chosen} onClose={() => onOpen(null)} /></div> : null}
    </div>
  );
}
