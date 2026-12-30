import { useContext, useEffect, useState } from "react";

import { Icon } from "@/components/Icon";
import { InSheet, Sheet } from "@/components/Sheet";
import { actOf, follow } from "@/lib/acts";
import { callBridge, type Act, type Deed, type Land, type OneResearch, type Picks, type Research, type Researches } from "@/lib/bridge";
import { agoOf, WORKS } from "@/lib/projects";

import { Came, Quiet } from "./Deeds";
import { Empty, Item } from "./Queue";
import { Choices } from "./Request";
import { Said, Whole } from "./Task";

/** `all` null: not read yet, or `failed` says why. */
type Kept = { all: Picks | null; failed: string | null };

const NOT_FETCHED = "Este computador ainda não baixou este projeto do GitHub", GONE = "Esta pesquisa não está mais no projeto";
const NO_LIST = { no_branch: NOT_FETCHED, no_folder: "Nenhuma pesquisa neste projeto ainda", failed: "As pesquisas não foram lidas" };
const NO_TEXT = { no_branch: NOT_FETCHED, no_folder: GONE, no_such: GONE, large: "Grande demais para ler aqui, passa de 256 KB", failed: "A pesquisa não foi lida" };

const whyOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
/** Under which name the answer is kept. shortcut: two projects with a file of the same name share it; put the project in the name when that happens. */
const pickOf = (name: string) => `research/${name}`;
/** What was answered. null: nothing, or an option that the question does not have any more. */
const answerOf = ({ name, question }: Research, picks: Picks | null) => {
  const pick = picks?.[pickOf(name)];
  return pick && question?.options.some((option) => option.name === pick.variant) ? pick : null;
};
/** A research says its day and no hour. */
function dayOf(date: string | null, now: Date): string {
  if (!date) return "sem data";
  const at = new Date(`${date}T00:00`);
  return now.getTime() - at.getTime() < 86_400_000 ? "hoje" : agoOf(at.toISOString(), now);
}

/** Asked once, when it opens. When Python itself does not answer, `lost` says it as Python says that git failed. */
function useOnce<T>(ask: () => Promise<T>, lost: (said: string) => T): T | null {
  const [heard, setHeard] = useState<T | null>(null);
  useEffect(() => {
    let gone = false;
    void ask().catch((error: unknown) => lost(whyOf(error))).then((said) => { if (!gone) setHeard(said); });
    return () => { gone = true; };
  }, []); // eslint-disable-line -- once
  return heard;
}

function Failed({ says, why }: { says: string; why: string | null }) {
  return <div role="alert"><p className="flex items-center gap-[0.5rem] text-bad"><Icon name="alert" className="shrink-0" />{says}</p>{why ? <p className="select-text wrap-anywhere text-note text-soft">{why}</p> : null}</div>;
}
/** Why there is nothing to show. */
const Nothing = ({ why, says, said }: { why: string | null; says: string; said: string | null }) => (why === "failed" ? <Failed says={says} why={said} /> : <Empty>{says}</Empty>);

const INNER = "flex flex-col gap-[calc(0.5rem+0.3rem*var(--air))] p-panel *:shrink-0";
type ListProps = {
  land: Land;
  heard: Researches | null;
  kept: Kept;
  /** GitHub has changes that were not fetched to this computer. null: not known. */
  behind: boolean | null;
  now: Date;
  onOpen: (name: string) => void;
};
/** Every research of a project, with the sign of who waits on each one that asks something and has no answer. */
export function List({ land, heard, kept, behind, now, onOpen }: ListProps) {
  const noteOf = (one: Research) => {
    if (one.why) return NO_TEXT[one.why];
    if (!one.question || !kept.all) return undefined;
    const answer = answerOf(one, kept.all);
    return answer ? `Respondida: ${answer.variant}` : "Espera você";
  };
  return (
    <Sheet title="Pesquisas" icon="search" beside={land.name} walks inner={INNER}>
      {!heard ? <p role="status" className="text-soft">Lendo as pesquisas</p> : heard.why ? <Nothing why={heard.why} says={NO_LIST[heard.why]} said={heard.said} /> : heard.list?.length ? (
        <div>
          {heard.list.map((one) => {
            const waits = one.question !== null && kept.all !== null && !answerOf(one, kept.all);
            return <Item key={one.name} icon={waits ? "bell" : WORKS.scout.icon} look={waits ? "text-need" : undefined} title={one.title ?? one.name} original={one.original} beside={dayOf(one.date, now)} note={noteOf(one)} onOpen={() => onOpen(one.name)} />;
          })}
        </div>
      ) : <Empty>{NO_LIST.no_folder}</Empty>}
      {kept.failed ? <Failed says="O que você já respondeu não pôde ser lido" why={kept.failed} /> : null}
      {behind === false ? null : <p className="text-note text-soft">{behind ? "O GitHub tem mudanças mais novas, que este computador ainda não baixou" : "Não se sabe se o GitHub tem outras mais novas"}</p>}
    </Sheet>
  );
}

