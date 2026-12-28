import { lazy, Suspense, useRef, useState, type ReactNode } from "react";

import { Failure } from "@/components/Failure";
import { Icon, type IconName } from "@/components/Icon";
import { OutlineButton } from "@/components/OutlineButton";
import { useFocusBack } from "@/components/useFocusBack";
import { callBridge, type Board, type Estimate, type Land, type Running } from "@/lib/bridge";
import { formatDateTime } from "@/lib/format";
import { agoOf, aiOf, minutesOf, titleOf, whyOf, WORKS } from "@/lib/projects";

const Steps = lazy(() => import("./Steps")); // it brings assistant-ui, so only a task that is open asks for it

const MINUTE_MS = 60_000;
/** The page of GitHub that the person went to, and of which project: what was done there shows when the window is back. */
let visit: { project: number; at: number } | null = null;
window.addEventListener("focus", () => {
  if (visit && Date.now() - visit.at < 30 * MINUTE_MS) void callBridge("refresh", { project: visit.project }).catch(() => {}); // what GitHub does not answer, the header says
});

/** Opens a page of GitHub in the person's browser, by Python: the window never leaves its own page. */
function OpenOnGitHub({ project, path }: { project: number; path: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <>
      <OutlineButton icon="arrow-right" className="border-hot! text-hot" onClick={() => void callBridge("open_link", { url: `https://github.com/${path}` }).then(() => { visit = { project, at: Date.now() }; setFailed(null); }, (error) => setFailed(String(error)))}>Abrir no GitHub</OutlineButton>
      {failed ? <p role="alert" className="wrap-anywhere text-note text-bad">O navegador não abriu: {failed}</p> : null}
    </>
  );
}

/** What the driver or a person wrote, as it is. */
const Said = ({ children }: { children: ReactNode }) => <p className="select-text whitespace-pre-line wrap-anywhere text-soft">{children}</p>;

/** What waits for the person, as text: the answer goes by GitHub. */
function Asked({ land, board, issue }: { land: Land; board: Board | null; issue: number }) {
  const wait = land.waits.find((task) => task.issue === issue)!, need = board?.needs.find((task) => task.issue === issue), { question } = wait;
  if (question) {
    return (
      <>
        <h3 className="select-text text-[1.5rem]/[1.25] font-semibold wrap-anywhere">{question.text}</h3>
        <ul className="grid gap-[0.5rem]">
          {question.options.map(({ name, meaning }) => (
            <li key={name} className={`select-text rounded-control border px-[0.9rem] py-[0.5rem] wrap-anywhere ${name === question.recommended ? "border-hot" : "border-frame"}`}>
              <b className="font-semibold">{name}</b>{name === question.recommended ? <span className="text-hot"> · recomendada</span> : null}
              {meaning ? <span className="block text-soft">{meaning}</span> : null}
            </li>
          ))}
        </ul>
        {question.why ? <Said>{question.why}</Said> : null}
      </>
    );
  }
  return (
    <>
      <h3 className="text-[1.5rem]/[1.25] font-semibold">{{ question: "Pergunta sem texto", green: "Pronta para entrar", stopped: "Parou e espera você", label: "Marcada para você" }[wait.kind]}</h3>
      {need?.why ? <Said>{whyOf(need.why)}</Said> : null}
      {need && wait.kind === "label" ? <Said>{need.body || "A tarefa não tem texto."}</Said> : null}
      {need?.comment ? <div><p className="text-note text-soft">Último comentário, {formatDateTime(need.comment.at)}</p><Said>{need.comment.text}</Said></div> : null}
    </>
  );
}

/** Never one time: a range from the past tasks that took longer than this one so far. */
function restOf({ tasks, longer, more_low, more_high }: Estimate): string {
  if (!tasks) return "Nenhuma tarefa passada para comparar";
  if (!longer) return "Já demora mais que todas as passadas";
  const least = longer === 1 ? 0 : Math.floor(more_low!), most = Math.ceil(more_high!);
  return `${least ? `Mais ${least} a ${most}` : `Até mais ${most}`} min, pelo tempo de ${longer} de ${tasks} ${tasks === 1 ? "passada" : "passadas"}`;
}

/** Where a run is and what is left. */
function Progress({ running, stages }: { running: Running; stages: number }) {
  const { view, estimate } = running;
  if (!view?.stage) return <p className="text-soft">A etapa ainda não foi lida.</p>;
  const at = view.stage.number ?? 0;
  return (
    <div className="grid gap-[0.4rem]">
      <p><b className="font-semibold">Etapa {at} de {stages}</b> <span className="text-soft">{view.stage.name}</span></p>
      <div aria-hidden="true" className="flex gap-[3px]">
        {Array.from({ length: stages }, (_, place) => <i key={place} className={`h-[3px] flex-1 rounded-full ${place + 1 < at ? "bg-soft" : place + 1 === at ? "bg-hot" : "bg-rule"}`} />)}
      </div>
      <p className="text-note text-soft">{estimate ? restOf(estimate) : "Sem conta do que falta"}</p>
    </div>
  );
}

const LOOK: Record<string, { icon: IconName; color: string; edge: string }> = {
  waits: { icon: "bell", color: "text-need", edge: "border-need" }, failed: { icon: "alert", color: "text-bad", edge: "border-bad" }, runs: { icon: "ant", color: "text-hot", edge: "border-frame" },
  queued: { icon: "leaf", color: "text-soft", edge: "border-frame" }, done: { icon: "check", color: "text-soft", edge: "border-frame" }, gone: { icon: "minus", color: "text-soft", edge: "border-frame" },
};

