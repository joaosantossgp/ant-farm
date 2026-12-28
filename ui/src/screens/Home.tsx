import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { Icon, type IconName } from "@/components/Icon";
import { Bar, BarButton, OutlineButton } from "@/components/OutlineButton";
import { ProjectList } from "@/components/ProjectList";
import { Search, type PageFunction } from "@/components/Search";
import { Segments } from "@/components/Segments";
import { Setting, Settings } from "@/components/Settings";
import { SmallMap } from "@/components/SmallMap";
import { useFocusKept } from "@/components/useFocusBack";
import { WhoIsWho } from "@/components/WhoIsWho";
import { actOf, askedOf, oneClick, unsaidOf, type Asked } from "@/lib/acts";
import { callBridge, type Act, type Deed, type Land } from "@/lib/bridge";
import { callsOf } from "@/lib/day";
import { calledOf, nestOf, partOf, placesOf, type Click, type Place } from "@/lib/farm";
import { useSettings } from "@/lib/look";
import { keyOf, type Waiting } from "@/lib/waiting";
import { agoOf, sentBack, shareWords, silentOf, staleOf, stateOf, titleOf, underOf, unreadOf, unreadWhy } from "@/lib/projects";
import { useActs, useBoard, useLand, useTasks } from "@/lib/usePoll";
import type { Scene } from "@/scene/scene";
import { SOILS } from "@/scene/soils";
import { drawFigure } from "@/scene/whoIsWho";

import { AllTasks } from "./AllTasks";
import { Day } from "./Day";
import { Ended } from "./Deeds";
import { Desk, Where } from "./Desk";
import { Farm } from "./Farm";
import { KeptFailures } from "./KeptFailures";
import { LimitLines, LimitPanel, plansOf } from "./Limits";
import { Management } from "./Management";
import { NestBar, type PanelName } from "./NestBar";
import { Opening } from "./Opening";
import { Reports } from "./Reports";
import { Task } from "./Task";

const DevBar = lazy(() => import("@/dev/DevBar")); // asked for when dev mode is entered, never before

const NONE: Land[] = [], NO_ACTS: Act[] = [];
/** A nest waits this long for the parts of its project; then it opens with what the land knows, and is dug again when they come. */
const PATIENCE_MS = 1500;