/** The question, and the answer that is kept on this computer for an agent to read. */
function Question({ research, question, kept, now, onAnswer }: { research: Research; question: NonNullable<Research["question"]>; kept: Kept; now: Date; onAnswer: (variant: string) => Promise<void> }) {
  const [busy, setBusy] = useState(false), [failed, setFailed] = useState<string | null>(null);
  const answer = answerOf(research, kept.all);
  if (!question.options.length) return <><Whole text={question.text} /><p className="text-note text-soft">A pergunta veio sem opções para clicar. Responda na conversa com o agente.</p></>;
  const send = (variant: string) => {
    setBusy(true);
    setFailed(null);
    onAnswer(variant).catch((error: unknown) => setFailed(whyOf(error))).finally(() => setBusy(false));
  };
  return (
    <>
      <h3 className="select-text whitespace-pre-line text-[1.5rem]/[1.25] font-semibold wrap-anywhere">{question.text}</h3>
      <Choices ask={{ why: question.why, choices: question.options.map(({ name, meaning }) => ({ does: "option", name, then: meaning, picture: null, recommended: name === question.recommended })) }} picked={answer?.variant ?? null} held={busy} onPick={({ name }) => { if (name !== answer?.variant) send(name); }} />
      {question.why && question.recommended === null ? <Said>{question.why}</Said> : null}
      {answer ? <p role="status" className="flex items-start gap-[0.5rem] wrap-anywhere"><Icon name="check" className="mt-[0.05em] shrink-0" /><span>{answer.by === "agent" ? "Um agente anotou" : "Você respondeu"}: {answer.variant}<span className="text-soft">, {agoOf(answer.picked_at, now)}</span></span></p> : null}
      {kept.failed ? <Failed says="O que você já respondeu não pôde ser lido" why={kept.failed} /> : null}
      {failed ? <Failed says="Não deu para guardar" why={failed} /> : null}
      <p className="text-note text-soft">Um clique responde, e dá para trocar. Fica neste computador, para um agente ler. Não vai ao GitHub e não aprova nada.</p>
    </>
  );
}

type StepProps = {
  /** What was asked before, of any task, and why it could not be read. */
  acts: Act[];
  unread: string | null;
  onAct: (issue: number, deed: Deed) => Promise<Act>;
  onTask: (issue: number) => void;
};
type StepOf = NonNullable<Research["steps"]>[number];
/** One next step, and the task that it became. The list of acts tells it, but for a click that was refused at once. */
function Step({ land, research, step, now, acts, onAct, onTask }: Omit<StepProps, "unread"> & { land: Land; research: string; step: StepOf; now: Date }) {
  const [said, setSaid] = useState<Act | null>(null), [busy, setBusy] = useState(false), [failed, setFailed] = useState<string | null>(null);
  const act = said ? follow({ act: said, listed: false, moment: null }, acts, "")!.act : acts.find(({ project, mark }) => project === land.index && mark === step.mark);
  const file = () => {
    setBusy(true);
    setFailed(null);
    onAct(0, { kind: "file", research, mark: step.mark }).then(setSaid, (error: unknown) => setFailed(whyOf(error))).finally(() => setBusy(false));
  };
  return (
    <li>
      <p className="select-text wrap-anywhere"><b className="font-semibold">{step.title}</b>{step.changes ? <span className="text-soft">: {step.changes}</span> : null}</p>
      {busy ? <p role="status" className="text-soft">Criando a tarefa no GitHub</p> : act ? <Came act={act} told={actOf(act, [land], land.index)} now={now} onOpen={act.state === "done" ? () => onTask(act.issue) : undefined} /> : null}
      {failed ? <Failed says="Não deu para pedir" why={failed} /> : null}
      {!act || act.state === "refused" ? <Quiet disabled={busy} aria-label={`Virar tarefa: ${step.title}`} onClick={file}>Virar tarefa</Quiet> : null}
    </li>
  );
}

