import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import type { Work } from "@/lib/bridge";
import { WORKS } from "@/lib/projects";

import { Icon } from "./Icon";
import { Modal } from "./Modal";
import { OutlineButton } from "./OutlineButton";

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
  /** Who is shown first: the ant whose sign was clicked. */
  first?: Work;
  /** Draws one ant. The bodies belong to the scene. */
  draw: (context: CanvasRenderingContext2D, figure: Figure) => void;
  /** Little motion: the figures stand still. */
  still: boolean;
  onClose: () => void;
};

/** "Quem é quem no formigueiro": the four ants in their real scale and the garden, what each does in nature and here. Arrows choose, Esc closes. */
export function WhoIsWho({ first = "carrier", draw, still, onClose }: Props) {
  const [at, setAt] = useState(() => ALL.findIndex((who) => who.work === first));
  const [sources, setSources] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null), names = useRef<HTMLDivElement>(null);
  const shown = useRef({ at, draw }); // the frames read the newest without starting again
  shown.current = { at, draw };

  useEffect(() => {
    const quiet = still || window.matchMedia("(prefers-reduced-motion: reduce)").matches, chosen = ALL.map((_, place) => Number(place === shown.current.at));
    let frame = 0, before = 0, time = 0, last = "";
    const paint = (stamp: number) => {
      frame = requestAnimationFrame(paint);
      const view = canvas.current, context = view?.getContext("2d"), width = view?.clientWidth ?? 0, height = view?.clientHeight ?? 0;
      if (!view || !context || !width || !height) return;
      const passed = Math.min(0.05, Math.max(0.001, (stamp - before) / 1000)), density = Math.min(2, window.devicePixelRatio || 1);
      before = stamp;
      const { color: line, backgroundColor: inside } = getComputedStyle(view), key = [shown.current.at, width, height, density, line].join();
      if (quiet && key === last) return; // nothing moves, nothing is drawn
      last = key;
      if (!quiet) time += passed;
      if (view.width !== Math.round(width * density) || view.height !== Math.round(height * density)) Object.assign(view, { width: Math.round(width * density), height: Math.round(height * density) });
      const ground = height - 16, column = width / ALL.length, scale = Math.min(column / 172, height / 150);
      context.setTransform(density, 0, 0, density, 0, 0);
      context.clearRect(0, 0, width, height);
      Object.assign(context, { lineCap: "round", lineJoin: "round", strokeStyle: line, lineWidth: 1.1, globalAlpha: 0.7 });
      context.beginPath();
      for (let x = 0; x <= width; x += 6) context.lineTo(x, ground + Math.sin(x * 0.013) * 1.6 + 1);
      context.stroke();
      context.globalAlpha = 1;
      ALL.forEach(({ work }, place) => {
        const goal = Number(place === shown.current.at);
        chosen[place] = quiet ? goal : chosen[place] + (goal - chosen[place]) * (1 - Math.exp(-passed * 10));
        context.save();
        const spot = { x: column * (place + 0.5), ground, scale: scale * (1 + 0.16 * chosen[place]), chosen: chosen[place], time };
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
  const who = ALL[at];
  return (
    <Modal label="Quem é quem no formigueiro" onClose={onClose} onKey={onKey} className="bg-cave">
      <div className="grid h-full grid-rows-[auto_minmax(0,1.5fr)_auto_auto_minmax(0,1fr)] overflow-y-auto px-[max(24px,5vw)] pb-[14px] pt-[16px]">
        <header className="flex items-center justify-between">
          <h2 className="text-title font-semibold">Quem é quem no formigueiro</h2>
          <OutlineButton icon="x" hotkey="Esc" aria-label="Fechar" onClick={onClose} />
        </header>
        <canvas ref={canvas} aria-hidden="true" onClick={(event) => choose(Math.floor((event.nativeEvent.offsetX / event.currentTarget.clientWidth) * ALL.length))} className="h-[min(100%,320px)] w-full bg-cave cursor-pointer self-end" />
        <div ref={names} className="grid grid-cols-5">
          {ALL.map((one, place) => (
            <button key={one.name} type="button" data-first={place === at || undefined} aria-pressed={place === at} onClick={() => choose(place)} className="group grid content-start justify-items-center gap-[0.3rem] rounded-control py-[0.6rem] text-soft">
              <span className="text-lead group-aria-pressed:font-semibold group-aria-pressed:text-hot">{one.name}</span>
              <span className="flex min-h-[1.4rem] items-center gap-[0.6rem] text-note">{one.head ? <i className="h-[6px] border border-t-0 border-line" style={{ width: one.head * 13 }} /> : null}{one.measure}</span>
            </button>
          ))}
        </div>
        <div aria-live="polite" className="mx-auto my-[1.2rem] grid min-h-[8.5rem] w-full max-w-[72rem] grid-cols-2 gap-[4rem] text-lead">
          <div><h3 className="mb-[0.4rem] text-read text-soft">Na natureza</h3><p>{who.nature}</p></div>
          <div>
            <h3 className="mb-[0.4rem] text-read text-soft">Aqui no app</h3>
            <p><b className="font-semibold text-hot"><Icon name={who.work ? WORKS[who.work].icon : "check"} className="mr-[0.4em] inline-block align-[-0.25em]" />{who.does}.</b> {who.here}</p>
          </div>
        </div>
        <footer className="flex min-h-[3.2rem] flex-wrap items-baseline justify-center gap-x-[1.2rem] gap-y-[0.3rem] self-end text-soft">
          O corpo é de verdade. A cor é invenção nossa: ela diz qual IA está trabalhando.
          <button type="button" aria-expanded={sources} onClick={() => setSources(!sources)} className="min-h-[24px] underline underline-offset-[3px] hover:text-line">Fontes</button>
          {sources ? <span className="basis-full select-text text-center">Wilson 1980, link.springer.com/doi/10.1007/BF00299520. Atta sexdens, en.wikipedia.org/wiki/Atta_sexdens.</span> : null}
        </footer>
      </div>
    </Modal>
  );
}
