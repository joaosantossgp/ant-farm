import { useEffect, useMemo, useState } from "react";

import { Bar, BarButton, OutlineButton } from "@/components/OutlineButton";
import { ProjectCard } from "@/components/ProjectCard";
import { ProjectList } from "@/components/ProjectList";
import { Search, type PageFunction } from "@/components/Search";
import { Settings } from "@/components/Settings";
import { SmallMap } from "@/components/SmallMap";
import { Tag } from "@/components/Tag";
import { WhoIsWho, type Figure } from "@/components/WhoIsWho";
import type { Land, Work } from "@/lib/bridge";
import example from "@/lib/land.example.json";
import { useLook } from "@/lib/look";

const EXAMPLE = example.projects as unknown as Land[]; // tests/test_land.py holds its shape
const NOW = new Date("2030-01-08T15:00:00-03:00"); // of the example
const COUNTS = [0, 1, EXAMPLE.length, 40];
/** The seven soils at the grass, dark and light, to see the parts over them. Invented here: the real ones live in the scene. */
const SOILS = [["#703921", "#c58467"], ["#875432", "#dea27c"], ["#7b5a2a", "#d1a874"], ["#4e4740", "#9a938a"], ["#363029", "#8b827a"], ["#705d46", "#dfc7ad"], ["#5f6158", "#aeb0a6"]];
const LONG = "Um nome comprido de tarefa que não cabe em lugar nenhum da tela";

/** The ants come with the scene (#29): until then a plain shape of the right size, so the page can be looked at. */
function standIn(context: CanvasRenderingContext2D, { work, x, ground, scale, chosen, time }: Figure) {
  const size = { gardener: 0.6, carrier: 1, soldier: 1.4, scout: 0.96 }[work] * scale;
  context.globalAlpha = 0.5 + 0.5 * chosen;
  context.beginPath();
  context.ellipse(x, ground - 26 * size, 44 * size, (24 + Math.sin(time * 2)) * size, 0, 0, 2 * Math.PI);
  context.stroke();
}

