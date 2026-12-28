/** The page of `structure.html`: three ways to see how a project is built, to choose one by clicking (issue 44). */
import "../index.css";
import "../scene/partsDemo.css";
import "./structure.css";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

import { Failure } from "@/components/Failure";
import { OutlineButton } from "@/components/OutlineButton";
import type { PartsNest } from "@/scene/partsNest";
import type { Look } from "@/scene/types";

import { Find, Tip, Way } from "./parts";
import { Reader } from "./Reader";
import { filesOf, foldersIn, treeOf, type File, type Folder, type Node, type Raw, type Task } from "./tree";
import { InsideView, ListView, MapView, Nest, type Over } from "./views";

type Api = { tree(which: string): Promise<Raw>; text(path: string): Promise<string | null>; save(answer: object): Promise<void> };
const api = (async () => {
  if (!(window as { pywebview?: unknown }).pywebview) await new Promise((done) => addEventListener("pywebviewready", done, { once: true }));
  return (window as unknown as { pywebview: { api: Api } }).pywebview.api;
})();

type Way3 = "inside" | "map" | "list";
const WAYS: Record<Way3, { name: string; says: string }> = {
  inside: { name: "1 Por dentro", says: "A câmara se abre no mesmo desenho: pastas são covas, arquivos são grãos. Claro mudou há pouco, escuro está parado." },
  map: { name: "2 Mapa", says: "O projeto visto de cima, ao lado do formigueiro: tamanho é terreno, verde é o que mudou." },
  list: { name: "3 Lista", says: "Uma lista curta ao lado do formigueiro, que abre no lugar e nunca rola." },
};
const NONE = new Set<string>();

function App() {
  const [which, setWhich] = useState<"real" | "invented">("real"), [raw, setRaw] = useState<Raw | null>(null), [problem, setProblem] = useState("");
  const [way, setWay] = useState<Way3>("inside"), [mode, setMode] = useState<Look["mode"]>("dark"), [at, setAt] = useState<Folder | null>(null), [file, setFile] = useState<File | null>(null);
  const [over, setOver] = useState<Over>(null), [found, setFound] = useState(NONE), [side, setSide] = useState<"left" | "right">("right"), nest = useRef<PartsNest | null>(null);
  const look = useMemo((): Look => ({ mode, motion: "normal", letter: 13.6, spacing: "normal" }), [mode]);
  useLayoutEffect(() => { Object.assign(document.documentElement.dataset, { mode, motion: "normal", spacing: "normal" }); }, [mode]);
  useEffect(() => { let here = true; api.then((a) => a.tree(which)).then((got) => { if (here) { const start = performance.now(); setRaw(got); setAt(null); setFile(null); Object.assign(window, { asked: start }); } }, (error) => setProblem(String(error))); return () => { here = false; }; }, [which]);
  const root = useMemo(() => raw && treeOf(raw), [raw]);
  const go = useCallback((node: Node) => {
    setOver(null);
    if (node.kind === "file") { setFile(node); setAt((now) => (now && [...filesOf(now)].includes(node) && now.files.includes(node) ? now : node.up)); return; }
    setFile(null); setAt(node.up ? node : null);
  }, []);
  const toTask = useCallback((task: Task) => { if (!root) return; const first = [...filesOf(root)].find((f) => f.tasks.includes(task)); if (first?.up) { setFile(null); setAt(first.up); } }, [root]);
  const back = useCallback(() => { setOver(null); if (file) setFile(null); else setAt((now) => (now?.up?.up ? now.up : null)); }, [file]);
  const read = useCallback(async (path: string) => (raw?.invented ? null : (await api).text(path)), [raw]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "Escape") back();
      if (e.key === "/") { e.preventDefault(); document.getElementById("find")?.focus(); }
      const to = (Object.keys(WAYS) as Way3[])[Number(e.key) - 1];
      if (to) setWay(to);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [back]);
  const marked = useMemo(() => (found.size ? found : file ? new Set([file.path]) : NONE), [found, file]);
  useEffect(() => { Object.assign(window, { look3: { root, go, setWay, setWhich, setMode, toTask, at, file, folders: () => (root ? [...foldersIn(root)] : []) } }); });
  if (problem) return <p className="part p-[2rem] text-bad">Não consegui ler o projeto: {problem}</p>;
  if (!root || !raw) return <p className="part p-[2rem] text-soft">Lendo o projeto…</p>;
  const here = at ?? root, one = { at: here, look, marked, onGo: go, onOver: setOver }, reader = file ? <Reader file={file} invented={raw.invented} read={read} onClose={() => setFile(null)} /> : null;
  const left = way === "inside" ? "right-0" : way === "map" ? "right-[56%]" : "right-[54%]";
  return (
    <div className="part flex h-full flex-col">
      <header className="flex h-[56px] shrink-0 items-center gap-[1rem] border-b border-rule bg-ground px-screen">
        {at || file ? <OutlineButton icon="arrow-left" onClick={back}>Voltar</OutlineButton> : null}
        <Way at={here} onGo={go} />
        <span className="ml-auto min-w-0 shrink-[99] truncate text-note text-soft">{raw.invented ? "Projeto inventado" : "Pastas e arquivos reais"}, {here.count.toLocaleString("pt-BR")} arquivos · tarefas inventadas</span>
        <Find key={raw.name} root={root} onFound={setFound} onGo={go} />
      </header>
      <main className="relative min-h-0 flex-1 overflow-hidden">
        <div className={`absolute inset-y-0 left-0 ${left}`}><Nest root={root} tasks={raw.tasks} look={look} seen={way !== "inside" || !at} at={at} view={nest} onEnter={go} onTask={toTask} /></div>
        {way === "inside" && at ? <InsideView {...one} at={at} nest={nest} opened={file?.path ?? null} onSide={setSide} /> : null}
        {way === "map" ? <div className="absolute inset-y-0 right-0 w-[56%] border-l border-frame"><MapView {...one} /></div> : null}
        {way === "list" ? <div className="absolute inset-y-0 right-0 w-[54%]"><ListView at={here} opened={file?.path ?? null} marked={found} onGo={go} /></div> : null}
        {reader ? <div className={`absolute inset-y-0 z-10 ${way === "inside" ? `w-[46%] ${side}-0` : `left-0 ${left}`}`}>{reader}</div> : null}
        {over && !file ? <Tip {...over} /> : null}
      </main>
      <Choose way={way} setWay={setWay} which={which} setWhich={setWhich} mode={mode} setMode={setMode} />
    </div>
  );
}

