/** The page of `fronts.html`: three ways to see the fronts of a project, to choose one by clicking. */
import "../index.css";

import { useEffect, useLayoutEffect, useState } from "react";
import { createRoot } from "react-dom/client";

import { Failure } from "@/components/Failure";
import { Icon } from "@/components/Icon";
import { OutlineButton } from "@/components/OutlineButton";

import { Beside } from "./beside";
import { FRONTS, LOOSE } from "./data";
import { Lanes } from "./lanes";
import { Panel } from "./panel";
import { Loose, type Shown } from "./parts";

type Way = "beside" | "panel" | "lanes";
type Answer = { choice: Way | "none" | null; comment: string };
type Api = { data(): Promise<Answer | null>; save(answer: Answer): Promise<void> };
const api = (async () => {
  if (!(window as { pywebview?: unknown }).pywebview) await new Promise((done) => addEventListener("pywebviewready", done, { once: true }));
  return (window as unknown as { pywebview: { api: Api } }).pywebview.api;
})();
const WAYS: Record<Way, { name: string; says: string; from: string; Draw: (shown: Shown) => React.ReactNode }> = {
  beside: { name: "Ao lado do ninho", says: "As frentes ficam à esquerda, e a que você clica acende no formigueiro o que ela toca.", from: "barra em blocos do Tremor", Draw: Beside },
  panel: { name: "Painel", says: "Um cartão por frente, com as mesmas cinco coisas sempre no mesmo lugar.", from: "cartão do shadcn/ui e barra em blocos do Tremor", Draw: Panel },
  lanes: { name: "Esteira", says: "Uma linha por frente, e as tarefas andam da esquerda para a direita até entrar.", from: "quadro do Kibo UI e barra em blocos do Tremor", Draw: Lanes },
};
const MINE: Way = "beside", WHY = "é a única que mostra a frente e onde ela mexe ao mesmo tempo";

let tail: Promise<unknown> = Promise.resolve();
const keep = (answer: Answer) => { const now = tail.then(async () => (await api).save(answer)); tail = now.catch(() => {}); return now; };

function Round({ before }: { before: Answer | null }) {
  const [answer, setAnswer] = useState<Answer>(before ?? { choice: null, comment: "" }), [way, setWay] = useState<Way>("beside"), [open, setOpen] = useState<string | null>(null), [put, setPut] = useState<string | null>(null);
  const [mode, setMode] = useState<"dark" | "light">("dark"), [problem, setProblem] = useState("");
  useLayoutEffect(() => { Object.assign(document.documentElement.dataset, { mode, motion: "normal", spacing: "normal" }); document.documentElement.style.setProperty("--letter", "14px"); }, [mode]);
  useEffect(() => { if (answer !== before) keep(answer).then(() => setProblem(""), () => setProblem("Não consegui guardar. Diga na conversa o que você escolheu.")); }, [answer, before]);
  useEffect(() => { Object.assign(window, { round: { setWay, setMode, setOpen, setPut } }); }, []);
  useEffect(() => { const back = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(null); }; addEventListener("keydown", back); return () => removeEventListener("keydown", back); }, []);
  const fronts = put ? FRONTS.map((front) => (front.id === put ? { ...front, tasks: [...front.tasks, LOOSE.task] } : front)) : FRONTS, { says, from, Draw } = WAYS[way], chosen = answer.choice;
  return (
    <div className="part flex h-full flex-col">
      <main key={way} className="relative min-h-0 flex-1 overflow-hidden"><Draw fronts={fronts} open={open} onOpen={setOpen} mode={mode} loose={put ? null : <Loose fronts={fronts} onPut={setPut} />} /></main>
      <footer className="grid shrink-0 gap-[0.35rem] border-t-2 border-frame bg-cave px-screen pb-[0.5rem] pt-[0.55rem]">
        <div className="flex items-center gap-[0.6rem]">
          <span className="mr-[0.4rem] grid whitespace-nowrap"><b className="font-semibold">Como ver as frentes</b><small className="text-note text-soft">O andamento é inventado</small></span>
          {(Object.keys(WAYS) as Way[]).map((key) => <OutlineButton key={key} aria-pressed={way === key} onClick={() => setWay(key)}>{chosen === key ? <Icon name="check" /> : null}{WAYS[key].name}</OutlineButton>)}
          <input value={answer.comment} onChange={(event) => setAnswer({ ...answer, comment: event.target.value })} maxLength={800} placeholder="O que você mudaria?" aria-label="O que você mudaria?" className="ml-[0.5rem] h-control min-w-0 flex-1 rounded-control border border-edge bg-ground px-[0.8rem]" />
          <OutlineButton onClick={() => setMode(mode === "dark" ? "light" : "dark")}>{mode === "dark" ? "Claro" : "Escuro"}</OutlineButton>
          <button type="button" onClick={() => setAnswer({ ...answer, choice: "none" })} className="min-h-[24px] whitespace-nowrap px-[0.3rem] text-soft underline underline-offset-[3px] hover:text-line">Nenhuma dessas</button>
          <button type="button" onClick={() => setAnswer({ ...answer, choice: way })} className="flex h-control items-center gap-[0.5rem] whitespace-nowrap rounded-control bg-hot px-[1rem] font-semibold text-ground">{chosen === way ? <><Icon name="check" />Escolhida</> : "Escolher esta"}</button>
        </div>
        <p className="truncate text-note text-soft">
          {problem ? <span className="text-bad">{problem}</span> : chosen === "none" ? "Guardado: nenhuma dessas. Conte o que incomodou no campo acima." : chosen ? `Guardado: ${WAYS[chosen].name}. Pode fechar a janela, ou trocar.`
            : <>{says}{way === MINE ? <span className="text-hot"> Eu escolheria esta: {WHY}.</span> : null} Ideia de: {from}.</>}
        </p>
      </footer>
    </div>
  );
}
function App() {
  const [before, setBefore] = useState<Answer | null | undefined>(undefined);
  useEffect(() => { api.then((a) => a.data()).then(setBefore, () => setBefore(null)); }, []);
  return before === undefined ? <p className="part p-[2rem] text-soft">Abrindo…</p> : <Round before={before} />;
}
createRoot(document.getElementById("root")!).render(<Failure><App /></Failure>);
