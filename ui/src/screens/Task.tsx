import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { Failure } from "@/components/Failure";
import { Icon, type IconName } from "@/components/Icon";
import { OutlineButton } from "@/components/OutlineButton";
import { useFocusBack, useFocusKept } from "@/components/useFocusBack";
import { changeOf, isOpen, oneClick } from "@/lib/acts";
import { callBridge, type Act, type Board, type Deed, type Estimate, type Land, type Listed, type ResearchQuestion, type Running, type TaskText } from "@/lib/bridge";
import { formatDateTime } from "@/lib/format";
import { move, pick, placeOf, saidOf } from "@/lib/interview";
import { agoOf, aiOf, leadOf, linesOf, minutesOf, silentOf, stageOf, stateOfTask, stopsOf, titleOf, underOf, UNKNOWN_STOP, usualOf, whyOf, WORKS } from "@/lib/projects";

import { Deeds, Ended, idOf, Quiet, useDraft, type Writing } from "./Deeds";

const Steps = lazy(() => import("./Steps")); // it brings assistant-ui, so only a task that is open asks for it

/** Opens a page of GitHub in the person's browser, by Python: the window never leaves its own page. */
function OpenOnGitHub({ path, quiet, onAway }: { path: string; quiet: boolean; onAway: () => void }) {
  const [failed, setFailed] = useState<string | null>(null);
  const open = () => void callBridge("open_link", { url: `https://github.com/${path}` }).then(() => { setFailed(null); onAway(); }, (error) => setFailed(String(error)));
  return (
    <>
      {quiet ? <button type="button" onClick={open} className="min-h-[max(24px,2.4rem)] text-hot underline underline-offset-[3px]">Abrir no GitHub</button> : <OutlineButton icon="arrow-right" className="border-hot! text-hot" onClick={open}>Abrir no GitHub</OutlineButton>}
      {failed ? <p role="alert" className="wrap-anywhere text-note text-bad">O navegador não abriu: {failed}</p> : null}
    </>
  );
}

/** What the driver or a person wrote, as it is. */
export const Said = ({ className = "", children }: { className?: string; children: ReactNode }) => <p className={`select-text whitespace-pre-line wrap-anywhere text-soft ${className}`}>{children}</p>;
/** Why a run stopped or was held, in short, and with the `whole` text also in the words of the driver. */
function Why({ why, held, whole }: { why: string; held?: boolean; whole: boolean }) {
  const short = stopsOf(why, held);
  return <>{whole && short === UNKNOWN_STOP ? null : <p className="wrap-anywhere">{short}.</p>}{whole ? <Said>{whyOf(why)}</Said> : null}</>;
}
/** A whole text of GitHub, or of a research. */
export const Whole = ({ text }: { text: string }) => <div className="select-text whitespace-pre-line wrap-anywhere text-soft">{linesOf(text).map(({ text, head }, place) => <p key={place} className={head ? "mt-[0.4rem] font-semibold text-line" : "min-h-[0.7em]"}>{text}</p>)}</div>;

/** A comment that begins with a note no one sees was left by a program, under the login of the person it runs for. */
const byOf = ({ by, outside, text }: { by: string | null; outside: boolean; text: string }) => `${by ?? "Alguém"}${/^\s*<!--/.test(text) ? ", por um programa" : ""}${outside ? ", de fora do projeto" : ""}`;

/** What the task says and its comments, asked of GitHub when the person wants them. */
function Text({ land, issue, onRead }: { land: Land; issue: number; onRead: (read: boolean) => void }) {
  const [text, setText] = useState<TaskText | null>(null), [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    let gone = false;
    callBridge("task_text", { project: land.index, issue }).then((found) => { if (!gone) { setText(found); onRead(true); } }, (error) => { if (!gone) setFailed(error instanceof Error ? error.message : String(error)); });
    return () => { gone = true; onRead(false); };
  }, [land.index, issue]); // eslint-disable-line -- `onRead` only tells
  if (failed) return <p role="alert" className="flex items-center gap-[0.5rem] text-note text-bad" title={failed}><Icon name="alert" />{silentOf([{ github: { why: failed } }])}</p>;
  if (!text) return <p role="status" className="text-note text-soft">Lendo o texto</p>;
  return (
    <>
      <p className="text-note text-soft">Aberta por {byOf({ ...text, text: text.body })}</p>
      {text.body.trim() ? <Whole text={text.body} /> : <p className="text-soft">A tarefa não tem texto.</p>}
      {text.more > 0 ? <p className="text-note text-soft">{text.more === 1 ? "Há 1 comentário mais antigo" : `Há ${text.more} comentários mais antigos`} no GitHub</p> : null}
      {text.comments.map((comment) => <div key={comment.at + comment.by} className="border-t border-rule pt-[0.5rem]"><p className="text-note text-soft">{byOf(comment)}, {formatDateTime(comment.at)}</p><Whole text={comment.text} /></div>)}
    </>
  );
}

