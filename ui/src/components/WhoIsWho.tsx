import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import type { Work } from "@/lib/bridge";
import { WORKS } from "@/lib/projects";

import { Icon } from "./Icon";
import { Sheet } from "./Sheet";

/** `head`: width in mm, to draw the ruler; null where nobody measured one. */
type Who = { work: Work | null; name: string; head: number | null; measure: string; nature: string; does: string; here: string };
const ALL: Who[] = [
  { work: "gardener", name: WORKS.gardener.ant, head: 1, measure: "cerca de 1 mm", nature: "A menor de todas, com a cabeça de cerca de 1 mm. Vive lá dentro, cuidando do fungo e das crias.", does: WORKS.gardener.does, here: "Olha de perto cada coisa nova, antes que um problema se espalhe." },
  { work: "carrier", name: WORKS.carrier.ant, head: 2, measure: "cerca de 2 mm", nature: "De tamanho médio, com a cabeça de cerca de 2 mm. Corta as folhas e leva para o ninho. A folha não é a comida: ela alimenta o fungo.", does: WORKS.carrier.does, here: "Traz o material e faz a tarefa crescer." },
  { work: "soldier", name: WORKS.soldier.ant, head: 3.2, measure: "mais de 3 mm", nature: "A maior, com a cabeça de mais de 3 mm e mandíbulas fortes. Defende o ninho.", does: WORKS.soldier.does, here: "Nada entra no projeto sem passar por ela." },
  { work: "scout", name: WORKS.scout.ant, head: null, measure: "sem medida só dela", nature: "Não achamos registro de um corpo só dela: é uma operária que sai na frente, procurando folhas.", does: WORKS.scout.does, here: "Sai sem folha, de antenas erguidas, e volta com o que achou." },
  { work: null, name: "O jardim", head: null, measure: "", nature: "O fungo que as saúvas cultivam com as folhas e que alimenta as crias.", does: "O que ficou pronto", here: "Cada bolinha é uma entrega." },
];

/** One ant of the page, for the scene to draw. */
export type Figure = {
  work: Work;
  /** Where it stands, in px of the page: its middle, and the ground under its feet. */
  x: number;
  ground: number;
  /** Of the real proportions among them; 1 is the size of the nest. */
  scale: number;
  /** 0 to 1: how much it is the chosen one, which stands out. */
  chosen: number;
  /** Seconds, for the movement. It stands still with little motion. */
  time: number;
};

/** The garden: 23 deliveries in a heap, always the same one. */
const HEAP = (() => {
  let seed = 4;
  const chance = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  return Array.from({ length: 23 }, () => {
    const angle = chance() * 2 * Math.PI, far = Math.sqrt(chance());
    return { x: Math.cos(angle) * far * 44, y: Math.abs(Math.sin(angle)) * far * 40, size: 5 + chance() * 5 };
  });
})();
function drawGarden(context: CanvasRenderingContext2D, { x, ground, scale, chosen, time }: Omit<Figure, "work">, inside: string) {
  context.fillStyle = inside;
  HEAP.forEach((ball, place) => {
    const size = ball.size * scale;
    context.beginPath();
    context.arc(x + ball.x * scale, ground - size - ball.y * scale * (1 + 0.02 * Math.sin(time * 1.6 + place)), size, 0, 2 * Math.PI);
    context.fill();
    context.globalAlpha = 0.5 + 0.45 * chosen;
    context.stroke();
    context.globalAlpha = 1;
  });
}

type Props = {
  /** Draws one ant. The bodies belong to the scene. */
  draw: (context: CanvasRenderingContext2D, figure: Figure) => void;
  /** Little motion: the figures stand still. */
  still: boolean;
};