type ChooseProps = { way: Way3; setWay(way: Way3): void; which: "real" | "invented"; setWhich(which: "real" | "invented"): void; mode: Look["mode"]; setMode(mode: Look["mode"]): void };
/** Which of the three, and what the person has to say. Not a part of any of them. */
function Choose({ way, setWay, which, setWhich, mode, setMode }: ChooseProps) {
  const [comment, setComment] = useState(""), [said, setSaid] = useState("");
  useEffect(() => setSaid(""), [way]);
  const save = async () => {
    try { await (await api).save({ choice: way, name: WAYS[way].name, comment, project: which, mode }); setSaid(`Guardado: ${WAYS[way].name}. Dá para mudar, ou fechar a janela.`); }
    catch { setSaid("Não consegui guardar. Diga no chat qual você quer."); }
  };
  return (
    <footer className="flex shrink-0 flex-col items-center gap-[0.35rem] border-t border-frame bg-cave px-screen pb-[0.55rem] pt-[0.6rem]">
      <div className="flex max-w-full items-center gap-[0.55rem] whitespace-nowrap">
        {(Object.keys(WAYS) as Way3[]).map((key) => <OutlineButton key={key} aria-pressed={way === key} onClick={() => setWay(key)}>{WAYS[key].name}</OutlineButton>)}
        <i className="mx-[0.4rem] h-[1.6rem] w-px bg-frame" />
        <OutlineButton onClick={() => setWhich(which === "real" ? "invented" : "real")}>{which === "real" ? "Ver com 5.000 arquivos" : "Ver o projeto real"}</OutlineButton>
        <OutlineButton onClick={() => setMode(mode === "dark" ? "light" : "dark")}>{mode === "dark" ? "Claro" : "Escuro"}</OutlineButton>
        <i className="mx-[0.4rem] h-[1.6rem] w-px bg-frame" />
        <input value={comment} onChange={(e) => setComment(e.target.value)} maxLength={600} placeholder="Comentário (se quiser)" aria-label="Comentário" className="h-control w-[17rem] min-w-0 shrink rounded-control border border-edge px-control-side" />
        <button type="button" onClick={save} className="h-control rounded-control bg-hot px-[1.1rem] font-semibold text-cave">Escolher este</button>
      </div>
      <p role="status" className="text-note text-soft">{said || WAYS[way].says}</p>
    </footer>
  );
}

createRoot(document.getElementById("root")!).render(<Failure><App /></Failure>);
