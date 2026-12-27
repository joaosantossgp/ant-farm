import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/Button";
import { Choice } from "@/components/Choice";
import { Icon } from "@/components/Icon";
import { IconButton } from "@/components/IconButton";
import { Notices, type NoticeItem } from "@/components/Notices";
import { Select } from "@/components/Select";
import { BESIDE, SidePanel } from "@/components/SidePanel";
import { StateBanner } from "@/components/StateBanner";
import { callBridge, type Board, type NoBoard } from "@/lib/bridge";
import { formatDateTime } from "@/lib/format";
import { usePrototypeVariant } from "@/lib/usePrototypeVariant";

import { Detail, facts, GitHubLink } from "./Detail";
import { prototype } from "./Desk.prototype";
import { DeliveredList, NeedsYou, NextUp, PlanLimit, Progress, RunningNow } from "./sections";

const DevBar = lazy(() => import("@/dev/DevBar")); // fetched when dev mode is entered, never before

const EVERY_MS = 3000;
const REPLAY_EVERY_MS = 1000;

/** The board, read again every few seconds. A failed read keeps the last one. */
function useBoard(project: number, opened: number | null) {
  const [board, setBoard] = useState<Board | NoBoard | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const stamp = useRef<string | null>(null);
  const newest = useRef(0);
  const read = useCallback(async () => {
    const mine = ++newest.current;
    try {
      const found = await callBridge("read", { project, opened, stamp: stamp.current });
      if (mine !== newest.current) return; // another task or project was picked meanwhile
      stamp.current = found.stamp;
      if ("error" in found) setBoard(found);
      setFailed(null);
    } catch (error) {
      if (mine === newest.current) setFailed(error instanceof Error ? error.message : String(error));
    }
    setNow(new Date());
  }, [project, opened]);
  const replaying = Boolean(board && board.error === null && board.replay);
  useEffect(() => {
    stamp.current = null;
    void read();
    const timer = window.setInterval(() => void read(), replaying ? REPLAY_EVERY_MS : EVERY_MS);
    return () => window.clearInterval(timer);
  }, [read, replaying]);
  return { board, failed, now, read };
}