/** Every part of the new look, in every state of the invented example, on the whole window. The look chosen here is kept, as the person's. */
export function Parts({ onClose }: { onClose: () => void }) {
  const [look, setLook, problem] = useLook();
  const [count, setCount] = useState(EXAMPLE.length);
  const [open, setOpen] = useState<"list" | "settings" | "search" | null>(null);
  const [who, setWho] = useState<Work | null>(null);
  const [map, setMap] = useState(false);
  const [near, setNear] = useState<number | null>(null);
  const [told, setTold] = useState("");

  const projects = useMemo(() => Array.from({ length: count }, (_, index): Land => {
    const land = EXAMPLE[index % EXAMPLE.length];
    return index < EXAMPLE.length ? land : { ...land, index, name: `${land.name} ${Math.floor(index / EXAMPLE.length) + 1}` };
  }), [count]);
  const close = () => setOpen(null);
  const enter = (index: number) => { close(); setTold(`Enter ${projects[index].name}`); };
  const functions: PageFunction[] = [
    { name: "Do seu jeito", icon: "gear", words: "ajustes cores letra modo claro escuro", run: () => setOpen("settings") },
    { name: "Lista de projetos", icon: "list", run: () => setOpen("list") },
    { name: "Mapa", icon: "grid", run: () => setMap(true) },
    { name: "Quem é quem", icon: "users", words: "formigas saúvas formigueiro", run: () => setWho("carrier") },
  ];
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || (event.target instanceof HTMLElement && event.target.matches("input, select"))) return;
      const act = { l: () => setOpen("list"), m: () => setMap(!map), "/": () => setOpen("search"), Escape: () => (map ? setMap(false) : onClose()) }[event.key];
      if (!act) return;
      event.preventDefault(); // or the letter is typed in the field that opens
      act();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const waits = projects.filter((land) => land.waits.length).length;

  return (
    <div className="part fixed inset-0 z-50 bg-sky">
      <div className="absolute left-screen top-[14px] flex items-center gap-[0.6rem]">
        <OutlineButton icon="list" hotkey="L" aria-expanded={open === "list"} onClick={() => setOpen(open === "list" ? null : "list")}>Lista</OutlineButton>
        <OutlineButton icon="arrow-left" hotkey="Esc" onClick={onClose}>Leave the parts</OutlineButton>
        <Bar label="How many projects">{COUNTS.map((many) => <BarButton key={many} aria-pressed={count === many} onClick={() => setCount(many)}>{many}</BarButton>)}</Bar>
        <span role="status" className="text-soft">{told || (near === null ? "Invented projects" : `In hand: ${projects[near]?.name}`)}</span>
      </div>
      <div className="absolute right-screen top-[14px] z-20 flex gap-[0.6rem]">
        <OutlineButton icon="search" hotkey="/" aria-label="Procurar" onClick={() => setOpen("search")} />
        <OutlineButton icon="gear" aria-label="Do seu jeito" title="Do seu jeito" aria-expanded={open === "settings"} onClick={() => setOpen(open === "settings" ? null : "settings")} />
        <SmallMap open={map} onOpen={setMap} waits={waits}><p className="h-[200px] w-[360px] p-panel text-soft">The drawing of the scene goes here.</p></SmallMap>
      </div>

      <main className="scroll-thin absolute inset-x-0 bottom-0 top-[calc(28px+var(--spacing-control))] grid content-start gap-[1.4rem] overflow-y-auto px-screen pb-[2rem]">
        <section aria-label="Tags over the seven soils" className="grid grid-cols-[repeat(auto-fit,minmax(21rem,1fr))]">
          {SOILS.map(([wet, dry]) => (
            <div key={wet} className="flex min-w-0 flex-wrap content-start gap-[0.5rem] p-[0.8rem]" style={{ background: look.mode === "dark" ? wet : dry }}>
              {(["scout", "carrier", "soldier", "gardener", null] as const).map((work) => <Tag key={work} title="Mapa do terreno" state="runs" work={work} ai={work ? "Demo A" : null} time="23 min" onWork={setWho} />)}
              <Tag title={LONG} state="waits" work={null} ai={null} time={null} />
              <Tag title="Juntar repetidas" state="failed" work={null} ai={null} time={null} />
              <Tag title="Modo claro" state="queued" work={null} ai={null} time={null} />
              <Tag title="Avisos na tela" state="done" work={null} ai={null} time={null} />
              {(["runs", "waits", "failed", "queued", "done"] as const).map((state) => <Tag key={state} title="Só o sinal" state={state} work="carrier" ai="Demo A" time="3 min" alone onWork={setWho} />)}
            </div>
          ))}
        </section>
        <div className="flex flex-wrap gap-[1rem]">
          <Bar label="Zoom"><BarButton icon="minus" aria-label="Afastar" /><BarButton icon="plus" aria-label="Aproximar" /><BarButton hotkey="0">Ver tudo</BarButton></Bar>
          <Bar label="O que dá para fazer aqui"><BarButton icon="leaf">Fila</BarButton><BarButton icon="history">Entregas</BarButton><BarButton icon="coins">Limite</BarButton><BarButton icon="users" onClick={() => setWho("carrier")}>Quem é quem</BarButton><BarButton icon="search" hotkey="/" onClick={() => setOpen("search")}>Procurar</BarButton></Bar>
        </div>
        <section aria-label="Cards" className="flex flex-wrap items-start gap-[1rem]">
          {projects.map((land) => <div key={land.index} className="grid gap-[0.3rem]"><b className="font-semibold">{land.name}</b><ProjectCard land={land} now={NOW} onEnter={enter} /></div>)}
        </section>
      </main>

      {open === "list" ? <ProjectList projects={projects} now={NOW} stars={[0, 3]} onEnter={enter} onNear={setNear} onClose={close} /> : null}
      {open === "settings" ? <Settings look={look} onChange={setLook} onClose={close} problem={problem} /> : null}
      {open === "search" ? <Search projects={projects} functions={functions} onProject={enter} onTask={(task) => setTold(`Task ${task.issue} of ${task.land.name}`)} onClose={close} /> : null}
      {who ? <WhoIsWho first={who} draw={standIn} still={look.motion === "little"} onClose={() => setWho(null)} /> : null}
    </div>
  );
}