type Props = {
  land: Land;
  board: Board | null;
  issue: number;
  now: Date;
  /** The person asked for this task: its steps are here too, and it can be closed. */
  onClose?: () => void;
  /** At the foot: which of the questions this is. */
  children?: ReactNode;
};

/** The card beside the nest: one task, whole. */
export function Task({ land, board, issue, now, onClose, children }: Props) {
  const ref = useRef<HTMLElement>(null), none = useRef<HTMLElement>(null);
  useFocusBack(onClose ? ref : none);
  const of = <T extends { issue: number }>(list: T[] | null | undefined) => list?.find((task) => task.issue === issue);
  const wait = of(land.waits), failure = of(land.failed), live = board?.replay ? undefined : of(land.running), queued = of(board?.next), next = queued ?? (land.next?.issue === issue ? land.next : undefined), delivered = of(board?.delivered), ready = delivered ?? (land.last?.issue === issue ? land.last : undefined);
  const running = board?.running?.issue === issue ? board.running : null, opened = onClose && board?.opened?.issue === issue ? board.opened : null;
  const state = wait ? "waits" : failure ? "failed" : live || running ? "runs" : next ? "queued" : ready ? "done" : "gone", { icon, color, edge } = LOOK[state], pr = wait?.pr ?? delivered?.pr;
  const named = [wait, failure, live, running, next, ready, opened].find((task) => task?.title)?.title ?? null, last = useRef(named);
  if (named) last.current = named; // one that leaves the lists while it is open keeps its name
  const title = titleOf({ issue, title: last.current });
  const stages = opened?.view?.stages ?? [];
  return (
    <section ref={ref} tabIndex={onClose ? -1 : undefined} aria-label={title} className={`part flex min-h-0 flex-col gap-[calc(0.5rem+0.3rem*var(--air))] rounded-panel border bg-cave p-panel shadow-panel outline-none! ${edge}`}>
      <header className={`flex shrink-0 items-start gap-[0.55rem] ${color}`}>
        <Icon name={live?.work ? WORKS[live.work].icon : icon} />
        <h2 className="line-clamp-3 min-w-0 flex-1 font-semibold wrap-anywhere" title={title}>{title}</h2>
        {onClose ? <button type="button" aria-label="Fechar a tarefa" onClick={onClose} className="grid h-[max(24px,2rem)] w-[max(24px,2rem)] place-items-center rounded-control text-soft hover:text-line"><Icon name="x" /></button> : null}
      </header>
      <div className={`scroll-thin grid content-start gap-[calc(0.5rem+0.3rem*var(--air))] overflow-y-auto ${stages.length ? "max-h-[60%] shrink-0" : "min-h-0"}`}>
        {wait ? <Asked land={land} board={board} issue={issue} /> : null}
        {failure ? <><h3 className="text-[1.5rem]/[1.25] font-semibold">Não deu certo</h3><Said>{whyOf(failure.why)}</Said><p className="text-soft">{land.driver === "running" ? "O executor tenta de novo sozinho." : "Volta quando o executor for aberto de novo."}</p></> : null}
        {live ? <p className="text-soft">{[live.work ? WORKS[live.work].does : "Trabalho não informado", aiOf(live.ai), minutesOf(live.minutes)].join(" · ")}</p> : null}
        {running ? <Progress running={running} stages={board!.stages} /> : null}
        {state === "queued" && next ? queued?.why ? <><p>Não pode começar ainda.</p><Said>{whyOf(queued.why)}</Said></> : <p className="text-soft">{land.driver === "none" ? "Está anotada. Aqui ninguém começa tarefas sozinho ainda." : "Na fila, espera a vez."}</p> : null}
        {state === "done" && ready ? <p className="text-soft">Pronta {agoOf(ready.at, now)}{delivered ? { yes: ", publicada", no: ", ainda não publicada", unknown: "" }[delivered.published.state] : ""}</p> : null}
        {state === "gone" ? <p className="text-soft">Não está mais entre as tarefas daqui: foi respondida, fechada ou é antiga. O GitHub diz como ficou.</p> : null}
        <div className="grid justify-items-start gap-[0.5rem]">
          <OpenOnGitHub project={land.index} path={`${land.repo}/${pr ? `pull/${pr}` : `issues/${issue}`}`} />
          {wait ? <p className="text-note text-soft">A resposta é dada lá.</p> : null}
        </div>
        {children}
      </div>
      {!onClose ? null : !opened ? <p role="status" className="text-note text-soft">{board ? "Lendo os passos" : "Os passos ainda não foram lidos"}</p>
        : opened.problem ? <div role="alert"><p className="flex items-center gap-[0.5rem] text-bad"><Icon name="alert" />Os passos não foram lidos</p><Said>{opened.problem}</Said></div>
        : stages.length ? <Failure key={issue}><Suspense fallback={<p role="status" className="text-note text-soft">Lendo os passos</p>}><Steps stages={stages} /></Suspense></Failure>
        : state === "gone" ? null : <p className="text-note text-soft">{land.driver === "none" ? "Nenhum agente trabalha aqui, então não há passos." : "Nenhum agente começou esta tarefa ainda."}</p>}
    </section>
  );
}
