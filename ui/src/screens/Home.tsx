import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { Icon, type IconName } from "@/components/Icon";
import { Bar, BarButton, OutlineButton } from "@/components/OutlineButton";
import { ProjectList } from "@/components/ProjectList";
import { Search, type PageFunction } from "@/components/Search";
import { Segments } from "@/components/Segments";
import { Setting, Settings } from "@/components/Settings";
import { InSheet, Sheet, SHEET, useSheets } from "@/components/Sheet";
import { SmallMap } from "@/components/SmallMap";
import { WhoIsWho } from "@/components/WhoIsWho";
import { actOf, askedOf, oneClick, unsaidOf, type Asked } from "@/lib/acts";
import { callBridge, type Act, type Deed, type Land } from "@/lib/bridge";
import { callsOf } from "@/lib/day";
import { calledOf, nestOf, partOf, placesOf, type Click, type Place } from "@/lib/farm";
import { crowdOf, touchedBy } from "@/lib/fronts";
import { useSettings } from "@/lib/look";
import { isOpen, type View } from "@/lib/sheet";
import { keyOf, type Waiting } from "@/lib/waiting";
import { agoOf, sentBack, silentOf, staleOf, stateOf, titleOf, underOf, unreadOf, unreadWhy } from "@/lib/projects";
import { useActs, useBoard, useLand, useTasks } from "@/lib/usePoll";
import type { Scene } from "@/scene/scene";
import { SOILS } from "@/scene/soils";
import { drawFigure } from "@/scene/whoIsWho";

import { AllTasks } from "./AllTasks";
import { Day } from "./Day";
import { Ended } from "./Deeds";
import { Desk, Where } from "./Desk";
import { Farm } from "./Farm";
import { FrontPanel } from "./Fronts";
import { KeptFailures } from "./KeptFailures";
import { LimitLines, LimitPanel, plansOf } from "./Limits";
import { Management } from "./Management";
import { entriesOf, More } from "./More";
import { Opening } from "./Opening";
import { PartPanel, Queue } from "./Queue";
import { Reports } from "./Reports";
import { Structure } from "./Structure";
import { Task } from "./Task";

const DevBar = lazy(() => import("@/dev/DevBar")); // asked for when dev mode is entered, never before

const NONE: Land[] = [], NO_ACTS: Act[] = [];
/** A nest whose parts nobody knows waits this long for them; then it opens without them, and is dug again when they come. */
const PATIENCE_MS = 1500;

const SIGN: Record<string, { icon: IconName; color: string }> = {
  waits: { icon: "bell", color: "text-need" }, failed: { icon: "alert", color: "text-bad" }, runs: { icon: "ant", color: "text-hot" }, quiet: { icon: "nest", color: "text-soft" },
};

/** Other names that the search knows them by. */
const WORDS: Partial<Record<View["name"], string>> = {
  tasks: "lista issues prontas entregas feitas sem plano", reports: "estudos perguntas responder", management: "tempo custo medidas", list: "lista de projetos",
  settings: "ajustes cores letra modo claro escuro espaço terra estrela", who: "formigas saúvas formigueiro",
};

/** In a nest the words come when the cut has opened: before that they would lie over the land. */
const COMES = "transition-opacity delay-300 starting:opacity-0";

/** One thing that the person has to know about what is on the screen. Whole under the pointer. `onOpen`: a click shows what it is about. */
function Said({ icon = "alert", bad = false, raw, onOpen, children }: { icon?: IconName; bad?: boolean; raw?: string | null; onOpen?: () => void; children: string }) {
  const words = <><Icon name={icon} /><span className="truncate">{children}</span></>;
  return (
    <p role="status" title={[children, raw].filter(Boolean).join("\n")} className={`flex h-control min-w-0 items-center gap-[0.5rem] rounded-control border bg-cave px-[0.8rem] ${bad ? "border-bad text-bad" : "border-frame text-soft"}`}>
      {onOpen ? <button type="button" onClick={oneClick(onOpen)} className="-mx-[0.8rem] flex h-full min-w-0 items-center gap-[0.5rem] rounded-control px-[0.8rem] underline underline-offset-[3px] hover:bg-wash">{words}</button> : words}
    </p>
  );
}

/** Nothing to draw yet, or nothing at all: why, in the middle of the window. */
function Middle({ title, raw, children }: { title: string; raw?: string | null; children?: ReactNode }) {
  return (
    <div role="status" className="part absolute inset-0 z-10 grid place-content-center justify-items-center gap-[0.7rem] bg-sky p-[2rem] text-center">
      <h1 className="text-title font-semibold">{title}</h1>
      {children}
      {raw ? <p className="max-w-[60ch] select-text wrap-anywhere text-note text-soft">{raw}</p> : null}
    </div>
  );
}

