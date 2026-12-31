import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { Failure } from "@/components/Failure";
import { Icon, type IconName } from "@/components/Icon";
import { OutlineButton } from "@/components/OutlineButton";
import { Sheet } from "@/components/Sheet";
import { useFocusKept } from "@/components/useFocusBack";
import { changeOf, isOpen } from "@/lib/acts";
import { callBridge, type Act, type Board, type Deed, type Estimate, type Land, type Listed, type Need, type Running, type TaskText } from "@/lib/bridge";
import { formatDateTime } from "@/lib/format";
import { decideRest, move, placeOf, saidOf, versionOf } from "@/lib/interview";
import { KINDS, requestOf } from "@/lib/request";
import { agoOf, hardOf, leadOf, linesOf, minutesOf, silentOf, stageOf, stateOfTask, stopsOf, titleOf, underOf, UNKNOWN_STOP, usualOf, whoOf, whyOf, WORKS } from "@/lib/projects";

import { Deeds, Ended, idOf, Quiet, useDraft } from "./Deeds";
import { Choices, Explained, KindLine, Proof, ProofWhole, TIGHTEST, useChange } from "./Request";
import { Useful } from "./Useful";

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

/** What is behind a request, only when the person asks for it: the name on GitHub, the numbers, the words of the driver and of the agent.
 * `read`: the text of the task and its comments are below, whole, so they are not here. */
