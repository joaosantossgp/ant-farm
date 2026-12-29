/** The scene with invented projects, for `scene.html`. In the address: ?projects=40&parts=7&tasks=6&mode=light&motion=little&letter=16&spacing=normal&soil=areia
 * The nest of #248: ?nest=tree, with up to 20 parts, and &kin=1 gives parts that belong together one branch. */
import "../index.css";
import "./demo.css";

import { Scene } from "./scene.ts";
import { SOILS } from "./soils.ts";
import type { Body, Inside, Look, NestTags, Plot } from "./types.ts";

const asked = new URLSearchParams(location.search);
export const look: Look = {
  mode: asked.get("mode") === "light" ? "light" : "dark", motion: asked.get("motion") === "little" ? "little" : "normal",
  letter: Number(asked.get("letter") ?? 12.8), spacing: (asked.get("spacing") ?? "wide") as Look["spacing"],
};
document.documentElement.style.fontSize = `${look.letter}px`;

const NAMES = `Vendas,Oficina,Relatórios,Estudos,Site,Finanças,Casa,Fotos,Leitura,Viagem,Receitas,Música,Clientes,Loja,Pesquisa,Blog,Livros,Horta,Inglês,Academia,Contas,Carro,Mudança,Presentes,Cursos,Podcast,Vídeos,Contratos,Impostos,Jogos,Mapas,Bicicleta,Reforma,Cachorro,Cardápio,Saúde,Documentos,Senhas,Família,Aulas`.split(",");
/** How many run, in the order of NAMES. */
const RUNNING = [4, 6, 1, 2, 0, 3, 1, 1, 0, 0, 0, 0, 1, 2, 3, 1];
const ASKS: Record<number, string> = { 2: "Qual das duas capas?", 6: "Começo pela pia?", 12: "Posso enviar a carta?", 13: "Pode entrar?" };
const STARS = [0, 1, 5], WORKS: Body[] = ["carrier", "scout", "gardener", "soldier", null], AIS = ["Claude", "Codex", "Gemini", "Local", "Uma nova", null];
const PARTS: [name: string, size: number, delivered: number, recent: number][] = [
  ["Telas", 90, 31, 5], ["Dados", 60, 12, 2], ["Testes", 34, 5, 1], ["Documentos", 18, 9, 3], ["Relatórios", 40, 64, 6], ["Site", 22, 3, 0], ["Entrada", 12, 1, 1],
  ["Cadastro", 30, 18, 0], ["Avisos", 9, 2, 0], ["Busca", 16, 7, 2], ["Pagamentos", 44, 27, 3], ["Tradução", 6, 0, 0], ["Impressão", 8, 4, 0], ["Ajuda", 5, 11, 1],
  ["Estoque", 26, 14, 1], ["Entregas", 20, 8, 0], ["Preços", 14, 6, 2], ["Cópias", 7, 3, 0], ["Senhas", 10, 5, 0], ["Agenda", 17, 10, 1],
];
/** Which of them belong together, in their order. */
const KIN = "tela,dado,dado,tela,dado,tela,tela,loja,loja,tela,loja,texto,texto,texto,loja,loja,texto,casa,casa,casa".split(",");
const TASKS = ["Filtro por data", "Gráfico de vendas", "Tabela de preços", "Busca por nome", "Tela de entrada", "Conferir totais", "Menu do lado", "Aviso de atraso"];