/** "Quem é quem": the four ants in their real scale and the garden, one under the other, and of the chosen one what it does in nature and here. Arrows choose. */
export function WhoIsWho({ draw, still }: Props) {
  const [at, setAt] = useState(() => ALL.findIndex((who) => who.work === "carrier"));
  const [sources, setSources] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null), names = useRef<HTMLDivElement>(null), body = useRef<HTMLDivElement>(null), first = useRef<HTMLButtonElement>(null);
  const shown = useRef({ at, draw }); // the frames read the newest without starting again
  shown.current = { at, draw };

  useEffect(() => {
    const quiet = still, chosen = ALL.map((_, place) => Number(place === shown.current.at));
    let frame = 0, before = 0, time = 0, last = "";
    const paint = (stamp: number) => {
      frame = requestAnimationFrame(paint);
      const view = canvas.current, context = view?.getContext("2d"), width = view?.clientWidth ?? 0, height = view?.clientHeight ?? 0;
      if (!view || !context || !width || !height) return;
      const passed = Math.min(0.05, Math.max(0.001, (stamp - before) / 1000)), density = Math.min(2, window.devicePixelRatio || 1);
      before = stamp;
      const rows = [...names.current!.querySelectorAll("button")].map((row) => ({ top: row.parentElement!.offsetTop, tall: row.offsetHeight }));
      const { color: line, backgroundColor: inside } = getComputedStyle(view), key = [shown.current.at, width, height, density, line].join();
      if (quiet && key === last) return; // nothing moves, nothing is drawn
      last = key;
      if (!quiet) time += passed;
      if (view.width !== Math.round(width * density) || view.height !== Math.round(height * density)) Object.assign(view, { width: Math.round(width * density), height: Math.round(height * density) });
      const scale = Math.min(width / 172, rows[0].tall / 128);
      context.setTransform(density, 0, 0, density, 0, 0);
      context.clearRect(0, 0, width, height);
      Object.assign(context, { lineCap: "round", lineJoin: "round", strokeStyle: line, lineWidth: 1.1 });
      ALL.forEach(({ work }, place) => {
        const goal = Number(place === shown.current.at);
        chosen[place] = quiet ? goal : chosen[place] + (goal - chosen[place]) * (1 - Math.exp(-passed * 10));
        context.save();
        const spot = { x: width / 2, ground: rows[place].top + rows[place].tall - 10, scale: scale * (1 + 0.16 * chosen[place]), chosen: chosen[place], time };
        if (work) shown.current.draw(context, { work, ...spot });
        else drawGarden(context, spot, inside);
        context.restore();
      });
    };
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [still]);

  const choose = (place: number) => setAt((place + ALL.length) % ALL.length);
  const onKey = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    choose(at + step);
    names.current?.querySelectorAll("button")[(at + step + ALL.length) % ALL.length].focus();
  };
  return (
    <Sheet title="Quem é quem" icon="users" beside="no formigueiro" body={body} first={first} onKeyDown={onKey} inner="px-[0.5rem] py-[0.4rem]">
      <div ref={names} className="relative">
        <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute left-[0.3rem] top-0 h-full w-[8.6rem] bg-cave" />
        {ALL.map((one, place) => {
          const on = place === at;
          return (
            <div key={one.name} className={`relative rounded-control ${on ? "bg-chosen" : ""}`}>
              <button ref={on ? first : undefined} type="button" aria-expanded={on} onClick={() => choose(place)} className="grid min-h-[5.6rem] w-full content-center justify-items-start gap-[0.1rem] rounded-control py-[0.3rem] pl-[9.4rem] pr-[0.6rem] text-left -outline-offset-2!">
                <b className={`text-name font-semibold ${on ? "text-hot" : ""}`}>{one.name}</b>
                <span className="flex items-center gap-[0.5rem]"><Icon name={one.work ? WORKS[one.work].icon : "check"} className="shrink-0 text-soft" />{one.does}</span>
                <span className="flex items-center gap-[0.6rem] text-note text-soft empty:hidden">{one.head ? <i className="h-[6px] border border-t-0 border-line" style={{ width: one.head * 13 }} /> : null}{one.measure}</span>
              </button>
              {on ? <div className="grid gap-[0.3rem] px-[0.8rem] pb-[0.7rem] pt-[0.3rem]"><p>{one.here}</p><p><span className="text-note text-soft">Na natureza: </span>{one.nature}</p></div> : null}
            </div>
          );
        })}
      </div>
      <p className="px-[0.8rem] py-[0.6rem] text-note text-soft">
        O corpo é de verdade. A cor é invenção nossa: ela diz qual IA está trabalhando. <button type="button" aria-expanded={sources} onClick={() => setSources(!sources)} className="min-h-[24px] underline underline-offset-[3px] hover:text-line">Fontes</button>
        {sources ? <span className="block select-text wrap-anywhere">Wilson 1980, link.springer.com/doi/10.1007/BF00299520. Atta sexdens, en.wikipedia.org/wiki/Atta_sexdens.</span> : null}
      </p>
    </Sheet>
  );
}
