import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";

import { ProjectCard } from "@/components/ProjectCard";
import { Tag } from "@/components/Tag";
import type { Work } from "@/lib/bridge";
import { plotsOf, type Inside, type Place } from "@/lib/farm";
import type { Look } from "@/lib/look";
import { Scene } from "@/scene/scene";
import type { Margin } from "@/scene/types";

type Props = {
  scene: RefObject<Scene | null>;
  places: Place[];
  look: Look;
  now: Date;
  /** The project the person is in, or null on the land. */
  inside: string | null;
  /** Whose nest to dig: the one of `inside`, or the one under the pointer, ahead of time. null while its tasks are not known. */
  nest: { place: Place; tasks: Inside[] } | null;
  /** The task that is open beside the nest. */
  picked: number | null;
  margins: { land: Margin; nest: Margin };
  /** The pointer is over this project of the land. */
  onNear: (id: string | null) => void;
  /** The land is near enough for the cards. */
  onClose: (near: boolean) => void;
  onEnter: (id: string) => void;
  onLeave: () => void;
  onPick: (issue: number) => void;
  onStar: (id: string) => void;
  onWork: (work: Work) => void;
  onFail: (message: string) => void;
};

/** The land and the nest. The scene draws and places; the cards and the names of the tasks are drawn here, in the boxes it gives. */
export function Farm(props: Props) {
  const { scene, places, look, now, inside, nest, picked, margins } = props;
  const stage = useRef<HTMLDivElement>(null), told = useRef(props);
  const [cards, setCards] = useState(new Map<string, HTMLElement>());
  const [tags, setTags] = useState(new Map<number, { box: HTMLElement; alone: boolean }>());
  useLayoutEffect(() => { told.current = props; });

  // These run in this order: the scene has to know a project before it goes into its nest.
  useLayoutEffect(() => {
    const onFail = (message: string) => told.current.onFail(message);
    const one = scene.current = new Scene(stage.current!, {
      land: {
        onPick: (id) => told.current.onNear(id), onEnter: (id) => told.current.onEnter(id), onStar: (id) => told.current.onStar(id), onFail,
        onNear: (boxes) => { setCards(new Map(boxes)); told.current.onClose(boxes.size > 0); },
      },
      nest: { onPick: (id) => told.current.onPick(id), onTags: (boxes) => setTags(new Map(boxes)), onLeave: () => told.current.onLeave(), onFail },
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
    scene.current!.show(plots, look, plot && nest ? { plot, chambers: nest.tasks } : null);
  }, [scene, plots, look, nest]);
  useLayoutEffect(() => {
    if (inside === null) scene.current!.leave();
    else if (ready) scene.current!.enter(inside);
  }, [scene, inside, ready]);
  useLayoutEffect(() => { scene.current!.nest.focus(picked); }, [scene, picked]);

  const tasks = new Map(nest?.tasks.map((task) => [task.id, task]));
  return (
    <>
      <div className="absolute inset-0"><div ref={stage} className="h-full" /></div>
      {[...cards].map(([id, box]) => {
        const place = places.find((one) => one.id === id);
        return place ? createPortal(<ProjectCard land={place.land} now={now} onEnter={() => props.onEnter(id)} />, box, id) : null;
      })}
      {[...tags].map(([id, { box, alone }]) => {
        const task = tasks.get(id);
        // The name of what is done shows only under the pointer: the keys reach it by the list of deliveries.
        return task ? createPortal(<Tag {...task} alone={alone} onWork={props.onWork} onOpen={task.state === "done" ? undefined : () => props.onPick(id)} className="max-w-[20rem]!" />, box, String(id)) : null;
      })}
    </>
  );
}