/** The options of a question. `onPick` hears each click, also on the one that is picked. `whole`, `tight` and `held`: as in `Asked`. */
export function Options({ question, picked, whole, tight = 0, held, onPick }: { question: ResearchQuestion; picked: string | null; whole: boolean; tight?: number; held?: boolean; onPick: (name: string) => void }) {
  return (
    <ul aria-label="Opções" className="grid gap-[0.5rem]">
      {question.options.map(({ name, meaning }) => (
        <li key={name}>
          <button type="button" aria-pressed={name === picked} disabled={held} onClick={oneClick(() => onPick(name))} className="flex w-full items-start gap-[0.7rem] rounded-control border border-frame px-[0.9rem] py-[0.5rem] text-left wrap-anywhere transition-colors enabled:hover:border-line aria-pressed:border-hot aria-pressed:bg-chosen">
            <i aria-hidden="true" className={`mt-[0.3em] grid h-[0.95rem] w-[0.95rem] shrink-0 place-items-center rounded-full border ${name === picked ? "border-hot" : "border-edge"}`}>{name === picked ? <i className="h-[0.45rem] w-[0.45rem] rounded-full bg-hot" /> : null}</i>
            <span className="min-w-0"><b className="font-semibold">{name}</b>{name === question.recommended ? <span className="text-hot"> · recomendada</span> : null}
              {meaning && (whole || tight < 2) ? <span className={`text-soft ${whole ? "block" : tight ? "line-clamp-1" : "line-clamp-2"}`}>{meaning}</span> : null}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

const LINES = ["line-clamp-3", "line-clamp-2", "line-clamp-2"];
/** What waits for the person, at a glance, or `whole`: of several questions, one. A click on an option picks it for the answer. `tight`: how much less room there is, 0 to 2.
 * `read`: the text of the task and its comments are below, whole, so they are not here. `held`: an act is on its way, and nothing can be said until it ends. */
function Asked({ land, board, issue, whole, read, tight, held, now, writing: { draft, write } }: { land: Land; board: Board | null; issue: number; whole: boolean; read: boolean; tight: number; held: boolean; now: Date; writing: Writing }) {
  const wait = land.waits.find((task) => task.issue === issue)!, need = needOf(board, issue), place = placeOf(draft, wait), question = wait.questions[place], { picked, taken } = saidOf(draft, wait)[place], lines = whole ? "" : LINES[tight];
  if (question) {
    return (
      <>
        {wait.questions.length > 1 ? <div className="flex flex-wrap items-center gap-x-[1rem] text-note text-soft"><p role="status">Pergunta {place + 1} de {wait.questions.length}{taken ? ", pela recomendação" : ""}</p>{place && !held ? <Quiet onClick={() => write(move(draft, wait, -1))}>Anterior</Quiet> : null}</div> : null}
        <h3 className={`select-text text-[1.5rem]/[1.25] font-semibold wrap-anywhere ${lines}`}>{question.text}</h3>
        <Options key={place} question={question} picked={picked} whole={whole} tight={tight} held={held} onPick={(name) => write(pick(draft, wait, name))} />
        {question.why && whole ? <Said>{question.why}</Said> : null}
      </>
    );
  }
  const said = leadOf(need?.comment?.text ?? ""), change = need?.change && changeOf(need.change, leadOf(need.change.body));
  return (
    <>
      <h3 className="text-[1.5rem]/[1.25] font-semibold">{{ question: "Pergunta sem texto", green: "Pronta para entrar", stopped: "Parou e espera você", label: "Marcada para você" }[wait.kind]}</h3>
      {wait.kind !== "green" ? null : (
        <>
          {change ? <p className={`select-text text-lead wrap-anywhere ${whole ? "" : "line-clamp-4"}`}>{change.says}</p> : <p className="text-soft">{wait.commit ? "O que mudou não foi lido, ou veio de fora do projeto: não entra por aqui." : "Falta ler o GitHub para poder entrar."}</p>}
          <p className="text-note text-soft">{[wait.pr ? `Pull request ${wait.pr}` : "Sem pull request", wait.commit ? `commit ${wait.commit.slice(0, 7)}` : "commit não lido", change ? change.pictures ? `${change.pictures === 1 ? "1 imagem" : `${change.pictures} imagens`} no GitHub` : "sem imagens" : ""].filter(Boolean).join(" · ")}</p>
        </>
      )}
      {need?.why ? <Why why={need.why} held={wait.kind === "green"} whole={whole} /> : null}
      {!read && need?.comment && (whole || said) ? <div><p className="text-note text-soft">{byOf({ ...need.comment, outside: false })}, {formatDateTime(need.comment.at)}</p>{whole ? <Whole text={need.comment.text} /> : <Said className={lines}>{said}</Said>}</div> : null}
      {whole && need?.change?.body ? <Whole text={need.change.body} /> : null}
      {!read && need?.outsider ? <p className="text-note text-soft">{need.outsider.by ?? "Alguém"}, de fora do projeto, também comentou {agoOf(need.outsider.at, now)}.</p> : null}
      {read || need?.kind !== "label" ? null : whole ? <Whole text={need.body ?? ""} /> : said ? null : <Said className={lines}>{need.says ?? (leadOf((need.body ?? "").split("\n").filter((line) => !need.original || line.trim() !== need.title).join("\n")) || "A tarefa não tem texto.")}</Said>}
    </>
  );
}

const needOf = (board: Board | null, issue: number) => board?.needs.find((task) => task.issue === issue);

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
      <p><b className="font-semibold">Etapa {at} de {stages}</b> <span className="text-soft">{stageOf(view.stage.name)}</span></p>
      <div aria-hidden="true" className="flex gap-[3px]">
        {Array.from({ length: stages }, (_, place) => <i key={place} className={`h-[3px] flex-1 rounded-full ${place + 1 < at ? "bg-soft" : place + 1 === at ? "bg-hot" : "bg-rule"}`} />)}
      </div>
      <p className="text-note text-soft">{estimate ? restOf(estimate) : "Ainda não dá para dizer quanto falta"}</p>
    </div>
  );
}

const LOOK: Record<string, { icon: IconName; color: string; edge: string }> = {
  waits: { icon: "bell", color: "text-need", edge: "border-need" }, failed: { icon: "alert", color: "text-bad", edge: "border-bad" }, runs: { icon: "ant", color: "text-hot", edge: "border-frame" },
  queued: { icon: "leaf", color: "text-soft", edge: "border-frame" }, unplanned: { icon: "minus", color: "text-soft", edge: "border-frame" }, done: { icon: "check", color: "text-soft", edge: "border-frame" }, gone: { icon: "minus", color: "text-soft", edge: "border-frame" },
};

type Props = {
  land: Land;
  lands: Land[];
  board: Board | null;
  issue: number;
  /** What the list of all the tasks said of it, when it was read. */
  listed?: Listed;
  /** When that list was read. null: it was not, and what the board knows stands in its place. */
  listedAt?: string | null;
  now: Date;
  /** The person asked for this task: its steps are here too, and it can be closed. */
  onClose?: () => void;
  /** What the person asked for before, and why it could not be read. */
  acts: Act[];
  unread: string | null;
  onAct: (issue: number, deed: Deed) => Promise<Act>;
  /** The person went to GitHub, and may answer there. */
  onAway: () => void;
  /** At the foot: which of the questions this is. */
  children?: ReactNode;
};

/** The card beside the nest: one task, whole. */
export function Task({ land, lands, board, issue, listed, listedAt, now, acts, unread, onAct, onClose, onAway, children }: Props) {
  const ref = useRef<HTMLElement>(null), none = useRef<HTMLElement>(null);
  useFocusBack(onClose ? ref : none);
  const of = <T extends { issue: number }>(list: T[] | null | undefined) => list?.find((task) => task.issue === issue);
  const wait = of(land.waits), failure = of(land.failed), live = board?.replay ? undefined : of(land.running), queued = of(board?.next), next = queued ?? (land.next?.issue === issue ? land.next : undefined), delivered = of(board?.delivered), ready = delivered ?? (land.last?.issue === issue ? land.last : listed?.group === "done" && listed.at ? { ...listed, at: listed.at } : undefined);
  const running = of(board?.running), opened = onClose && board?.opened?.issue === issue ? board.opened : null;
  const state = stateOfTask(land, board, issue, listed), why = queued?.why ?? (queued ? null : listed?.why), { icon, color, edge } = LOOK[state], pr = wait?.pr ?? delivered?.pr;
  const named = [wait, failure, live, running, next, ready, listed, opened].find((task) => task?.title), last = useRef(named);
  if (named) last.current = named; // one that leaves the lists while it is open keeps its name
  const title = titleOf({ issue, title: last.current?.title ?? null }), original = last.current?.original;
  const stages = opened?.view?.stages ?? [], [whole, setWhole] = useState(false), [read, setRead] = useState(false), words = useRef<HTMLDivElement>(null);
  const writing = useDraft(idOf(land, issue)), place = wait ? placeOf(writing.draft, wait) : 0, [less, setLess] = useState({ place, by: 0 }), tight = less.place === place ? less.by : 0; // each question has its own room
  const can = state === "queued" && why === null, first = (board?.next.find(({ why }) => why === null) ?? land.next)?.issue === issue;
  const going = acts.some((act) => act.project === land.index && act.issue === issue && isOpen(act)); // and then it can be taken out of the line, whatever the task is by now
  const acting = !board?.replay && issue > 0 && (going || (wait ? land.can_start || wait.conversation === null : state === "queued" ? can : land.can_start && (state === "runs" || state === "failed")));
  useLayoutEffect(() => { // at a glance nothing scrolls: in a low window, or with large letters, less of it shows
    if (wait && !whole && tight < 2 && words.current!.scrollHeight > words.current!.clientHeight + 1) setLess({ place, by: tight + 1 });
  });
  useLayoutEffect(() => { words.current!.scrollTop = 0; }, [place]);
  useFocusKept(words); // the option that was clicked goes away with its question
  const see = (
    <>
      <OpenOnGitHub quiet={acting} onAway={onAway} path={`${land.repo}/${pr ? `pull/${pr}` : `issues/${issue}`}`} />
      {issue ? <button type="button" aria-expanded={whole} onClick={() => setWhole(!whole)} className="min-h-[max(24px,2.4rem)] text-hot underline underline-offset-[3px]">{whole ? "Fechar o texto" : "Ver o texto todo"}</button> : null}
    </>
  );
  return (
    <section ref={ref} tabIndex={onClose ? -1 : undefined} aria-label={title} className={`part scroll-thin flex min-h-0 flex-col gap-[calc(0.5rem+0.3rem*var(--air))] overflow-y-auto rounded-panel border bg-cave p-panel shadow-panel outline-none! ${edge}`}>
      <header className={`flex shrink-0 items-start gap-[0.55rem] ${color}`}>
        <Icon name={live?.work ? WORKS[live.work].icon : icon} />
        <h2 className="line-clamp-3 min-w-0 flex-1 font-semibold wrap-anywhere" title={underOf(title, original)}>{title}</h2>
        {onClose ? <button type="button" aria-label="Fechar a tarefa" onClick={onClose} className="grid h-[max(24px,2rem)] w-[max(24px,2rem)] place-items-center rounded-control text-soft hover:text-line"><Icon name="x" /></button> : null}
      </header>
      {/* In a low window these words give their room to the steps, but not a question nor the whole text: then the card scrolls. */}
      <div ref={words} className={`scroll-thin flex flex-col empty:hidden *:shrink-0 gap-[calc(0.5rem+0.3rem*var(--air))] overflow-y-auto ${!stages.length ? "min-h-0" : wait || whole ? "max-h-[45%] shrink-0" : "max-h-[45%] min-h-[1.4rem]"}`} tabIndex={whole ? 0 : wait && wait.questions.length > 1 ? -1 : undefined}>
        {wait ? <Asked land={land} board={board} issue={issue} whole={whole} read={read} tight={tight} held={going || writing.sending} now={now} writing={writing} /> : null}
        {failure ? <><h3 className="text-[1.5rem]/[1.25] font-semibold">Não deu certo</h3><Why why={failure.why} whole={whole} />{land.driver === "running" ? <p className="text-soft">O executor tenta de novo sozinho.</p> : land.can_start ? null : <p className="text-soft">Volta quando o executor for aberto de novo.</p>}</> : null}
        {live ? <p className="text-soft">{[live.work ? WORKS[live.work].does : "Trabalho não informado", aiOf(live.ai), minutesOf(live.minutes)].join(" · ")}</p> : null}
        {running ? <Progress running={running} stages={board!.stages} /> : null}
        {state === "waits" && !wait ? <p className="text-soft">Espera você.</p> : null}
        {state === "unplanned" ? <p className="text-soft">Ainda sem plano. Ninguém começa esta tarefa antes disso.</p> : null}
        {state === "queued" ? why ? <><p>Não pode começar ainda.</p><Said>{whyOf(why)}</Said></> : <p className="text-soft">{land.driver === "none" ? "Está anotada. Aqui ninguém começa tarefas sozinho ainda." : `${first ? "É a próxima." : "Na fila."}${going ? "" : land.can_start ? " Só começa quando você mandar." : " Não começa por aqui: falta dizer ao app como abrir o executor deste projeto."}`}</p> : null}
        {can && land.can_start ? <p className="text-note text-soft">{usualOf(land)}</p> : null}
        {state === "done" && ready ? <p className="text-soft">Pronta {agoOf(ready.at, now)}{delivered ? { yes: ", publicada", no: ", ainda não publicada", unknown: "" }[delivered.published.state] : ""}</p> : null}
        {state === "gone" ? <p className="text-soft">Não está entre as tarefas lidas aqui: pode ser nova e ainda sem plano, ou já respondida, fechada ou antiga. O GitHub diz como está.</p> : null}
        {listed && listedAt && stateOfTask(land, board, issue) === "gone" ? <p className="text-note text-soft">Pela lista lida {agoOf(listedAt, now)}</p> : null}
        {whole && original ? <p className="select-text wrap-anywhere text-note text-soft">No GitHub: {original}</p> : null}
        {whole ? <Text land={land} issue={issue} onRead={setRead} /> : null}
      </div>
      <div className="flex shrink-0 flex-col gap-[calc(0.5rem+0.3rem*var(--air))]">
        {acting ? <Deeds land={land} lands={lands} issue={issue} state={state} wait={wait} ready={can} shown={Boolean(needOf(board, issue)?.change)} first={first} acts={acts} unread={unread} writing={writing} now={now} onAct={onAct}>{see}</Deeds>
          : <div className="flex flex-wrap items-center gap-x-[1rem] gap-y-[0.5rem]">{wait || board?.replay ? null : <div className="w-full empty:hidden"><Ended land={land} lands={lands} board={board} issue={issue} acts={acts} now={now} done={state === "done"} /></div>}{see}{wait ? <p className="w-full text-note text-soft">A resposta é dada lá.</p> : null}</div>}
        {children}
      </div>
      {!onClose ? null : !opened ? <p role="status" className="text-note text-soft">{board ? "Lendo os passos" : "Os passos ainda não foram lidos"}</p>
        : opened.problem ? <div role="alert"><p className="flex items-center gap-[0.5rem] text-bad"><Icon name="alert" />Os passos não foram lidos</p><Said>{opened.problem}</Said></div>
        : stages.length ? <Failure key={issue}><Suspense fallback={<p role="status" className="text-note text-soft">Lendo os passos</p>}><Steps stages={stages} /></Suspense></Failure>
        : state === "gone" || state === "unplanned" || (state === "queued" && acting) ? null : <p className="text-note text-soft">{land.driver === "none" ? "Nenhum agente trabalha aqui, então não há passos." : state === "queued" ? "Nenhum agente começou esta tarefa ainda." : "Os passos dela não estão guardados."}</p>}
    </section>
  );
}
