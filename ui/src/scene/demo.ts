/** The scene with invented projects, for `scene.html`. In the address: ?projects=40&mode=light&motion=little&letter=16&spacing=normal&soil=areia */
import "../index.css";
import "./demo.css";

import { Scene } from "./scene.ts";
import { SOILS } from "./soils.ts";
import type { Body, Chamber, Look, Plot } from "./types.ts";

const asked = new URLSearchParams(location.search);
export const look: Look = {
  mode: asked.get("mode") === "light" ? "light" : "dark", motion: asked.get("motion") === "little" ? "little" : "normal",
  letter: Number(asked.get("letter") ?? 12.8), spacing: (asked.get("spacing") ?? "wide") as Look["spacing"],
  land: (asked.get("land") ?? "today") as Look["land"], lights: (asked.get("lights") ?? "relief,foot,cast,grain,grade,dust").split(",") as Look["lights"],
};
document.documentElement.style.fontSize = `${look.letter}px`;

const NAMES = `Vendas,Oficina,Relatórios,Estudos,Site,Finanças,Casa,Fotos,Leitura,Viagem,Receitas,Música,Clientes,Loja,Pesquisa,Blog,Livros,Horta,Inglês,Academia,Contas,Carro,Mudança,Presentes,Cursos,Podcast,Vídeos,Contratos,Impostos,Jogos,Mapas,Bicicleta,Reforma,Cachorro,Cardápio,Saúde,Documentos,Senhas,Família,Aulas`.split(",");
/** How many run, in the order of NAMES. */
const RUNNING = [4, 6, 1, 2, 0, 3, 1, 1, 0, 0, 0, 0, 1, 2, 3, 1];
const ASKS: Record<number, string> = { 2: "Qual das duas capas?", 6: "Começo pela pia?", 12: "Posso enviar a carta?", 13: "Pode entrar?" };
const STARS = [0, 1, 5], WORKS: Body[] = ["carrier", "scout", "gardener", "soldier", null], AIS = ["Claude", "Codex", "Gemini", "Local", "Uma nova", null];
const TASKS = ["Filtro por data", "Gráfico de vendas", "Tabela de preços", "Busca por nome", "Tela de entrada", "Conferir totais", "Menu do lado", "Aviso de atraso"];

export const plots: Plot[] = Array.from({ length: Number(asked.get("projects") ?? 40) }, (_, i) => ({
  id: `invented-${i}`, name: NAMES[i] ?? `Projeto ${i + 1}`, soil: asked.get("soil") ?? Object.keys(SOILS)[(i * 3) % 7], star: STARS.includes(i) ? STARS.indexOf(i) : null,
  running: Array.from({ length: RUNNING[i] ?? 0 }, (_, j) => ({ work: WORKS[(i + j) % 5], ai: AIS[(i * 2 + j) % 6] })),
  needs: ASKS[i] ? "question" : i === 7 ? "failed" : null, line: ASKS[i] ?? (i === 7 ? "Juntar repetidas parou" : null), dim: false,
}));
/** `count` tasks with a chamber, of every state, and `queued` leaves. */
export const tasks = (count: number, queued = 3): Chamber[] => Array.from({ length: count + queued }, (_, i) => ({
  id: 100 + i, title: TASKS[i % 8] + (i > 7 ? ` ${Math.floor(i / 8) + 1}` : ""), state: i >= count ? "queued" : (["runs", "runs", "waits", "runs", "done", "failed"] as const)[i % 6], work: WORKS[i % 5], ai: AIS[i % 6],
}));

const fill = (box: HTMLElement, name: string, text: string) => { const el = document.createElement("div"); el.className = name; el.textContent = text; box.replaceChildren(el); };
let chambers = tasks(Number(asked.get("tasks") ?? 6));
const nestOf = (id: string) => ({ plot: plots.find((p) => p.id === id)!, chambers });
export const told: string[] = [];
export const scene = new Scene(document.querySelector("#stage")!, {
  land: {
    onPick: (id) => { if (id) scene.nest.show(nestOf(id).plot, chambers, look); },
    onEnter: (id) => { const { plot } = nestOf(id); openMap(false); scene.nest.show(plot, chambers, look); scene.enter(id); },
    onNear: (cards) => { for (const [id, box] of cards) fill(box, "demo-card", `O cartão de ${nestOf(id).plot.name}`); },
    onStar: (id) => { const p = nestOf(id).plot; p.star = p.star === null ? plots.filter((q) => q.star !== null).length : null; scene.show(plots, look, null); },
    onFail: (message) => told.push(message),
  },
  nest: {
    onPick: (id) => told.push(`task ${id}`),
    onTags: (tags) => { for (const [id, { box, alone }] of tags) fill(box, `demo-tag${alone ? " alone" : ""}`, alone ? "·" : (chambers.find((c) => c.id === id)?.title ?? "")); },
    onLeave: () => scene.leave(),
    onFail: (message) => told.push(message),
  },
});
scene.land.margin = { left: 18, top: 64, right: 18, bottom: 50 };
scene.nest.margin = { left: 0, top: 64, right: 0, bottom: Math.round(look.letter * (3.3 + 0.7 * { tight: 0.76, normal: 1, wide: 1.3 }[look.spacing])) };
scene.show(plots, look, null);
let map: HTMLCanvasElement | null = null;
const openMap = (open: boolean) => {
  map?.remove();
  map = open ? document.body.appendChild(document.createElement("canvas")) : null;
  if (map) map.className = "demo-map";
  scene.map(map);
};
addEventListener("keydown", (e) => {
  if (e.key === "m") openMap(!map);
  if (e.key === "Escape") { if (map) openMap(false); else scene.leave(); }
});
/** For a script that drives the page. */
Object.assign(window, { demo: { scene, plots, look, told, tasks, setTasks: (list: Chamber[]) => { chambers = list; } } });