export const plots: Plot[] = Array.from({ length: Number(asked.get("projects") ?? 40) }, (_, i) => ({
  id: `invented-${i}`, name: NAMES[i] ?? `Projeto ${i + 1}`, soil: asked.get("soil") ?? Object.keys(SOILS)[(i * 3) % 7], star: STARS.includes(i) ? STARS.indexOf(i) : null,
  running: Array.from({ length: RUNNING[i] ?? 0 }, (_, j) => ({ work: WORKS[(i + j) % 5], ai: AIS[(i * 2 + j) % 6] })),
  needs: ASKS[i] ? "question" : i === 7 ? "failed" : null, line: ASKS[i] ?? (i === 7 ? "Juntar repetidas parou" : null), dim: false,
}));
/** A nest with `count` parts, `busy` tasks at work, of every state, and `queued` leaves. The fifth task belongs nowhere. */
export const insideOf = (count: number, busy: number, queued = 4): Inside => ({
  parts: PARTS.slice(0, count).map(([name, size, delivered, recent], i) => ({ id: name, name, size, delivered, recent, kin: asked.has("kin") ? KIN[i] : undefined })), lost: { delivered: 0, recent: 0 },
  leaves: Array.from({ length: busy + queued }, (_, i) => {
    const state = i >= busy ? "queued" : (["runs", "runs", "waits", "runs", "runs", "failed"] as const)[i % 6], work = state === "runs" ? WORKS[i % 5] : null;
    return { id: 100 + i, title: TASKS[i % 8] + (i > 7 ? ` ${Math.floor(i / 8) + 1}` : ""), part: i === 4 ? null : PARTS[[0, 0, 1, 2, 0, 1, 3, 2, 4][i % 9] % count][0], state, work, ai: AIS[i % 6], cut: state === "queued" || work === "scout" ? 0 : work === "carrier" ? 0.5 : 1 };
  }),
});

const fill = (box: HTMLElement, name: string, text: string) => { const el = document.createElement("div"); el.className = name; el.textContent = text; box.replaceChildren(el); };
let inside = insideOf(Number(asked.get("parts") ?? 7), Number(asked.get("tasks") ?? 6)), tags: NestTags | null = null;
const plotOf = (id: string) => plots.find((p) => p.id === id)!;
/** The words in their boxes, as the page writes them. */
const write = () => {
  if (!tags) return;
  for (const [id, { name, tasks }] of tags.parts) {
    const part = inside.parts.find((one) => one.id === id), here = inside.leaves.filter((leaf) => leaf.part === id && leaf.state !== "queued");
    fill(name, "demo-tag", part ? `${part.name} ${part.delivered}` : "Sem lugar certo");
    tasks.replaceChildren(...here.map(({ title }) => { const el = document.createElement("div"); el.className = "demo-tag demo-task"; el.textContent = title; return el; }));
    if (here.length > 1) tasks.append(Object.assign(document.createElement("div"), { className: "demo-tag more", textContent: `mais ${here.length - 1}` }));
  }
  scene.nest.fit();
};
/** The scene says that no tag is up while it is still being made. */
let made = false;
/** The chamber the person is near. */
let near: string | null | undefined;
export const told: string[] = [];
export const scene = new Scene(document.querySelector("#stage")!, {
  land: {
    onPick: (id) => { if (id) scene.nest.show(plotOf(id), inside, look); },
    onEnter: (id) => { near = undefined; openMap(false); scene.nest.show(plotOf(id), inside, look); scene.enter(id); },
    onNear: (cards) => { for (const [id, box] of cards) fill(box, "demo-card", `O cartão de ${plotOf(id).name}`); },
    onStar: (id) => { const p = plotOf(id); p.star = p.star === null ? plots.filter((q) => q.star !== null).length : null; scene.show(plots, look, null); },
    onFail: (message) => told.push(message),
  },
  nest: {
    onPick: (id) => told.push(`task ${id}`),
    onPart: (id) => { told.push(`part ${id}`); near = near === id ? undefined : id; scene.nest.near(near); },
    onTags: (boxes) => { tags = boxes; if (made) write(); },
    onLeave: () => scene.leave(),
    onFail: (message) => told.push(message),
  },
});
made = true;
scene.land.margin = { left: 18, top: 64, right: 18, bottom: 50 };
scene.nest.margin = { left: 0, top: 64, right: 0, bottom: Math.round(look.letter * (3.3 + 0.7 * { tight: 0.76, normal: 1, wide: 1.3 }[look.spacing])) };
scene.nest.tree = asked.get("nest") === "tree";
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
Object.assign(window, { demo: { scene, plots, look, told, insideOf, setInside: (next: Inside) => { inside = next; write(); } } });
