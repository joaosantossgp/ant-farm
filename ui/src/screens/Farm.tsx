import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";

import { ProjectCard } from "@/components/ProjectCard";
import { LeafName, More, PartName, Tag, Tip, TIP_LOOK } from "@/components/Tag";
import { byNeed, plotsOf, type Nest, type Place } from "@/lib/farm";
import type { Look } from "@/lib/look";
import { Scene } from "@/scene/scene";
import type { Margin, NestTags } from "@/scene/types";

type Props = {
  scene: RefObject<Scene | null>;
  places: Place[];
  look: Look;
  now: Date;
  /** The project the person is in, or null on the land. */
  inside: string | null;
  /** Whose nest to dig: the one of `inside`, or the one under the pointer, ahead of time. null while its parts are not known. */
  nest: { place: Place; inside: Nest } | null;
  /** The task that is open beside the nest. */
  picked: number | null;
  /** The part whose panel is open, null for what belongs nowhere; undefined: none. */
  part: string | null | undefined;
  /** The part whose chamber is seen from near, and what lies at its right meanwhile. */
  chamber: { part: string | null; right: number } | null;
  /** How many fronts have somebody in each part, and the parts that the open one touches: null when none is open, or nobody knows them. */
  crowd: ReadonlyMap<string, number>; lit: ReadonlySet<string | null> | null;
  margins: { land: Margin; nest: Margin };
  /** The pointer is over this project of the land. */
  onNear: (id: string | null) => void;
  /** The land is near enough for the cards. */
  onClose: (near: boolean) => void;
  onEnter: (id: string) => void;
  onLeave: () => void;
  onPick: (issue: number) => void;
  onPart: (id: string | null) => void;
  onStructure?: (id: string) => void;
  onStar: (id: string) => void;
  onFail: (message: string) => void;
};

const NO_TAGS: NestTags = { parts: new Map(), leaves: new Map() };

/** The land and the nest. The scene draws and places; the cards and the names of parts and tasks are written here, in the boxes it gives. */
export function Farm(props: Props) {
  const { scene, places, look, now, inside, nest, picked, chamber, crowd, lit, margins } = props;
  const stage = useRef<HTMLDivElement>(null), told = useRef(props);
  const [cards, setCards] = useState(new Map<string, HTMLElement>());
  const [tags, setTags] = useState(NO_TAGS), [over, setOver] = useState<number | null>(null), tip = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => { told.current = props; });

  // These run in this order: the scene has to know a project before it goes into its nest.
  useLayoutEffect(() => {
    const onFail = (message: string) => told.current.onFail(message);
    const one = scene.current = new Scene(stage.current!, {
      land: {
        onPick: (id) => told.current.onNear(id), onEnter: (id) => told.current.onEnter(id), onStar: (id) => told.current.onStar(id), onFail,
        onNear: (boxes) => { setCards(new Map(boxes)); told.current.onClose(boxes.size > 0); },
      },
      nest: {
        onPick: (id) => told.current.onPick(id), onPart: (id) => told.current.onPart(id), onTags: setTags, onLeave: () => told.current.onLeave(), onFail,
        onOver: (id, x, y) => { setOver(id); if (id !== null) Object.assign(tip.current!.style, { left: `clamp(9rem, ${x}px, 100vw - 9rem)`, top: `max(6.6rem, ${y - 14}px)` }); },
      },
    });
    return () => { one.stop(); scene.current = null; };
  }, [scene]);
  const { land: around, nest: beside } = margins;
  useLayoutEffect(() => { scene.current!.land.margin = around; }, [scene, around.left, around.top, around.right, around.bottom]); // eslint-disable-line
  useLayoutEffect(() => { scene.current!.nest.margin = beside; }, [scene, beside.left, beside.top, beside.right, beside.bottom]); // eslint-disable-line
  const plots = useMemo(() => plotsOf(places), [places]);
  const ready = inside === null || nest?.place.id === inside;
  useLayoutEffect(() => {
    const plot = plots.find(({ id }) => id === nest?.place.id);
    scene.current!.show(plots, look, plot && nest ? { plot, inside: nest.inside } : null);
  }, [scene, plots, look, nest]);
  useLayoutEffect(() => {
    if (inside === null) scene.current!.leave();
    else if (ready) scene.current!.enter(inside);
  }, [scene, inside, ready]);
  useLayoutEffect(() => { scene.current!.nest.focus(picked); }, [scene, picked]);
  useLayoutEffect(() => { scene.current!.nest.near(chamber?.part, chamber?.right); }, [scene, chamber?.part, chamber?.right]);

  useLayoutEffect(() => { scene.current!.nest.fit(); }, [scene, tags, nest, look, lit]);

  const { parts = [], lost, leaves = [], nowhere = "", reading = false } = nest?.inside ?? {}, pointed = leaves.find(({ id }) => id === over);
  const point = (id: number | null) => scene.current?.nest.point(id), open = (id: number) => ({ picked: id === picked, onOpen: () => props.onPick(id), onPoint: point });
  return (
    <>
      <div className="absolute inset-0"><div ref={stage} className="h-full" /></div>
      <p ref={tip} hidden={!pointed} aria-hidden="true" className={`fixed z-10 -translate-x-1/2 -translate-y-full ${TIP_LOOK}`}>{pointed ? <Tip leaf={pointed} /> : null}</p>
      {[...cards].map(([id, box]) => {
        const place = places.find((one) => one.id === id);
        return place ? createPortal(<ProjectCard land={place.land} now={now} onEnter={() => props.onEnter(id)} />, box, id) : null;
      })}
      {[...tags.parts].flatMap(([id, { name, tasks }]) => {
        const part = parts.find((one) => one.id === id), here = leaves.filter((leaf) => leaf.part === id && (leaf.state === "runs" || leaf.state === "waits" || leaf.state === "failed")).sort(byNeed);
        return [
          createPortal(<PartName name={part?.name ?? nowhere} delivered={(part ?? lost)?.delivered ?? null} tasks={here.length} fronts={id === null ? 0 : crowd.get(id)} lit={lit && lit.has(id)} lost={!part} reading={reading} open={props.part === id} onOpen={() => (part && props.onStructure ? props.onStructure(id!) : props.onPart(id))} />, name, `name ${id}`),
          createPortal(<>{here.map((leaf) => <Tag key={leaf.id} leaf={leaf} {...open(leaf.id)} />)}{here.length > 1 ? <More leaves={here.slice(1)} onOpen={() => props.onPart(id)} /> : null}</>, tasks, `tasks ${id}`),
        ];
      })}
      {[...tags.leaves].map(([id, box]) => { const leaf = leaves.find((one) => one.id === id); return leaf ? createPortal(<LeafName leaf={leaf} {...open(id)} />, box, `leaf ${id}`) : null; })}
    </>
  );
}