const SIGN: Record<string, { icon: IconName; color: string }> = {
  waits: { icon: "bell", color: "text-need" }, failed: { icon: "alert", color: "text-bad" }, runs: { icon: "ant", color: "text-hot" }, quiet: { icon: "nest", color: "text-soft" },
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
  const [picked, setPicked] = useState<number | null>(null);
  const [chose, setAsked] = useState<Asked | null>(null); // the task that waits and shows, null for the first
  const [open, setOpen] = useState<"list" | "settings" | "search" | "plans" | "day" | "waiting" | "reports" | "management" | PanelName | null>(null);
  const [later, setLater] = useState<ReadonlySet<string>>(new Set()); // shortcut: until the window closes. To keep it is for when somebody misses it
  const [first, setFirst] = useState<{ project: number; issue: number } | null>(null); // what the "Mesa" opens on. null: the first of its list
  const [report, setReport] = useState<string | null>(null); // the research that is open, with `open` at "reports". null: the list of them
  const [part, setPart] = useState<string | null>(null); // whose panel is open, with `open` at "part"
  const [last, setLast] = useState<Click | null>(null);
  const [map, setMap] = useState<"over" | "held" | null>(null);
  const [who, setWho] = useState(false);
  const [close, setClose] = useState(false);
  const [used, setUsed] = useState(false); // the hint is for who has not done anything yet
  const [broken, setBroken] = useState<string | null>(null);
  const [dev, setDev] = useState(false);
  const scene = useRef<Scene | null>(null), page = useRef<HTMLElement>(null), aside = useRef<HTMLElement>(null), day = useRef<HTMLElement>(null), waiting = useRef(0);
  const now = new Date();
  useFocusKept(aside);

  const projects = lands?.projects ?? NONE;
  const places = useMemo(() => (chosen ? placesOf(projects, chosen) : []), [projects, chosen]);
  const here = places.find(({ id }) => id === inside) ?? null, ahead = here ?? places.find(({ id }) => id === near) ?? null;
  const [{ answer, at: readAt, failed: unheard }, readBoard] = useBoard(ahead?.land.index ?? null, here ? picked : null);
  const board = answer?.error === null ? answer : null, replay = board?.replay ?? null;
  const [{ answer: tasks, failed: untold }, readTasks] = useTasks(here?.land.index ?? null, open === "tasks", picked !== null);
  const [late, setLate] = useState<string | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => setLate(ahead?.id ?? null), PATIENCE_MS);
    return () => window.clearTimeout(timer);
  }, [ahead?.id]);
  const [{ answer: told, failed: unasked }, readActs] = useActs(), requests = told?.acts ?? NO_ACTS;
  const known = Boolean(answer && (answer.error !== null || !answer.parts.reading)) || late === ahead?.id;
  const nest = useMemo(() => (ahead && known ? { place: ahead, inside: nestOf(ahead.land, answer, calledOf(requests, ahead.land.index, last)) } : null), [ahead, known, answer, requests, last]);
  useEffect(() => { if (last?.act && requests.some(({ id }) => id === last.act!.id)) setLast(null); }, [last, requests]); // from here on the list tells it

  const [unsorted, setUnsorted] = useState<string | null>(null); // why the last task was not put first
  const enter = useCallback((id: string, task: number | null = null) => { setUsed(true); setOpen(null); setMap(null); setInside(id); setPicked(task); setAsked(null); setUnsorted(null); }, []);
  const desk = chosen?.desk === true, waitsIn = (land: Land) => land.waits.filter((wait) => !later.has(keyOf({ land, wait }))).sort((a, b) => Number(sentBack(a)) - Number(sentBack(b))); // what went back to its agent needs nothing: last
  const toDesk = (project: number, issue: number) => { setFirst({ project, issue }); setMap(null); setOpen("waiting"); };
  /** Into a nest. With the "Mesa" chosen, what waits there opens on it, over the nest. */
  const goIn = (id: string, task: number | null = null) => {
    const land = places.find((place) => place.id === id)?.land, wait = desk && land && (task === null ? waitsIn(land).find((one) => !sentBack(one)) : land.waits.find(({ issue }) => issue === task));
    enter(id, wait ? null : task);
    if (wait) toDesk(land.index, wait.issue);
  };
  const enterAt = (index: number, task: number | null = null) => { const place = places.find(({ land }) => land.index === index); if (place) goIn(place.id, task); };
  const leave = useCallback(() => { setOpen(null); setMap(null); setPicked(null); setInside(null); setUnsorted(null); }, []);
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
  const toggle = (name: NonNullable<typeof open>) => { setUsed(true); setMap(null); setOpen(open === name ? null : name); };
  const leaveDev = () => { setDev(false); void callBridge("replay_stop", {}).then(readBoard); };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.altKey && event.code === "KeyD") { event.preventDefault(); return dev ? leaveDev() : setDev(true); }
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || (event.target instanceof HTMLElement && event.target.matches("input, select, textarea"))) return;
      const act = {
        l: () => toggle("list"), d: () => toDay(), m: () => { setUsed(true); setOpen(null); setMap(map ? null : "held"); }, "/": () => toggle("search"), "0": () => { if (!here) scene.current?.land.whole(); },
        Escape: () => (open === "reports" && report !== null ? setReport(null) : open ? setOpen(null) : map ? setMap(null) : picked !== null ? setPicked(null) : leave()),
      }[event.key.toLowerCase() === "escape" ? "Escape" : event.key.toLowerCase()];
      if (!act) return;
      event.preventDefault(); // or the letter is typed in the field that opens
      act();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const went = useRef(`${inside} ${picked}`);
  useEffect(() => { // the keys go on from the way in or out, when what had them went away
    if (went.current !== `${inside} ${picked}` && document.activeElement === document.body) page.current?.querySelector<HTMLElement>("header button")?.focus({ preventScroll: true });
    went.current = `${inside} ${picked}`;
  }, [inside, picked]);
  useEffect(() => {
    const onWheel = () => setUsed(true);
    window.addEventListener("wheel", onWheel, { once: true, passive: true });
    return () => window.removeEventListener("wheel", onWheel);
  }, []);

  // What the bars, the list and the card cover. The card only gets wider while the person is inside, or the chambers would jump.
  const leaveIt = (one: Pick<Waiting, "land" | "wait">) => { setLater(new Set(later).add(keyOf(one))); setAsked(null); setPicked(null); };
  const seeOnDesk = (issue: number) => { change({ desk: true }); setPicked(null); toDesk(here!.land.index, issue); };
  const waitsHere = here && !desk ? waitsIn(here.land) : [], pickedWait = here?.land.waits.find(({ issue }) => issue === picked);
  const { asked, wait } = here && !desk ? askedOf(chose, here.id, waitsHere) : { asked: null, wait: null };
  useEffect(() => { if (picked === null && asked && (asked.land !== chose?.land || asked.issue !== chose.issue || asked.title !== chose.title)) setAsked(asked); });
  // A start refused in the line is said until its card shows, which tells it too. Of several, one at a time.
  const refused = here && !replay ? unsaidOf(requests, here.land, board) : [], shows = picked ?? wait?.issue, saw = refused.find(({ issue }) => issue === shows)?.id, [untoldStart, ...others] = refused.filter(({ issue }) => issue !== shows);
  useEffect(() => { if (saw) void callBridge("saw_act", { id: saw }).then(readActs, () => {}); }, [saw, readActs]); // not kept: it is said again
  const unread = here ? unreadOf(here.land) : null;
  const beside = here && (pickedWait ?? wait ? 29 : picked !== null ? 32 : asked || unread || here.land.driver === "none" ? 27 : 0), widest = useRef({ id: "", rem: 0 });
  if (here) widest.current = { id: here.id, rem: Math.max(beside ?? 0, widest.current.id === here.id ? widest.current.rem : 0) };
  const air = { tight: 0.76, normal: 1, wide: 1.3 }[look.spacing], [size, setSize] = useState(window.innerWidth);
  useEffect(() => { const onSize = () => setSize(window.innerWidth); window.addEventListener("resize", onSize); return () => window.removeEventListener("resize", onSize); }, []);
  const listed = size <= 1250 ? size - 36 : Math.max(Math.min(66 * look.letter, size - 36), Math.min(74 * look.letter, size - 420)); // as ProjectList places itself
  // The list of the day is narrow, and at a width that no card changes, or the chambers would jump. Where a nest and its card would have no room beside it, only its counts show.
  const dayWide = Math.round(Math.min(22 * look.letter, 0.26 * size)), dayRoom = dayWide + 14, dayFolds = here !== null && size - dayRoom - 36 - 32 * look.letter < Math.max(28 * look.letter, 440), dayShut = dayFolds && open !== "day";
  /** The keys go to the first line of the list of the day, or to its field, when what is open went away. With no line, to the list itself. */
  const toDay = (to = "[data-lines] button") => { setUsed(true); setMap(null); setOpen(dayFolds ? "day" : null); window.setTimeout(() => (day.current?.querySelector<HTMLElement>(to) ?? day.current)?.focus()); };
  const past = dayFolds || size - 48 - 32 * look.letter - dayRoom < 34 * look.letter ? 0 : dayRoom; // over it where there is no room beside it
  const apart = size - 48 - 32 * look.letter - past, both = apart >= 34 * look.letter; // the tasks and one of them fit beside each other
  const wide = Math.min(both ? apart : size - 36, 56 * look.letter), beyond = { left: 18 + past, width: wide }; // of the tasks, of the researches and of "Gestão"
  const hint = !used && !open && !here, tight = hint && size - dayRoom < 98 * look.letter, raised = hint && size - dayRoom < 67 * look.letter; // no room beside the legend, nor beside the buttons
  const margins = {
    land: { left: open === "list" && !here ? Math.min(listed + 32, size - 218) : 18 + dayRoom + 3 * look.letter, top: 64, right: 18, bottom: raised ? Math.round(24 + 5.6 * look.letter) : 50 },
    nest: { left: dayFolds ? 0 : 18 + dayRoom, top: 64, right: here && widest.current.rem ? Math.min(widest.current.rem * look.letter + 18, size - 340) : 0, bottom: Math.round(look.letter * (3.3 + 0.7 * air)) },
  };

  const plans = lands && places.length ? plansOf(lands) : [];
  const functions: PageFunction[] = [
    { name: "O que espera você", icon: "bell", words: "perguntas decidir responder esperam", run: () => { if (!desk) return toDay(); setFirst(null); setOpen("waiting"); } },
    { name: "Guardar uma ideia", icon: "thought", words: "ideias nova", run: () => toDay("textarea") },
    ...(here ? [
      { name: "Tarefas", icon: "rows" as const, words: "todas lista issues prontas entregas feitas sem plano", run: () => setOpen("tasks") }, { name: "Fila", icon: "leaf" as const, words: "próximas tarefas", run: () => setOpen("queue") },
      { name: "Pesquisas", icon: "search" as const, words: "estudos perguntas responder", run: () => { setReport(null); setOpen("reports"); } },
      ...(here.land.driver === "none" ? [] : [{ name: "Gestão", icon: "history" as const, words: "tempo custo medidas", run: () => setOpen("management") }]),
      { name: "Voltar ao terreno", icon: "arrow-left" as const, run: leave },
    ] : []),
    ...(plans.length ? [{ name: "Limite", icon: "coins" as const, words: "uso semana quanto cabe renova", run: () => setOpen("plans") }] : []),
    { name: "Lista de projetos", icon: "list", run: () => setOpen("list") },
    { name: "Mapa", icon: "nest", run: () => setMap("held") },
    { name: "Do seu jeito", icon: "gear", words: "ajustes cores letra modo claro escuro espaço terra estrela", run: () => setOpen("settings") },
    { name: "Quem é quem", icon: "users", words: "formigas saúvas formigueiro", run: () => setWho(true) },
    { name: "Ler o GitHub de novo", icon: "history", words: "atualizar agora", run: () => refresh(projects.map(({ index }) => index)) },
  ];
  const calls = callsOf(projects), silent = offline(projects, now), state = here && stateOf(here.land), stale = here && staleOf(here.land, now);
  const onAway = () => { if (here) away.current = { project: here.land.index, at: Date.now() }; };
  const facts = here ? [dayShut && here.land.queued ? `${here.land.queued} na fila` : "", here.land.spent.week_share ? shareWords(here.land) : ""].filter(Boolean) : [];
  const deaf = failed && lands ? { why: failed, at } : here && unheard ? { why: unheard, at: readAt ?? at } : null;
  const said = [
    replay ? <Said key="replay" icon="history" bad>{`Repetição de uma tarefa passada, não é agora: ${replay.speed} vezes mais rápido`}</Said> : null,
    deaf ? <Said key="deaf" bad raw={deaf.why}>{`A última leitura falhou, a tela é de ${agoOf(deaf.at!.toISOString(), now).replace("agora", "há menos de 1 min")}`}</Said> : null,
    broken ? <Said key="broken" bad raw={broken}>Uma parte do desenho falhou</Said> : null,
    problem ? <Said key="problem" bad raw={problem}>Suas escolhas não estão sendo guardadas</Said> : null,
    untoldStart ? <Said key="refused" bad={untoldStart.tone === "bad"} raw={others.map(({ text }) => text).join("\n")} onOpen={() => { setOpen(null); setPicked(untoldStart.issue); }}>{`${others.length ? `1 de ${others.length + 1}. ` : ""}${untoldStart.text}`}</Said> : null,
    here && board?.parts.why ? <Said key="parts" bad raw={board.parts.why}>{!board.parts.list ? "As partes não foram lidas" : board.parts.lost ? "As partes são de antes, a última leitura falhou" : "As entregas de cada parte não foram lidas"}</Said> : null,
    unsorted ? <Said key="unsorted" bad raw={unsorted}>A ordem não mudou</Said> : null,
    reading ? <Said key="reading" icon="history">Lendo o GitHub</Said>
      : here ? (stale ? <Said key="stale" icon="history" raw={here.land.github.why}>{stale}</Said> : null)
      : silent ? <Said key="silent" icon="history" raw={projects.find(({ github }) => github.why)?.github.why}>{silent}</Said> : null,
  ].filter(Boolean);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {dev ? <Suspense><DevBar project={here?.land.index ?? 0} replay={replay} onChange={() => { setPicked(null); readBoard(); }} onLeave={leaveDev} /></Suspense> : null}
      <main ref={page} className="part relative min-h-0 flex-1 overflow-hidden bg-sky">
        <Farm
          scene={scene} places={places} look={look} now={now} inside={here ? inside : null} nest={nest} picked={picked} part={open === "part" ? part : undefined} margins={margins}
          onNear={onNear} onClose={setClose} onEnter={goIn} onLeave={leave} onPick={(issue) => { if (desk && here?.land.waits.some((wait) => wait.issue === issue)) return toDesk(here.land.index, issue); leaf(issue); setPicked(issue === picked ? null : issue); }}
          onPart={(id) => { setPart(id); setMap(null); setOpen(open === "part" && part === id ? null : "part"); }}
          onStar={(id) => { const place = places.find((one) => one.id === id); if (place) star(place); }} onFail={setBroken}
        />

        <header className={`pointer-events-none absolute inset-x-screen top-[14px] z-20 flex items-start gap-[0.6rem] *:pointer-events-auto ${size < 70 * look.letter ? "[&_kbd]:hidden" : ""}`}>
          {here ? <OutlineButton icon="arrow-left" hotkey="Esc" onClick={leave}>Terreno</OutlineButton> : null}
          {places.length ? <OutlineButton icon="list" hotkey="L" aria-expanded={open === "list"} onClick={() => toggle("list")}>Projetos</OutlineButton> : null}
          {here && state ? (
            <div className={`flex h-control min-w-0 items-center gap-[0.5rem] whitespace-nowrap ${COMES}`}>
              <span className={`grid h-[1.5em] w-[1.5em] place-items-center ${SIGN[state].color}`}><Icon name={SIGN[state].icon} /></span>
              <h1 className="truncate text-[1.32rem] font-semibold" title={here.land.name}>{here.land.name}</h1>
              <button type="button" aria-pressed={here.starred} aria-label="No centro do terreno" title={here.starred ? "Tirar do centro do terreno" : "Pôr no centro do terreno"} onClick={() => star(here)} className={`grid h-[max(24px,2.3rem)] w-[max(24px,2.3rem)] shrink-0 place-items-center rounded-[0.5rem] hover:bg-wash ${here.starred ? "text-line" : "text-line/42"}`}><Icon name="star" /></button>
              <p className={said.length ? "hidden" : "flex text-soft max-[1100px]:hidden"}>{facts.map((fact) => <span key={fact} className="not-first:ml-[0.8rem] not-first:border-l not-first:border-rule not-first:pl-[0.8rem]">{fact}</span>)}</p>
            </div>
          ) : null}
          <div className={`pointer-events-none! flex flex-1 justify-center ${!said.length ? "min-w-0" : size < 56 * look.letter ? "min-w-[9rem]" : "min-w-[13rem]"} gap-[0.6rem] *:pointer-events-auto`}>
            {said}
          </div>
          {!plans.length ? null : <LimitLines plans={plans} now={now} tight={size < (here ? 92 : said.length ? 78 : 66) * look.letter} open={open === "plans"} onOpen={() => toggle("plans")} />}
          {here || !places.length ? null : <OutlineButton icon="search" hotkey="/" aria-label="Procurar" onClick={() => toggle("search")} />}
          <OutlineButton icon="users" aria-label="Quem é quem" title="Quem é quem" onClick={() => setWho(true)} />
          <OutlineButton icon="gear" aria-label="Do seu jeito" title="Do seu jeito" aria-expanded={open === "settings"} onClick={() => toggle("settings")} />
          {places.length ? <SmallMap open={map !== null} held={map === "held"} onOpen={(wants) => { if (wants) setUsed(true); setMap(wants ? map ?? "over" : null); }} {...calls}>
            <canvas ref={drawMap} />
          </SmallMap> : null}
        </header>

        {!places.length || (open === "list" && !here) || (!past && (open === "tasks" || open === "reports" || open === "management")) ? null : (
          <Day
            holder={day} width={dayWide} onUnfold={dayShut ? () => toDay() : null} onClose={dayFolds ? () => setOpen(null) : null}
            lands={projects} inside={here?.land ?? null} now={now} old={failed !== null} most={window.innerHeight < 780 ? [3, 4, 2] : window.innerHeight < 960 ? [4, 5, 3] : [6, 7, 6]} picked={picked ?? wait?.issue ?? null}
            onTask={enterAt} onQueue={() => setOpen(here ? "queue" : "list")} onAll={() => setOpen("tasks")} onLand={leave}
          />
        )}

        {here ? (
          <>
            {picked !== null || asked || unread || here.land.driver === "none" ? (
              <aside ref={aside} tabIndex={-1} aria-live="polite" className={`pointer-events-none outline-none! absolute bottom-[calc(8px+max(34px,2.9rem)+12px)] right-screen ${pickedWait ?? wait ? "top-[calc(26px+var(--spacing-control))]" : "top-[calc(14px+var(--spacing-control)+clamp(12px,100%-36rem,4.5rem))]"} z-10 flex max-w-[calc(100%-36px)] flex-col gap-[0.7rem] *:pointer-events-auto ${COMES}`} style={{ width: `${pickedWait ?? wait ? 29 : picked !== null ? 32 : 27}rem` }}>
                {picked !== null ? <Task key={`${here.id} ${picked}`} onAway={onAway} onAct={act} acts={requests} unread={unasked} lands={projects} land={here.land} board={board} issue={picked} listed={tasks?.tasks.find(({ issue }) => issue === picked)} listedAt={tasks?.at ?? null} now={now} onClose={() => setPicked(null)} onLater={pickedWait && (() => leaveIt({ land: here.land, wait: pickedWait }))} onDesk={pickedWait && (() => seeOnDesk(pickedWait.issue))} />
                  : wait ? (
                    <Task key={`${here.id} w${wait.issue}`} onAway={onAway} onAct={act} acts={requests} unread={unasked} lands={projects} land={here.land} board={board} issue={wait.issue} now={now} others={waitsHere.length - 1} onLater={() => leaveIt({ land: here.land, wait })} onDesk={() => seeOnDesk(wait.issue)} />
                  ) : asked ? (
                    <section className="part flex flex-col gap-[calc(0.5rem+0.3rem*var(--air))] rounded-panel border border-frame bg-cave p-panel shadow-panel">
                      <h2 className="line-clamp-3 font-semibold wrap-anywhere" title={underOf(titleOf(asked), asked.original)}>{titleOf(asked)}</h2>
                      <p className="text-soft">Não espera mais você.</p>
                      <Ended land={here.land} lands={projects} board={board} issue={asked.issue} acts={requests} now={now} />
                      <p className="flex flex-wrap items-center gap-x-[1rem] gap-y-[0.5rem]">
                        <OutlineButton onClick={oneClick(() => setAsked(null))}>{waitsHere.length ? "Ver a próxima que espera" : "Fechar"}</OutlineButton>
                        <button type="button" onClick={oneClick(() => setPicked(asked.issue))} className="min-h-[max(24px,2.4rem)] text-hot underline underline-offset-[3px]">Ver esta tarefa</button>
                      </p>
                    </section>
                  ) : null}
                {picked === null && unread ? (
                  <section className="part rounded-panel border border-bad bg-cave p-panel">
                    <h2 className="flex items-center gap-[0.55rem] font-semibold text-bad"><Icon name="alert" />{unread}</h2>
                    <p className="mt-[0.4rem] select-text whitespace-pre-line wrap-anywhere text-note text-soft empty:hidden">{unreadWhy(here.land, board) || answer?.error}</p>
                  </section>
                ) : null}
                {picked === null && here.land.driver === "none" ? <p className="part flex items-center gap-[0.55rem] rounded-panel border border-frame bg-cave px-panel py-[0.6rem] text-soft"><Icon name="nest" />Ninguém trabalha aqui sozinho ainda</p> : null}
              </aside>
            ) : null}
            {open === "reports" ? <Reports key={here.id} land={here.land} name={report} behind={board?.parts.behind ?? null} now={now} style={beyond} acts={requests} unread={unasked} onAct={act} onTask={(issue) => { setPicked(issue); if (!both) setOpen(null); }} onOpen={setReport} onBack={() => setReport(null)} onClose={() => setOpen(null)} /> : null}
            {open === "management" && here.land.driver !== "none" ? <Management key={here.id} land={here.land} now={now} style={beyond} onClose={() => setOpen(null)} /> : null}
            {open === "tasks" ? <AllTasks key={here.id} land={here.land} answer={tasks} failed={untold} now={now} picked={picked} style={beyond} onAgain={readAllNow} onClose={() => setOpen(null)} onTask={({ issue }) => { setPicked(issue); if (!both) setOpen(null); }} /> : null}
            <NestBar land={here.land} board={board} limit={lands!.limit} now={now} part={nest && open === "part" ? partOf(nest.inside, board, part) : null} left={dayFolds ? 18 + 16 * look.letter : margins.nest.left} right={margins.nest.right} open={open === "tasks" || open === "queue" || open === "limit" || open === "part" ? open : null} onOpen={setOpen} onTask={(issue) => { setOpen(null); setPicked(issue); }} onFirst={board?.replay ? null : putFirst} onSearch={() => toggle("search")} />
          </>
        ) : places.length ? (
          <>
            {open === "list" || tight ? null : (
              <p aria-hidden="true" style={{ left: 18 + dayRoom }} className="pointer-events-none absolute bottom-[12px] z-10 flex h-[max(32px,2.7rem)] items-center gap-[1.3rem] rounded-control bg-cave px-[0.9rem] text-soft *:flex *:items-center *:gap-[0.5rem]">
                {close ? <><span><Icon name="ant" />rodando</span><span><Icon name="leaf" />na fila</span><span><i className="h-[8px] w-[8px] rounded-full bg-soft" />entregas de cada dia</span></>
                  : <><span><i className="h-[6px] w-[7px] rounded-[50%] bg-hot" /><i className="h-[9px] w-[12px] rounded-[50%] bg-hot" /><i className="h-[14px] w-[18px] rounded-[50%] bg-hot" />mais tarefas rodando, maior</span><span><i className="h-[10px] w-[13px] rounded-[50%] bg-need" />espera você</span></>}
              </p>
            )}
            {hint ? <p style={{ left: `calc(50% + ${dayRoom / 2}px)` }} className={`pointer-events-none absolute z-10 flex h-[max(32px,2.7rem)] -translate-x-1/2 items-center rounded-control border border-hot bg-cave px-[1.2rem] whitespace-nowrap ${raised ? "bottom-[calc(24px+2.9rem)]" : "bottom-[12px]"}`}>Roda do mouse aproxima, um clique entra, L abre os projetos, M abre o mapa</p> : null}
            <Bar label="Tamanho do terreno" className="absolute! bottom-[12px] right-screen z-10">
              <BarButton icon="minus" aria-label="Afastar" onClick={() => scene.current?.land.zoom(1 / 1.5)} /><BarButton icon="plus" aria-label="Aproximar" onClick={() => scene.current?.land.zoom(1.5)} /><BarButton hotkey="0" onClick={() => scene.current?.land.whole()}>Ver tudo</BarButton>
            </Bar>
          </>
        ) : null}

        {open === "list" ? <ProjectList projects={projects} now={now} stars={places.filter(({ starred }) => starred).map(({ land }) => land.index)} onStar={(index) => { const place = places.find(({ land }) => land.index === index); if (place) star(place); }} onEnter={enterAt} onNear={(index) => lit(places.find(({ land }) => land.index === index)?.id ?? null)} onClose={() => setOpen(null)} /> : null}
        {open === "plans" && plans.length ? <LimitPanel plans={plans} projects={projects} now={now} onAsk={() => void callBridge("refresh_limit", {}).then(again, () => {})} onClose={() => setOpen(null)} /> : null}
        {open === "waiting" ? <Desk lands={projects} now={now} onClose={() => setOpen(null)} first={first} onPlace={(one) => { const place = one && places.find(({ land }) => land.index === one.land.index); change({ desk: false }); setOpen(null); if (place) enter(place.id, one.wait.issue); }} later={later} onLater={leaveIt} acts={requests} unread={unasked} onAct={actIn} onAway={(project) => { away.current = { project, at: Date.now() }; }} /> : null}
        {open === "settings" ? (
          <Settings look={look} onChange={change} onClose={() => setOpen(null)} problem={problem}>
            <Setting name="Pedidos"><Where desk={desk} onChange={(desk) => change({ desk })} /></Setting>
            {here ? <Setting name={`Terra de ${here.land.name}`}><Segments label={`Terra de ${here.land.name}`} value={here.soil} onChange={(soil) => change({ soils: { [here.id]: soil } })} options={Object.entries(SOILS).map(([value, { name, wet, dry }]) => ({ value, name, label: <i className="h-[1.5rem] w-[1.5rem] rounded-full border border-edge" style={{ background: look.mode === "light" ? dry : wet }} /> }))} /></Setting> : null}
            <KeptFailures keeps={chosen?.failures !== false} onChange={(failures) => change({ failures })} />
          </Settings>
        ) : null}
        {open === "search" ? <Search projects={projects} functions={functions} onProject={enterAt} onTask={(task) => enterAt(task.land.index, task.issue)} onClose={() => setOpen(null)} /> : null}
        {who ? <WhoIsWho draw={drawFigure(look.mode)} still={look.motion === "little"} onClose={() => setWho(false)} /> : null}

        {lands?.error ? <Middle title="Não consegui ler os seus projetos" raw={lands.error}><p>Corrija o arquivo e abra o app de novo.</p></Middle>
          : !lands && failed ? <Middle title="A leitura falhou" raw={failed}><OutlineButton onClick={again}>Tentar de novo</OutlineButton></Middle>
          : !lands || !chosen ? <Middle title="Formigueiro"><Opening look={look} /><p className="text-soft">Abrindo os seus projetos</p></Middle>
          : !places.length ? <Middle title="Nenhum projeto ainda"><p className="text-soft">Escreva o primeiro no arquivo de configuração e abra o app de novo.</p></Middle> : null}
      </main>
    </div>
  );
}