export function Desk() {
  const [project, setProject] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [layout, setLayout] = usePrototypeVariant(prototype);
  const [dev, setDev] = useState(false);
  const first = useRef<Board | null>(null);
  // Layout B always shows one: the picked task, else the one that runs, else the last that ran.
  const [current, setCurrent] = useState<number | null>(null);
  const shown = picked ?? (layout === "B" ? current : null);
  const { board, failed, now, read } = useBoard(project, shown);
  const ready = board?.error === null ? board : null;
  const following = ready ? ready.running?.issue || (ready.replay?.issue ?? ready.last_run?.issue ?? null) : null;
  useEffect(() => setCurrent(following), [following]);

  if (ready && !first.current) {
    first.current = ready;
    if (ready.replay) setDev(true); // started with --replay
  }
  const leaveDev = useCallback(async () => {
    setDev(false);
    await callBridge("replay_stop", {});
    void read();
  }, [read]);
  const closeSplit = useCallback(() => {
    const row = document.querySelector<HTMLElement>('main [aria-pressed="true"]');
    setPicked(null);
    row?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && layout === "B" && picked !== null && !event.defaultPrevented) closeSplit(); // in A the panel does it
      if (!event.ctrlKey || !event.altKey || event.code !== "KeyD") return;
      event.preventDefault();
      if (dev) void leaveDev();
      else setDev(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dev, leaveDev, layout, picked, closeSplit]);

  if (!board) {
    return <main className="p-4"><StateBanner variant={failed ? "error" : "loading"} title={failed ? "The window could not read its data" : "Reading the records…"} details={failed} onRetry={() => void read()} /></main>;
  }
  const close = () => setPicked(null);
  const projects = (
    <Select aria-label="Project" block={false} value={project} onChange={(event) => { close(); setProject(Number(event.target.value)); }}>
      {board.projects.map((name, index) => <option key={index} value={index}>{name}</option>)}
    </Select>
  );
  if (!ready) {
    return <main className="space-y-3 p-4">{board.projects.length > 1 ? projects : null}<StateBanner variant="error" title="There is nothing to show yet" message={board.error} onRetry={() => void read()} /></main>;
  }

  const open = (issue: number) => setPicked((now) => (now === issue ? null : issue));
  const notices: NoticeItem[] = [...ready.notices, ...(failed ? [{ key: "read", variant: "error" as const, title: "The last reading failed", message: "What is on screen is from before.", details: failed }] : [])];
  const props = { board: ready, opened: shown, onOpen: open };
  const github = ready.github;
  const detail = shown !== null ? <Detail board={ready} issue={shown} onRetry={() => void read()} /> : null;
  const title = ready.opened?.issue === shown ? ready.opened?.title : null;
  const about = ready.opened?.issue === shown && ready.opened ? facts(ready.opened, Boolean(ready.replay)) : null;
  const link = shown !== null ? <GitHubLink board={ready} issue={shown} /> : null;
  const progress = layout === "B" && ready.running && ready.running.issue === shown ? <Progress running={ready.running} stages={ready.stages} /> : null;
  const groups = (
    <div className="page-groups">
      <NeedsYou {...props} />
      <RunningNow {...props} aside={layout === "B"} />
      <NextUp {...props} />
      <DeliveredList {...props} />
      <PlanLimit board={ready} now={now} />
    </div>
  );

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {dev ? <Suspense><DevBar project={project} replay={ready.replay} onChange={() => { close(); void read(); }} onLeave={() => void leaveDev()} /></Suspense> : null}
      {ready.replay ? (
        <p role="status" className="shrink-0 bg-[var(--color-state-warn)] px-4 py-1 font-medium text-[var(--color-text-inverse)]">
          ▲ Replay of a past run, not live: #{ready.replay.issue}, {ready.replay.speed} times faster.
        </p>
      ) : null}
      <header className="shrink-0 space-y-1 border-b border-[var(--color-border-default)] px-4 py-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="text-base font-semibold">Ant Farm</h1>
          {projects}
          <div className="flex items-center gap-1">
            <span className="text-xs text-[var(--color-text-tertiary)]">Prototype layout</span>
            <Choice label={prototype.question} value={layout} onChange={setLayout} options={prototype.variants.map((key) => ({ value: key, label: key, title: prototype.notes?.[key] }))} />
          </div>
          <div className="-mr-2 ml-auto flex items-center gap-1">
            <span className={`text-xs ${github.failed ? "text-[var(--color-state-err)]" : "text-[var(--color-text-tertiary)]"}`}>
              {github.reading ? "Reading GitHub…" : github.failed ? `! GitHub failed ${formatDateTime(github.failed)}` : `GitHub read ${formatDateTime(github.at)}`}
            </span>
            <Button variant="ghost" size="xs" icon="refresh" disabled={github.reading} onClick={() => void callBridge("refresh", { project }).then(read)}>Refresh</Button>
            <IconButton aria-label="Dev mode" aria-pressed={dev} title="Dev mode (Ctrl+Alt+D)" onClick={() => (dev ? void leaveDev() : setDev(true))}><Icon name="sliders" /></IconButton>
          </div>
        </div>
        <p className="text-xs text-[var(--color-text-tertiary)]">{layout === prototype.recommended?.variant ? "This is the one I recommend" : `I recommend ${prototype.recommended?.variant}`}: {prototype.recommended?.why}</p>
      </header>
      {notices.length ? <div className="shrink-0 px-4 pt-3"><Notices items={notices} /></div> : null}
      {layout === "A" ? (
        <main className={`${BESIDE} min-h-0 px-4 pt-3`}>
          <div className="min-h-0 min-w-0 flex-1 overflow-auto pb-4 pr-2"><div className="mx-auto max-w-[760px]">{groups}</div></div>
          {shown !== null ? <SidePanel label={`Task ${shown}`} kicker={`#${shown}`} title={title ?? "Title not known"} about={about} actions={link} onClose={close} className="pb-3">{detail}</SidePanel> : null}
        </main>
      ) : (
        <main className="flex min-h-0 flex-1 flex-col md:flex-row">
          <div className="min-h-0 flex-1 overflow-auto px-4 pb-4 pt-3 md:max-w-[400px] md:flex-[0_0_42%]">{groups}</div>
          <section aria-label="Steps of the task" className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 max-md:overflow-auto border-[var(--color-border-default)] px-4 pb-3 pt-3 max-md:border-t md:border-l">
            {shown === null ? <p className="text-[var(--color-text-secondary)]">No run was recorded yet. Pick a task to see what it says.</p> : (
              <>
                <header className="flex shrink-0 items-start gap-3">
                  <div className="min-w-0 flex-1 text-xs text-[var(--color-text-tertiary)]">
                    <p>#{shown} · {picked !== null ? "chosen task" : ready.replay ? "replayed run" : ready.running ? "running now" : "last run"}</p>
                    <h2 className="text-base font-semibold text-[var(--color-text-primary)]">{title ?? "Title not known"}</h2>
                    {progress ? null : about}
                  </div>
                  {link}
                  {picked !== null ? <IconButton aria-label="Close this task" title="Close (Esc)" onClick={closeSplit}><Icon name="close" /></IconButton> : null}
                </header>
                {progress}
                {detail}
              </>
            )}
          </section>
        </main>
      )}
    </div>
  );
}