/** What GitHub did not answer, of all the projects in one line. */
function offline(lands: Land[], now: Date): string | null {
  const silent = lands.filter(({ github }) => github.failed);
  if (!silent.length) return null;
  const oldest = silent.flatMap(({ github }) => github.at ?? []).sort()[0];
  return `${silentOf(silent)}${silent.length < lands.length ? ` em ${silent.length} de ${lands.length} projetos` : ""}, ${oldest ? `visto ${agoOf(oldest, now)}` : "nada foi lido dele"}`;
}

/** The one screen: the land with every project, and the nest of the one the person goes into. Esc is always one step back. */
export function Home() {
  const { look, chosen, change, problem } = useSettings();
  const [{ answer: lands, at, failed }, again] = useLand();
  const [inside, setInside] = useState<string | null>(null);
  const [near, setNear] = useState<string | null>(null);
  const [chose, setAsked] = useState<Asked | null>(null); // the task that waits and shows, null for the first
  const [open, setOpen] = useState<"search" | "day" | "waiting" | "structure" | null>(null); // outside the sheet
  const [structurePart, setStructurePart] = useState<string | null>(null);
  const [later, setLater] = useState<ReadonlySet<string>>(new Set()); // shortcut: until the window closes. To keep it is for when somebody misses it
  const [first, setFirst] = useState<{ project: number; issue: number } | null>(null); // what the "Mesa" opens on. null: the first of its list
  const [last, setLast] = useState<Click | null>(null);
  const [map, setMap] = useState<"over" | "held" | null>(null);
  const [close, setClose] = useState(false);
  const [used, setUsed] = useState(false); // the hint is for who has not done anything yet
  const [broken, setBroken] = useState<string | null>(null);
  const [dev, setDev] = useState(false);
  const scene = useRef<Scene | null>(null), page = useRef<HTMLElement>(null), sheet = useRef<HTMLElement>(null), day = useRef<HTMLElement>(null), waiting = useRef(0), went = useRef(false), opened = useRef({ id: "", once: false });
  const now = new Date();
  const sheets = useSheets(sheet), stack = sheets.stack ?? [], top = stack.at(-1), picked = top?.name === "task" ? top.id as number : null; // `picked`: the task that the person opened

  const projects = lands?.projects ?? NONE;
  const places = useMemo(() => (chosen ? placesOf(projects, chosen) : []), [projects, chosen]);
  const here = places.find(({ id }) => id === inside) ?? null, ahead = here ?? places.find(({ id }) => id === near) ?? null;
  const [{ answer, at: readAt, failed: unheard }, readBoard] = useBoard(ahead?.land.index ?? null, here ? picked : null);
  const board = answer?.error === null ? answer : null, replay = board?.replay ?? null;
  const [{ answer: tasks, failed: untold }, readTasks] = useTasks(here?.land.index ?? null, stack.some(({ name }) => name === "tasks"), picked !== null);
  const [late, setLate] = useState<string | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => setLate(ahead?.id ?? null), PATIENCE_MS);
    return () => window.clearTimeout(timer);
  }, [ahead?.id]);
  const [{ answer: told, failed: unasked }, readActs] = useActs(), requests = told?.acts ?? NO_ACTS;
  const known = Boolean(answer && (answer.error !== null || answer.parts.list || !answer.parts.reading)) || late === ahead?.id;
  const nest = useMemo(() => (ahead && known ? { place: ahead, inside: nestOf(ahead.land, answer, calledOf(requests, ahead.land.index, last)) } : null), [ahead, known, answer, requests, last]);
  // The front in the sheet stays lit in the nest while a task of it is open over it.
  const front = here && (stack.find(({ name }) => name === "front")?.id as number | undefined) || null, crowd = useMemo(() => crowdOf(here ? board?.fronts.list ?? [] : [], board?.parts.tasks ?? {}), [here, board]);
  const touched = useMemo(() => { const one = here && board?.fronts.list?.find(({ number }) => number === front); return one ? touchedBy(one, board!.parts.tasks) : null; }, [here, board, front]);
  useEffect(() => { if (last?.act && requests.some(({ id }) => id === last.act!.id)) setLast(null); }, [last, requests]); // from here on the list tells it

  const [unsorted, setUnsorted] = useState<string | null>(null); // why the last task was not put first
  const enter = useCallback((id: string, task: number | null = null) => { setUsed(true); setOpen(null); setMap(null); setInside(id); sheets.put(task === null ? null : [{ name: "task", id: task }]); setAsked(null); setUnsorted(null); }, []); // eslint-disable-line -- `put` only sets
  const desk = chosen?.desk === true, waitsIn = (land: Land) => land.waits.filter((wait) => !later.has(keyOf({ land, wait }))).sort((a, b) => Number(sentBack(a)) - Number(sentBack(b))); // what went back to its agent needs nothing: last
  const toDesk = (project: number, issue: number) => { setFirst({ project, issue }); setMap(null); setOpen("waiting"); };
  /** Into a nest. With the "Mesa" chosen, what waits there opens on it, over the nest. */
  const goIn = (id: string, task: number | null = null) => {
    const land = places.find((place) => place.id === id)?.land, wait = desk && land && (task === null ? waitsIn(land).find((one) => !sentBack(one)) : land.waits.find(({ issue }) => issue === task));
    enter(id, wait ? null : task);
    if (wait) toDesk(land.index, wait.issue);
  };
  const enterAt = (index: number, task: number | null = null) => { const place = places.find(({ land }) => land.index === index); if (place) goIn(place.id, task); };
  const leave = useCallback(() => { setOpen(null); setMap(null); sheets.put(null); setInside(null); setUnsorted(null); }, []); // eslint-disable-line -- `put` only sets
  const onNear = useCallback((id: string | null) => {
    window.clearTimeout(waiting.current);
    if (id !== null) waiting.current = window.setTimeout(() => setNear(id), 60); // a pointer that only passes digs nothing
  }, []);
  const lit = useCallback((id: string | null) => scene.current?.land.pick(id), []);
  const drawMap = useCallback((canvas: HTMLCanvasElement | null) => scene.current?.map(canvas), []);
  // Opened with --replay: into the nest of the first project, whose run it is.
  const begin = places[0]?.id;
  useEffect(() => {
    if (begin !== undefined) void callBridge("read", { project: 0, opened: null, stamp: null }).then((found) => { if ("replay" in found && found.replay) { setDev(true); enter(begin); } }, () => {});
  }, [begin, enter]);
  // GitHub is read every few minutes without a word. When the person asks for it, the header says so until it ends.
  const [reading, setReading] = useState(false), away = useRef<{ project: number; at: number } | null>(null);
  const refresh = (indexes: number[]) => void Promise.all(indexes.map((project) => callBridge("refresh", { project }))).then(() => { setReading(true); again(); readBoard(); }, () => {}); // a window without Python is said by `failed`
  useEffect(() => { if (!lands?.projects.some(({ github }) => github.reading)) setReading(false); }, [lands]);
  const readAllNow = () => void callBridge("tasks", { project: here!.land.index, stamp: null, now: true }).then(readTasks, readTasks);
  useEffect(() => { // the person answered there, maybe: it shows as soon as the window is back
    const onFocus = () => { if (away.current && Date.now() - away.current.at < 30 * 60_000) { refresh([away.current.project]); if (tasks && here?.land.index === away.current.project) readAllNow(); } };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  });
  const actIn = async (project: number, issue: number, deed: Deed) => {
    const starts = deed.kind === "start";
    if (starts) setLast({ project, issue, act: null }); // the lookout goes to the leaf at once
    const said = await callBridge("act", { project, issue, ...deed }).catch((error: unknown) => { if (starts) setLast(null); throw error; });
    if (starts) setLast({ project, issue, act: said });
    readActs(); again(); readBoard();
    if (deed.kind === "first" && said.state === "done") setUnsorted(null);
    if (said.state === "refused" && said.why.code === "changed") refresh([project]); // what is on the screen is older than what is there
    return said;
  };
  const act = (issue: number, deed: Deed) => actIn(here!.land.index, issue, deed);
  const putFirst = (issue: number) => void act(issue, { kind: "first" }).then((said) => setUnsorted(said.state === "refused" ? actOf(said, projects, said.project).text : null), (error) => setUnsorted(String(error)));
  /** A leaf at the entrance: a click puts the task first, and opens it. */
  const leaf = (issue: number) => { const can = board?.replay ? [] : board?.next.filter(({ why }) => why === null) ?? []; if (issue !== picked && can.slice(1).some((task) => task.issue === issue)) putFirst(issue); };
  const star = (place: Place) => change({ stars: { [place.id]: !place.starred } });
  const search = () => { setUsed(true); setMap(null); setOpen("search"); };
  const openStructure = (part: string | null = null) => { setUsed(true); setMap(null); setStructurePart(part); setOpen("structure"); };
  /** A click on the page opens it in the sheet, in the place of what is there; the same click again closes it. */
  const show = (view: View) => { setUsed(true); setMap(null); setOpen(null); sheets.show(view); };
  const openTask = (issue: number) => sheets.into({ name: "task", id: issue });
  const leaveDev = () => { setDev(false); void callBridge("replay_stop", {}).then(readBoard); };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.altKey && event.code === "KeyD") { event.preventDefault(); return dev ? leaveDev() : setDev(true); }
      if (event.repeat || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || (event.key !== "Escape" && event.target instanceof HTMLElement && event.target.matches("input, select, textarea"))) return;
      if (open === "structure" && event.key !== "Escape") return;
      const act = {
        l: () => show({ name: "list" }), d: () => toDay(), m: () => { setUsed(true); setOpen(null); setMap(map ? null : "held"); }, "/": search, "0": () => { if (!here) scene.current?.land.whole(); },
        Escape: () => (open ? setOpen(null) : map ? setMap(null) : layers.length ? sheets.back() : leave()),
      }[event.key.toLowerCase() === "escape" ? "Escape" : event.key.toLowerCase()];
      if (!act) return;
      event.preventDefault(); // or the letter is typed in the field that opens
      act();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  useEffect(() => { // the keys go on from the header, when what had them went away and nothing else took them
    if (went.current && document.activeElement === document.body) page.current?.querySelector<HTMLElement>("header button")?.focus({ preventScroll: true });
    went.current = true;
  }, [inside, sheets.stack]);
  useEffect(() => {
    const onWheel = () => setUsed(true);
    window.addEventListener("wheel", onWheel, { once: true, passive: true });
    return () => window.removeEventListener("wheel", onWheel);
  }, []);

  const leaveIt = (one: Pick<Waiting, "land" | "wait">) => { setLater(new Set(later).add(keyOf(one))); setAsked(null); sheets.put(null); }; // the next one that waits comes in its place
  const seeOnDesk = (issue: number) => { change({ desk: true }); sheets.put(null); toDesk(here!.land.index, issue); };
  const waitsHere = here && !desk ? waitsIn(here.land) : [], pickedWait = here?.land.waits.find(({ issue }) => issue === picked);
  const { asked, wait } = here && !desk && sheets.stack === null ? askedOf(chose, here.id, waitsHere) : { asked: null, wait: null };
  useEffect(() => { if (asked && (asked.land !== chose?.land || asked.issue !== chose.issue || asked.title !== chose.title)) setAsked(asked); });
  // A start refused in the line is said until its card shows, which tells it too. Of several, one at a time.
  const refused = here && !replay ? unsaidOf(requests, here.land, board) : [], shows = picked ?? wait?.issue, saw = refused.find(({ issue }) => issue === shows)?.id, [untoldStart, ...others] = refused.filter(({ issue }) => issue !== shows);
  useEffect(() => { if (saw) void callBridge("saw_act", { id: saw }).then(readActs, () => {}); }, [saw, readActs]); // not kept: it is said again
  const unread = here ? unreadOf(here.land) : null;
  /** What the sheet holds: what the person opened, or, before they open or close anything in a nest, what waits for them there. */
  const layers: readonly (View | "waits")[] = sheets.stack ?? (asked ? ["waits"] : unread ? [{ name: "unread" }] : []);
  const [size, setSize] = useState(window.innerWidth);
  useEffect(() => { const onSize = () => setSize(window.innerWidth); window.addEventListener("resize", onSize); return () => window.removeEventListener("resize", onSize); }, []);
  // The list of the day is narrow, and at a width that no card changes, or the chambers would jump. Where a nest and its card would have no room beside it, only its counts show.
  const dayWide = Math.round(Math.min(22 * look.letter, 0.26 * size)), dayRoom = dayWide + 14, narrow = size - dayRoom - 36 - SHEET * look.letter < Math.max(28 * look.letter, 440), dayFolds = here !== null && narrow, dayShut = dayFolds && open !== "day";
  /** The keys go to the first line of the list of the day, or to its field, when what is open went away. With no line, to the list itself. */
  const toDay = (to = "[data-lines] button") => { setUsed(true); setMap(null); setOpen(dayFolds ? "day" : null); window.setTimeout(() => (day.current?.querySelector<HTMLElement>(to) ?? day.current)?.focus()); };
  const hint = !used && !here, raised = hint && size - dayRoom < 67 * look.letter; // no room beside the buttons
  const sheeted = Math.min(SHEET * look.letter, size - 36), legend = size - dayRoom - (layers.length ? sheeted + 12 : 0) >= (hint ? 98 : 58) * look.letter;
  // What the bars, the list and the sheet cover. In a nest the room of a sheet that opened once stays while the person is inside, or the chambers would jump;
  // and whether one will open by itself is known before the person goes in, so the nest is dug only once.
  const nestLeft = narrow ? 0 : 18 + dayRoom, wide = Math.min(sheeted + 18, size - 340), comes = ahead && (here ? layers.length > 0 : unreadOf(ahead.land) !== null || (!desk && waitsIn(ahead.land).length > 0));
  // A part is seen from near, beside its sheet and what was opened from there, where there is room for both. The others stay as they are under it.
  const about = stack.find(({ name }) => name === "part"), chamber = here && about && size - nestLeft - wide > 19 * look.letter ? { part: about.id as string | null, right: wide } : null;
  if (ahead) opened.current = { id: ahead.id, once: (comes === true && !chamber) || (opened.current.id === ahead.id && opened.current.once) };
  const margins = {
    land: { left: 18 + dayRoom + 3 * look.letter, top: 64, right: layers.length ? Math.max(18, Math.min(sheeted + 30, size - dayRoom - 250)) : 18, bottom: raised ? Math.round(24 + 5.6 * look.letter) : 50 },
    nest: { left: nestLeft, top: 64, right: opened.current.once ? wide : 0, bottom: narrow ? Math.round(16 + Math.max(34, 3.3 * look.letter)) : 12 },
  };

  const plans = lands && places.length ? plansOf(lands) : [];
  const functions: PageFunction[] = [
    { name: "O que espera você", icon: "bell", words: "perguntas decidir responder esperam", run: () => { if (!desk) return toDay(); setFirst(null); setOpen("waiting"); } },
    { name: "Guardar uma ideia", icon: "thought", words: "ideias nova", run: () => toDay("textarea") },
    ...(here ? [{ name: "Estrutura", icon: "rows" as const, words: "pastas arquivos arvore lista partes", run: () => openStructure(null) }, { name: "Fila", icon: "leaf" as const, words: "próximas tarefas", run: () => { if (!isOpen(stack, "queue")) show({ name: "queue" }); } }, { name: "Voltar ao terreno", icon: "arrow-left" as const, run: leave }] : []),
    ...entriesOf(here?.land ?? null).map(({ name, icon, title }) => ({ name: title, icon, words: WORDS[name], run: () => { if (!isOpen(stack, name)) show({ name }); } })),
    ...(plans.length ? [{ name: "Limite", icon: "coins" as const, words: "uso semana quanto cabe renova", run: () => { if (!isOpen(stack, "limit")) show({ name: "limit" }); } }] : []),
    { name: "Mapa", icon: "nest", run: () => setMap("held") },
    { name: "Ler o GitHub de novo", icon: "history", words: "atualizar agora", run: () => refresh(projects.map(({ index }) => index)) },
  ];
  const calls = callsOf(projects), silent = offline(projects, now), state = here && stateOf(here.land), stale = here && staleOf(here.land, now);
  const onAway = () => { if (here) away.current = { project: here.land.index, at: Date.now() }; };
  const deaf = failed && lands ? { why: failed, at } : here && unheard ? { why: unheard, at: readAt ?? at } : null;
  const said = [
    replay ? <Said key="replay" icon="history" bad>{`Repetição de uma tarefa passada, não é agora: ${replay.speed} vezes mais rápido`}</Said> : null,
    deaf ? <Said key="deaf" bad raw={deaf.why}>{`A última leitura falhou, a tela é de ${agoOf(deaf.at!.toISOString(), now).replace("agora", "há menos de 1 min")}`}</Said> : null,
    broken ? <Said key="broken" bad raw={broken}>Uma parte do desenho falhou</Said> : null,
    problem ? <Said key="problem" bad raw={problem}>Suas escolhas não estão sendo guardadas</Said> : null,
    untoldStart ? <Said key="refused" bad={untoldStart.tone === "bad"} raw={others.map(({ text }) => text).join("\n")} onOpen={() => { if (picked !== untoldStart.issue) show({ name: "task", id: untoldStart.issue }); }}>{`${others.length ? `1 de ${others.length + 1}. ` : ""}${untoldStart.text}`}</Said> : null,
    here && board?.parts.why ? <Said key="parts" bad raw={board.parts.why}>{!board.parts.list ? "As partes não foram lidas" : board.parts.lost ? "As partes são de antes, a última leitura falhou" : "As entregas de cada parte não foram lidas"}</Said> : null,
    here && nest?.inside.reading && nest.inside.parts.length ? <Said key="reads" icon="history">Lendo as partes</Said> : null, // without any, their one chamber is called so
    unsorted ? <Said key="unsorted" bad raw={unsorted}>A ordem não mudou</Said> : null,
    reading ? <Said key="reading" icon="history">Lendo o GitHub</Said>
      : here ? (stale ? <Said key="stale" icon="history" raw={here.land.github.why}>{stale}</Said> : null)
      : silent ? <Said key="silent" icon="history" raw={projects.find(({ github }) => github.why)?.github.why}>{silent}</Said> : null,
  ].filter(Boolean);

  const shared = { onAway, onAct: act, acts: requests, unread: unasked, lands: projects, board, now };
  /** What waits here shows by itself; when it stops waiting its place says so, and only a click brings another. */
  const waits = !here || !asked ? null : wait ? (
    <Task key={wait.issue} {...shared} land={here.land} issue={wait.issue} others={waitsHere.length - 1} onLater={() => leaveIt({ land: here.land, wait })} onDesk={() => seeOnDesk(wait.issue)} />
  ) : (
    <Sheet title="Não espera mais você" icon="check" inner="flex flex-col gap-[calc(0.5rem+0.3rem*var(--air))] p-panel">
      <h3 className="line-clamp-3 text-lead/[1.25] font-semibold wrap-anywhere" title={underOf(titleOf(asked), asked.original)}>{titleOf(asked)}</h3>
      <Ended land={here.land} lands={projects} board={board} issue={asked.issue} acts={requests} now={now} />
      <p className="flex flex-wrap items-center gap-x-[1rem] gap-y-[0.5rem]">
        <OutlineButton onClick={oneClick(() => (waitsHere.length ? setAsked(null) : sheets.close()))}>{waitsHere.length ? "Ver a próxima que espera" : "Fechar"}</OutlineButton>
        <button type="button" onClick={oneClick(() => openTask(asked.issue))} className="min-h-[max(24px,2.4rem)] text-hot underline underline-offset-[3px]">Ver esta tarefa</button>
      </p>
    </Sheet>
  );
  /** What each name of the sheet holds. */
  const bodies = (view: View, at: number): ReactNode => {
    if (view.name === "more") return <More inside={here?.land ?? null} onOpen={(name) => sheets.into({ name })} />;
    if (view.name === "list") return <ProjectList projects={projects} now={now} stars={places.filter(({ starred }) => starred).map(({ land }) => land.index)} onStar={(index) => { const place = places.find(({ land }) => land.index === index); if (place) star(place); }} onEnter={enterAt} onNear={(index) => lit(places.find(({ land }) => land.index === index)?.id ?? null)} />;
    if (view.name === "limit") return <LimitPanel plans={plans} projects={projects} inside={here?.land ?? null} now={now} onAsk={() => void callBridge("refresh_limit", {}).then(again, () => {})} />;
    if (view.name === "who") return <WhoIsWho draw={drawFigure(look.mode)} still={look.motion === "little"} />;
    if (view.name === "settings") return (
      <Settings look={look} onChange={change} problem={problem}>
        <Setting name="Pedidos"><Where desk={desk} onChange={(desk) => change({ desk })} /></Setting>
        {here ? <Setting name={`Terra de ${here.land.name}`}><Segments label={`Terra de ${here.land.name}`} value={here.soil} onChange={(soil) => change({ soils: { [here.id]: soil } })} options={Object.entries(SOILS).map(([value, { name, wet, dry }]) => ({ value, name, label: <i className="h-[1.5rem] w-[1.5rem] rounded-full border border-edge" style={{ background: look.mode === "light" ? dry : wet }} /> }))} /></Setting> : null}
        <KeptFailures keeps={chosen?.failures !== false} onChange={(failures) => change({ failures })} />
      </Settings>
    );
    if (!here) return null;
    if (view.name === "task") return <Task {...shared} steps land={here.land} issue={view.id as number} listed={tasks?.tasks.find(({ issue }) => issue === view.id)} listedAt={tasks?.at ?? null} onLater={pickedWait && (() => leaveIt({ land: here.land, wait: pickedWait }))} onDesk={pickedWait && (() => seeOnDesk(pickedWait.issue))} />;
    if (view.name === "queue") return <Queue land={here.land} board={board} now={now} onTask={openTask} onFirst={board?.replay ? null : putFirst} />;
    if (view.name === "part") return nest && <PartPanel part={partOf(nest.inside, board, view.id as string | null)} driver={here.land.driver} now={now} onTask={openTask} onStructure={view.id ? () => openStructure(view.id as string) : undefined} />;
    if (view.name === "front") return board && <FrontPanel front={board.fronts.list?.find(({ number }) => number === view.id) ?? null} land={here.land} places={board.parts.tasks} parts={board.parts.list} onTask={openTask} onAll={() => sheets.into({ name: "tasks" })} />;
    if (view.name === "tasks") return <AllTasks land={here.land} answer={tasks} failed={untold} now={now} onAgain={readAllNow} onTask={({ issue }) => openTask(issue)} />;
    if (view.name === "reports") return <Reports land={here.land} name={stack[at + 1]?.name === "research" ? stack[at + 1].id as string : null} behind={board?.parts.behind ?? null} now={now} acts={requests} unread={unasked} onAct={act} onTask={openTask} onOpen={(name) => sheets.into({ name: "research", id: name })} />;
    if (view.name === "management") return <Management land={here.land} now={now} onTask={openTask} />;
    if (view.name === "unread") return (
      <Sheet title={unread ?? "Tudo foi lido"} icon={unread ? "alert" : "check"} look={unread ? "text-bad" : undefined} edge={unread ? "border-bad" : undefined}>
        <p className="select-text whitespace-pre-line wrap-anywhere text-soft">{unread ? unreadWhy(here.land, board) || answer?.error || "Não se sabe o motivo" : "A última leitura não teve problema."}</p>
      </Sheet>
    );
    return null; // "research" is drawn by the list it was opened from
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {dev ? <Suspense><DevBar project={here?.land.index ?? 0} replay={replay} onChange={() => { sheets.put(null); readBoard(); }} onLeave={leaveDev} /></Suspense> : null}
      <main ref={page} className="part relative min-h-0 flex-1 overflow-hidden bg-sky">
        <Farm
          scene={scene} places={places} look={look} now={now} inside={here ? inside : null} nest={nest} picked={picked} part={top?.name === "part" ? top.id as string | null : undefined} chamber={chamber} crowd={crowd} lit={touched} margins={margins}
          onNear={onNear} onClose={setClose} onEnter={goIn} onLeave={leave} onPick={(issue) => { if (desk && here?.land.waits.some((wait) => wait.issue === issue)) return toDesk(here.land.index, issue); leaf(issue); if (chamber && issue !== picked) openTask(issue); else show({ name: "task", id: issue }); }}
          onPart={(id) => show({ name: "part", id })}
          onStructure={(id) => openStructure(id)}
          onStar={(id) => { const place = places.find((one) => one.id === id); if (place) star(place); }} onFail={setBroken}
        />

        <header className={`pointer-events-none absolute inset-x-screen top-[14px] z-20 flex items-start gap-[0.6rem] *:pointer-events-auto ${size < 70 * look.letter ? "[&_kbd]:hidden" : ""}`}>
          {here ? <OutlineButton icon="arrow-left" hotkey={layers.length ? undefined : "Esc"} onClick={leave}>Terreno</OutlineButton>
            : places.length ? <h1 className="flex h-control shrink-0 items-center gap-[0.5rem] rounded-control bg-cave px-control-side text-name font-semibold"><Icon name="nest" className="text-soft" />Terreno</h1> : null}
          {here && state ? (
            <div className={`flex h-control min-w-0 items-center gap-[0.5rem] whitespace-nowrap ${chamber ? "rounded-control border border-edge bg-cave px-[0.7rem]" : ""} ${COMES}`}>
              <span className={`grid h-[1.5em] w-[1.5em] place-items-center ${SIGN[state].color}`}><Icon name={SIGN[state].icon} /></span>
              <h1 className="truncate text-[1.32rem] font-semibold" title={here.land.name}>{here.land.name}</h1>
              <button type="button" aria-pressed={here.starred} aria-label="No centro do terreno" title={here.starred ? "Tirar do centro do terreno" : "Pôr no centro do terreno"} onClick={() => star(here)} className={`grid h-[max(24px,2.3rem)] w-[max(24px,2.3rem)] shrink-0 place-items-center rounded-[0.5rem] hover:bg-wash ${here.starred ? "text-line" : "text-line/42"}`}><Icon name="star" /></button>
            </div>
          ) : null}
          <div className={`pointer-events-none! flex flex-1 justify-center ${!said.length ? "min-w-0" : size < 56 * look.letter ? "min-w-[9rem]" : "min-w-[13rem]"} gap-[0.6rem] *:pointer-events-auto`}>
            {said}
          </div>
          {!plans.length ? null : <LimitLines plans={plans} now={now} tight={size < (here ? 92 : said.length ? 78 : 66) * look.letter} open={isOpen(stack, "limit")} onOpen={() => show({ name: "limit" })} />}
          {!places.length ? null : <OutlineButton icon="search" hotkey="/" aria-label="Procurar" title="Procurar" onClick={search} />}
          <OutlineButton icon="list" aria-expanded={stack[0]?.name === "more"} onClick={() => show({ name: "more" })}>Mais</OutlineButton>
          {places.length ? <SmallMap open={map !== null} held={map === "held"} onOpen={(wants) => { if (wants) setUsed(true); setMap(wants ? map ?? "over" : null); }} {...calls}>
            <canvas ref={drawMap} />
          </SmallMap> : null}
        </header>

        {!places.length ? null : (
          <Day
            holder={day} width={dayWide} onUnfold={dayShut ? () => toDay() : null} onClose={dayFolds ? () => setOpen(null) : null}
            lands={projects} inside={here?.land ?? null} now={now} old={failed !== null} most={window.innerHeight < 780 ? [3, 4, 2] : window.innerHeight < 960 ? [4, 5, 3] : [6, 7, 6]} picked={picked ?? wait?.issue ?? null}
            fronts={here && board ? board.fronts : null} unheard={unheard !== null || (answer !== null && !board)} front={front} onFront={(id) => show({ name: "front", id })}
            onTask={enterAt} onQueue={() => show({ name: here ? "queue" : "list" })} onUnread={() => show({ name: "unread" })} onAll={() => show({ name: "tasks" })} onLand={leave}
          />
        )}

        {here || !places.length ? null : (
          <>
            {!legend ? null : (
              <p aria-hidden="true" style={{ left: 18 + dayRoom }} className="pointer-events-none absolute bottom-[12px] z-10 flex h-[max(32px,2.7rem)] items-center gap-[1.3rem] rounded-control bg-cave px-[0.9rem] text-soft *:flex *:items-center *:gap-[0.5rem]">
                {close ? <><span><Icon name="ant" />rodando</span><span><Icon name="leaf" />na fila</span><span><i className="h-[8px] w-[8px] rounded-full bg-soft" />entregas de cada dia</span></>
                  : <><span><i className="h-[6px] w-[7px] rounded-[50%] bg-hot" /><i className="h-[9px] w-[12px] rounded-[50%] bg-hot" /><i className="h-[14px] w-[18px] rounded-[50%] bg-hot" />mais tarefas rodando, maior</span><span><i className="h-[10px] w-[13px] rounded-[50%] bg-need" />espera você</span></>}
              </p>
            )}
            {hint ? <p style={{ left: `calc(50% + ${dayRoom / 2}px)` }} className={`pointer-events-none absolute z-10 flex h-[max(32px,2.7rem)] -translate-x-1/2 items-center rounded-control border border-hot bg-cave px-[1.2rem] whitespace-nowrap ${raised ? "bottom-[calc(24px+2.9rem)]" : "bottom-[12px]"}`}>Roda do mouse aproxima, um clique entra, L abre os projetos, M abre o mapa</p> : null}
            <div className="absolute bottom-[12px] z-10" style={{ right: layers.length ? sheeted + 28 : 18 }}><Bar label="Tamanho do terreno">
              <BarButton icon="minus" aria-label="Afastar" onClick={() => scene.current?.land.zoom(1 / 1.5)} /><BarButton icon="plus" aria-label="Aproximar" onClick={() => scene.current?.land.zoom(1.5)} /><BarButton hotkey="0" onClick={() => scene.current?.land.whole()}>Ver tudo</BarButton>
            </Bar></div>
          </>
        )}

        {lands?.error ? <Middle title="Não consegui ler os seus projetos" raw={lands.error}><p>Corrija o arquivo e abra o app de novo.</p></Middle>
          : !lands && failed ? <Middle title="A leitura falhou" raw={failed}><OutlineButton onClick={again}>Tentar de novo</OutlineButton></Middle>
          : !lands || !chosen ? <Middle title="Formigueiro"><Opening look={look} /><p className="text-soft">Abrindo os seus projetos</p></Middle>
          : !places.length ? <Middle title="Nenhum projeto ainda"><p className="text-soft">Escreva o primeiro no arquivo de configuração e abra o app de novo.</p></Middle> : null}

        {layers.length ? (
          <aside ref={sheet} onFocus={() => setMap(null)} aria-live={sheets.stack ? undefined : "polite"} style={{ width: `${SHEET}rem` }} className={`pointer-events-none absolute bottom-[18px] right-screen top-[calc(22px+var(--spacing-control))] z-10 flex max-w-[calc(100%-36px)] flex-col ${here && !sheets.stack ? COMES : "transition-[opacity,translate] duration-200 starting:translate-x-[22px] starting:opacity-0"}`}>
            {layers.map((view, at) => {
              const key = view === "waits" ? `${here?.id} w` : `${here?.id} ${view.name} ${view.id}`, body = view === "waits" ? waits : bodies(view, at);
              return body && <InSheet.Provider key={key} value={{ on: at === layers.length - 1 || layers[at + 1] === top && top.name === "research", deep: at > 0, takes: sheets.stack !== null, onBack: sheets.back, onClose: sheets.close }}>{body}</InSheet.Provider>;
            })}
          </aside>
        ) : null}
        {open === "waiting" ? <Desk lands={projects} now={now} onClose={() => setOpen(null)} first={first} onPlace={(one) => { const place = one && places.find(({ land }) => land.index === one.land.index); change({ desk: false }); setOpen(null); if (place) enter(place.id, one.wait.issue); }} later={later} onLater={leaveIt} acts={requests} unread={unasked} onAct={actIn} onAway={(project) => { away.current = { project, at: Date.now() }; }} /> : null}
        {open === "structure" && here ? <Structure key={here.id} land={here.land} board={board} initialPart={structurePart} onGoNest={(partId) => { setOpen(null); if (!isOpen(stack, "part", partId)) show({ name: "part", id: partId }); }} onClose={() => setOpen(null)} /> : null}
        {open === "search" ? <Search projects={projects} functions={functions} onProject={enterAt} onTask={(task) => enterAt(task.land.index, task.issue)} onClose={() => setOpen(null)} /> : null}
      </main>
    </div>
  );
}