function Behind({ wait, need, title, foreign, read, now }: { wait: Land["waits"][number]; need: Need | undefined; title: string | null; foreign: string | null; read: boolean; now: Date }) {
  const change = need?.change && changeOf(need.change, leadOf(need.change.body));
  return (
    <>
      <p className="border-t border-rule pt-[0.5rem] text-soft">{title ? <b className="block select-text font-semibold wrap-anywhere text-line">{title}</b> : null}{[`Tarefa ${wait.issue}`, wait.pr ? `pull request ${wait.pr}` : "", wait.kind !== "green" ? "" : wait.commit ? `commit ${wait.commit.slice(0, 7)}` : "commit não lido", change?.pictures ? `${change.pictures === 1 ? "1 imagem" : `${change.pictures} imagens`} no GitHub` : ""].filter(Boolean).join(" · ")}</p>
      {foreign ? <Said>{foreign}</Said> : null}
      {wait.why ? <Said>{whyOf(wait.why)}</Said> : null}
      {change ? <p className="select-text wrap-anywhere">{change.says}</p> : null}
      {need?.change?.body ? <Whole text={need.change.body} /> : null}
      {!read && need?.comment ? <div><p className="text-note text-soft">{byOf({ ...need.comment, outside: false })}, {formatDateTime(need.comment.at)}</p><Whole text={need.comment.text} /></div> : null}
      {!read && need?.outsider ? <p className="text-note text-soft">{need.outsider.by ?? "Alguém"}, de fora do projeto, também comentou {agoOf(need.outsider.at, now)}.</p> : null}
      {!read && need?.kind === "label" ? <Whole text={need.body ?? ""} /> : null}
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

const LOOK: Record<ReturnType<typeof stateOfTask>, { icon: IconName; color: string; edge?: string; says: string }> = {
  waits: { icon: "bell", color: "text-need", edge: "border-need", says: "Tarefa que espera você" }, failed: { icon: "alert", color: "text-bad", edge: "border-bad", says: "Tarefa que falhou" }, runs: { icon: "ant", color: "text-hot", says: "Tarefa rodando" },
  queued: { icon: "leaf", color: "text-soft", says: "Tarefa na fila" }, unplanned: { icon: "minus", color: "text-soft", says: "Tarefa sem plano" }, done: { icon: "check", color: "text-soft", says: "Tarefa pronta" }, gone: { icon: "minus", color: "text-soft", says: "Tarefa" },
};
const GAP = "gap-[calc(0.5rem+0.3rem*var(--air))]";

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
  /** The person asked for this task: its steps are here too. */
  steps?: boolean;
  /** What the person asked for before, and why it could not be read. */
  acts: Act[];
  unread: string | null;
  onAct: (issue: number, deed: Deed) => Promise<Act>;
  /** The person went to GitHub, and may answer there. */
  onAway: () => void;
  /** Alone on the "Mesa", with room, in place of in the sheet. */
  big?: boolean;
  /** Leave it for later: the next one that waits comes in its place. */
  onLater?: () => void;
  /** What waits now in place of the one on the card, or after it. Without it, this same task as it is by now. */
  onMoved?: () => void;
  /** See it on the "Mesa", and from then on the others too. */
  onDesk?: () => void;
  /** How many more wait in this project. */
  others?: number;
};

/** One task, whole, in the sheet or on the "Mesa". */
export function Task({ land, lands, board, issue, listed, listedAt, now, acts, unread, onAct, steps = false, onAway, big = false, onLater, onMoved, onDesk, others = 0 }: Props) {
  const of = <T extends { issue: number }>(list: T[] | null | undefined) => list?.find((task) => task.issue === issue);
  const waits = of(land.waits), shown = useRef(waits), [, draw] = useState(0);
  // What the person reads stays under the pointer: only a click brings another request, also of the same task.
  const left = shown.current !== undefined && (!waits || versionOf(waits) !== versionOf(shown.current));
  if (!left) shown.current = waits;
  const wait = shown.current, moved = !left ? null : { says: waits ? "O pedido mudou enquanto estava aberto. Este não espera mais você." : "Este pedido não espera mais você.",
    goes: waits ? "Ver o pedido novo" : onMoved ? "Continuar" : "Ver como está", onGo: onMoved ?? (() => { shown.current = waits; setWhole(false); draw((times) => times + 1); }) };
  const failure = of(land.failed), live = board?.replay ? undefined : of(land.running), queued = of(board?.next), next = queued ?? (land.next?.issue === issue ? land.next : undefined), delivered = of(board?.delivered), ready = delivered ?? (land.last?.issue === issue ? land.last : listed?.group === "done" && listed.at ? { ...listed, at: listed.at } : undefined);
  const running = of(board?.running), opened = steps && board?.opened?.issue === issue ? board.opened : null;
  const state = stateOfTask(land, board, issue, listed), why = queued?.why ?? (queued ? null : listed?.why), { icon, color, edge, says } = LOOK[state], pr = wait?.pr ?? delivered?.pr;
  const named = [wait, failure, live, running, next, ready, listed, opened].find((task) => task?.title), last = useRef(named);
  if (named) last.current = named; // one that leaves the lists while it is open keeps its name
  const title = titleOf({ issue, title: last.current?.title ?? null }), original = last.current?.original;
  const [whole, setWhole] = useState(false), stages = wait && !whole ? [] : opened?.view?.stages ?? [], [read, setRead] = useState(false), words = useRef<HTMLDivElement>(null);
  const writing = useDraft(idOf(land, issue)), place = wait ? placeOf(writing.draft, wait) : 0, [less, setLess] = useState({ place, by: 0 }), tight = !whole && less.place === place ? less.by : 0; // each question has its own room
  const can = state === "queued" && why === null, first = (board?.next.find(({ why }) => why === null) ?? land.next)?.issue === issue;
  const going = acts.some((act) => act.project === land.index && act.issue === issue && isOpen(act)); // and then it can be taken out of the line, whatever the task is by now
  const acting = !board?.replay && issue > 0 && (going || (wait ? land.can_start || wait.conversation === null : state === "queued" ? can : land.can_start && (state === "runs" || state === "failed")));
  useLayoutEffect(() => { // at a glance nothing scrolls: in a low window, or with large letters, less of it shows
    if (wait && !whole && tight < TIGHTEST && words.current!.scrollHeight > words.current!.clientHeight + 1) setLess({ place, by: tight + 1 });
  });
  useLayoutEffect(() => { words.current!.scrollTop = 0; }, [place]);
  useFocusKept(words); // the option that was clicked goes away with its question
  const need = needOf(board, issue), held = going || writing.sending || left;
  const green = wait?.kind === "green" && need?.change && wait.pr && wait.commit ? wait : null, change = useChange(land.index, green && green.pr, green && green.commit, land.github.at);
  const ask = wait ? requestOf(wait, { name: wait.named ? wait.title : null, says: need?.says, place, can: { start: land.can_start, letIn: land.can_start && Boolean(need?.change && wait.pr && wait.commit), answer: land.can_start || wait.conversation === null } }) : null;
  const asked = wait?.explained ?? null, many = wait?.questions.length ?? 0, rest = wait && decideRest(writing.draft, wait), taken = wait && many ? saidOf(writing.draft, wait)[place].taken : false;
  const see = (
    <>
      {wait && onLater ? <Quiet onClick={onLater}>Deixar para depois</Quiet> : null}
      {ask && acting && !whole ? null : <OpenOnGitHub quiet={acting} onAway={onAway} path={`${land.repo}/${pr ? `pull/${pr}` : `issues/${issue}`}`} />}
      {issue ? <button type="button" aria-expanded={whole} onClick={() => setWhole(!whole)} className="min-h-[max(24px,2.4rem)] text-hot underline underline-offset-[3px]">{ask ? whole ? "Fechar os detalhes" : "Detalhes" : whole ? "Fechar o texto" : "Ver o texto todo"}</button> : null}
      {wait && onDesk ? <Quiet onClick={onDesk}>Na mesa</Quiet> : null}
    </>
  );
  const inner = (
    <>
      {ask ? null : <h3 className="line-clamp-3 shrink-0 text-lead/[1.25] font-semibold wrap-anywhere" title={underOf(title, original)}>{title}</h3>}
      {/* In a low window these words give their room to the steps, but not a question nor the whole text: then the card scrolls. */}
      <div ref={words} className={`scroll-thin flex flex-col empty:hidden *:shrink-0 gap-[calc(0.5rem+0.3rem*var(--air))] overflow-y-auto ${!stages.length ? "min-h-0" : wait || whole ? "max-h-[45%] shrink-0" : "max-h-[45%] min-h-[1.4rem]"}`} tabIndex={whole ? 0 : wait && wait.questions.length > 1 ? -1 : undefined}>
        {wait && ask ? (
          <>
            {many > 1 ? <div className="-my-[0.5rem] flex flex-wrap items-center gap-x-[1rem] text-note text-soft"><p role="status">Pergunta {place + 1} de {many}{taken ? ", pela recomendação" : ""}</p>{place && !held ? <Quiet onClick={() => writing.write(move(writing.draft, wait, -1))}>Anterior</Quiet> : null}{rest && acting && !held ? <Quiet onClick={() => writing.write(rest)}>Decidir o resto</Quiet> : null}</div> : null}
            <Explained ask={ask} of={{ project: land.index, issue }} big={big} tight={tight} proof={!green ? null : change ? <Proof change={change} review={green.review} commit={green.commit} tight={tight} /> : <p role="status" className="text-note text-soft">Lendo o que mudou</p>} />
            {wait.kind === "green" && land.can_start && !need?.change ? <p className="text-soft">Ainda não dá para deixar entrar: {board ? "o que mudou não foi lido, ou veio de fora do projeto." : "lendo o que mudou."}</p> : null}
            {whole && green && change ? <ProofWhole change={change} review={green.review} /> : null}
            {whole ? <Behind wait={wait} need={need} title={wait.original ?? wait.title} foreign={wait.lacks.includes("text") ? wait.questions[place]?.text ?? null : null} read={read} now={now} /> : null}
          </>
        ) : null}
        {failure ? <><h3 className="text-[1.5rem]/[1.25] font-semibold">Não deu certo</h3><Why why={failure.why} whole={whole} />{land.driver === "running" ? <p className="text-soft">O executor tenta de novo sozinho.</p> : land.can_start ? null : <p className="text-soft">Volta quando o executor for aberto de novo.</p>}</> : null}
        {live ? <p className="text-soft">{[live.work ? WORKS[live.work].does : "Trabalho não informado", whoOf(live), hardOf(live.ai, live.effort), minutesOf(live.minutes)].filter(Boolean).join(" · ")}</p> : null}
        {running ? <Progress running={running} stages={board!.stages} /> : null}
        {state === "waits" && !wait ? <p className="text-soft">Espera você.</p> : null}
        {state === "unplanned" ? <p className="text-soft">Ainda sem plano. Ninguém começa esta tarefa antes disso.</p> : null}
        {state === "queued" ? why ? <><p>Não pode começar ainda.</p><Said>{whyOf(why)}</Said></> : <p className="text-soft">{land.driver === "none" ? "Está anotada. Aqui ninguém começa tarefas sozinho ainda." : `${first ? "É a próxima." : "Na fila."}${going ? "" : land.can_start ? " Só começa quando você mandar." : " Não começa por aqui: falta dizer ao app como abrir o executor deste projeto."}`}</p> : null}
        {can && land.can_start ? <p className="text-note text-soft">{usualOf(land)}</p> : null}
        {state === "done" && ready ? <p className="text-soft">Pronta {agoOf(ready.at, now)}{delivered ? { yes: ", publicada", no: ", ainda não publicada", unknown: "" }[delivered.published.state] : ""}</p> : null}
        {state === "gone" ? <p className="text-soft">Não está entre as tarefas lidas aqui: pode ser nova e ainda sem plano, ou já respondida, fechada ou antiga. O GitHub diz como está.</p> : null}
        {listed && listedAt && stateOfTask(land, board, issue) === "gone" ? <p className="text-note text-soft">Pela lista lida {agoOf(listedAt, now)}</p> : null}
        {whole && original && !ask ? <p className="select-text wrap-anywhere text-note text-soft">No GitHub: {original}</p> : null}
        {whole ? <Text land={land} issue={issue} onRead={setRead} /> : null}
      </div>
      <div className="flex shrink-0 flex-col gap-[calc(0.5rem+0.3rem*var(--air))]">
        {state === "done" && board && delivered && land.driver !== "none" && !board.replay ? <Useful key={issue} land={land} issue={issue} title={title} reading={board.parts.reading} /> : null}
        {acting || moved ? <Deeds moved={moved} land={land} lands={lands} issue={issue} state={moved ? "waits" : state} wait={wait} ask={ask} askedAt={asked} big={big} tight={tight} ready={can} first={first} acts={acts} unread={unread} writing={writing} now={now} onAct={onAct}>{see}</Deeds>
          : <div className="flex flex-wrap items-center gap-x-[1rem] gap-y-[0.5rem]">{wait || board?.replay ? null : <div className="w-full empty:hidden"><Ended land={land} lands={lands} board={board} issue={issue} acts={acts} now={now} done={state === "done"} /></div>}{ask?.choices.length ? <div className="w-full"><Choices ask={ask} of={{ project: land.index, issue }} picked={null} big={big} tight={tight} held onPick={() => {}} /></div> : null}{see}{wait ? <p className="w-full text-note text-soft">A resposta é dada lá.</p> : null}</div>}
      </div>
      {!steps || wait && !whole ? null : !opened ? <p role="status" className="text-note text-soft">{board ? "Lendo os passos" : "Os passos ainda não foram lidos"}</p>
        : opened.problem ? <div role="alert"><p className="flex items-center gap-[0.5rem] text-bad"><Icon name="alert" />Os passos não foram lidos</p><Said>{opened.problem}</Said></div>
        : stages.length ? <Failure key={issue}><Suspense fallback={<p role="status" className="text-note text-soft">Lendo os passos</p>}><Steps stages={stages} /></Suspense></Failure>
        : state === "gone" || state === "unplanned" || (state === "queued" && acting) ? null : <p className="text-note text-soft">{land.driver === "none" ? "Nenhum agente trabalha aqui, então não há passos." : state === "queued" ? "Nenhum agente começou esta tarefa ainda." : "Os passos dela não estão guardados."}</p>}
    </>
  );
  const beside = wait ? [wait.since ? agoOf(wait.since, now) : "", others > 0 ? `mais ${others} aqui` : ""] : [];
  return big ? (
    <section aria-label={ask?.title ?? title} className={`part scroll-thin flex h-full min-h-0 flex-col overflow-y-auto bg-cave px-[2rem] py-[1.2rem] outline-none! ${GAP}`}>
      <header className="flex shrink-0 items-start">{ask ? <KindLine ask={ask} beside={[land.name, ...beside]} /> : <p className={`flex items-center gap-[0.55rem] text-note ${color}`}><Icon name={icon} />{says}</p>}</header>
      {inner}
    </section>
  ) : (
    <Sheet title={ask ? KINDS[ask.kind].name : says} icon={ask ? KINDS[ask.kind].icon : live?.work ? WORKS[live.work].icon : icon} look={color} edge={edge} beside={ask ? [ask.time, ...beside].filter(Boolean).join(" · ") : ""} inner={`flex flex-col p-panel ${GAP}`}>{inner}</Sheet>
  );
}