const bare = (text: string) => text.replace(/\s/g, "");
/** The next steps, each with its button. When the research has other words there too, all of it comes first, as written. */
function Steps({ research, next, unread, ...rest }: StepProps & { land: Land; research: Research; next: string; now: Date }) {
  const steps = research.steps ?? [], all = steps.map(({ title, changes }) => `- ${title}${changes ? `: ${changes}` : ""}`).join("");
  return (
    <div>
      <h3 className="font-semibold">Próximos passos</h3>
      {bare(all) === bare(next) ? null : <Whole text={next} />}
      {steps.length ? <ul className="mt-[0.4rem] grid gap-[0.6rem]">{steps.map((step, place) => <Step key={place} research={research.name} step={step} {...rest} />)}</ul> : null}
      {steps.length && unread ? <Failed says="O que você já pediu não pôde ser lido" why={unread} /> : null}
    </div>
  );
}

type OneProps = StepProps & { land: Land; heard: OneResearch | null; kept: Kept; now: Date; onAnswer: (variant: string) => Promise<void> };
/** One research, whole: what the person needs to decide comes first. */
export function One({ land, heard, kept, now, onAnswer, acts, unread, onAct, onTask }: OneProps) {
  const research = heard?.research;
  return (
    <Sheet title="Pesquisa" icon="search" beside={research ? dayOf(research.date, now) : ""} inner={INNER}>
      {!heard ? <p role="status" className="text-soft">Lendo a pesquisa</p> : heard.why ? <Nothing why={heard.why} says={NO_TEXT[heard.why]} said={heard.said} /> : null}
      {research ? (
        <>
          <h3 className="select-text text-lead/[1.25] font-semibold wrap-anywhere" title={research.original ?? undefined}>{research.title ?? research.name}</h3>
          {research.part ? <Whole text={research.part} /> : null}
          {research.question ? <Question research={research} question={research.question} kept={kept} now={now} onAnswer={onAnswer} /> : null}
          {research.next ? <Steps land={land} research={research} next={research.next} now={now} acts={acts} unread={unread} onAct={onAct} onTask={onTask} /> : null}
          {research.part || research.question || research.next ? null : <p className="text-soft">Esta pesquisa não tem a parte em português, para decidir.</p>}
          {research.rest ? <div className="border-t border-rule pt-[0.5rem]"><Whole text={research.rest} /></div> : null}
        </>
      ) : null}
    </Sheet>
  );
}

function Opened({ name, ...rest }: Omit<OneProps, "heard"> & { name: string }) {
  const heard = useOnce(() => callBridge("research", { project: rest.land.index, name }), (said): OneResearch => ({ why: "failed", said, research: null }));
  return <One {...rest} heard={heard} />;
}

type Props = Omit<ListProps, "heard" | "kept"> & StepProps & {
  /** The one that was opened from the list. null: none. */
  name: string | null;
};
/** The researches of a project, and over them the one that is open. Nothing is asked before they open. */
export function Reports({ name, acts, unread, onAct, onTask, ...list }: Props) {
  const heard = useOnce(() => callBridge("researches", { project: list.land.index }), (said): Researches => ({ why: "failed", said, list: null }));
  const read = useOnce<Kept>(() => callBridge("dev_picks", {}).then((all) => ({ all, failed: null })), (failed) => ({ all: null, failed }));
  const [newer, setNewer] = useState<Picks | null>(null), kept = newer ? { all: newer, failed: null } : read ?? { all: null, failed: null }, place = useContext(InSheet), { land, now } = list;
  return (
    <>
      <InSheet.Provider value={{ ...place, on: place.on && name === null }}><List {...list} heard={heard} kept={kept} /></InSheet.Provider>
      {name === null ? null : <InSheet.Provider value={{ ...place, deep: true }}><Opened key={name} name={name} land={land} now={now} kept={kept} acts={acts} unread={unread} onAct={onAct} onTask={onTask} onAnswer={(variant) => callBridge("dev_pick", { prototype: pickOf(name), variant }).then(setNewer)} /></InSheet.Provider>}
    </>
  );
}
