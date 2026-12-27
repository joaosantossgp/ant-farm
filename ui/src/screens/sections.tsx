import { useState, type ReactNode } from "react";

import { Button } from "@/components/Button";
import { Panel } from "@/components/Panel";
import { TaskRow } from "@/components/TaskRow";
import type { Board, Delivered, Estimate, Next, Reading, Running } from "@/lib/bridge";
import { formatAge, formatDateTime, formatMinutes } from "@/lib/format";

type Props = { board: Board; opened: number | null; onOpen: (issue: number) => void };

/** A line where a list would be. */
const Line = ({ children }: { children: ReactNode }) => <p className="py-1.5 text-[var(--color-text-secondary)]">{children}</p>;

/** What to say in place of a count or a list that depends on GitHub before its first answer. */
const unread = (board: Board) => (board.github.at ? null : board.github.failed ? "GitHub could not be read." : "Reading GitHub…");

const NEED = { green: ["●", "Ready to merge", "--color-state-ok"], stopped: ["▲", "Stopped", "--color-state-warn"], label: ["○", "Labelled for you", "--color-text-secondary"] } as const;

export function NeedsYou({ board, opened, onOpen }: Props) {
  const missing = unread(board);
  return (
    <Panel title={`Needs you${missing ? "" : ` (${board.needs.length})`}`}>
      {board.needs.map((need) => {
        const [sign, word, color] = NEED[need.kind];
        return (
          <TaskRow key={need.issue} issue={need.issue} title={need.title} open={opened === need.issue} onOpen={onOpen}>
            <span className="font-medium" style={{ color: `var(${color})` }}><span aria-hidden="true">{sign} </span>{word}</span>
            {need.why ? <span className="text-[var(--color-text-secondary)]"> · {need.why}</span> : null} · since {formatDateTime(need.since)}
          </TaskRow>
        );
      })}
      {missing ? <Line>{missing} Issues with the label are not listed.</Line> : board.needs.length ? null : <Line>Nothing waits for you.</Line>}
    </Panel>
  );
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** Never one time: a range from the past tasks that took longer than this one so far, and what it is worth. */
function remaining({ tasks, longer, low, high, more_low, more_high }: Estimate): [string, string] {
  if (!tasks) return ["Not known", "There is no past task to compare with."];
  const past = `${tasks === 1 ? "It" : `All ${tasks}`} took ${Math.round(low!)} to ${Math.round(high!)} min, waiting for checks included.`;
  if (!longer) return ["Longer than every past task", past];
  const least = longer === 1 ? 0 : Math.floor(more_low!);
  return [
    `${least ? `${least} to ` : "Up to "}${Math.ceil(more_high!)} min more`,
    `From the ${longer} of ${plural(tasks, "past task")} that took longer than this one so far. ${past}`,
  ];
}

function Fact({ label, children, note }: { label: string; children: ReactNode; note?: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-[var(--color-text-tertiary)]">{label}</dt>
      <dd className="wrap-anywhere">{children}{note ? <span className="block text-xs text-[var(--color-text-tertiary)]">{note}</span> : null}</dd>
    </div>
  );
}

/** Where a run is, how long it has taken and what is left. */
export function Progress({ running, stages }: { running: Running; stages: number }) {
  const { view, estimate } = running;
  if (!view?.stage) return <Line>The log of this run cannot be read yet: its stage is not known.</Line>;
  const at = view.stage.number ?? 0;
  const [range, basis] = estimate ? remaining(estimate) : ["Not known", ""];
  return (
    <div className="shrink-0 space-y-3">
      <div>
        <p><span className="font-medium">Stage {at} of {stages}: {view.stage.name}</span> <span className="text-xs text-[var(--color-text-tertiary)]">since {formatDateTime(view.stage.at)}</span></p>
        <div aria-hidden="true" className="mt-1.5 flex gap-1">
          {Array.from({ length: stages }, (_, index) => (
            <span key={index} className="h-1 flex-1 rounded-sm" style={{ background: `var(${index + 1 < at ? "--color-text-tertiary" : index + 1 === at ? "--color-action-primary" : "--color-surface-4"})` }} />
          ))}
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3">
        <Fact label="Time so far" note={view.starts > 1 ? `${view.starts} starts, the last ${formatDateTime(view.started)}` : `started ${formatDateTime(view.started)}`}>{formatMinutes(view.minutes)}</Fact>
        <Fact label="Until the end, if it goes as before" note={basis}>{range}</Fact>
        <Fact label="Last step" note={view.last ? formatAge(view.last.at, new Date(running.now)) : null}>
          {view.last ? <span className="line-clamp-2">{view.last.tool ? <span className="font-medium">{view.last.tool} </span> : null}{view.last.text}</span> : "Nothing logged since this stage began"}
        </Fact>
        <Fact label="Attempts">{plural(view.sessions, "agent session")}, {plural(view.repairs, "repair round")}</Fact>
      </dl>
    </div>
  );
}

/** `aside`: the progress is beside the list, so the row only sums it up. */
function Live({ running, stages, aside, opened, onOpen }: { running: Running; stages: number; aside: boolean; opened: number | null; onOpen: (issue: number) => void }) {
  const { view, estimate } = running;
  if (!running.issue) return <Line>The driver is choosing the next task.</Line>;
  return (
    <>
      <TaskRow issue={running.issue} title={<span className="font-medium">{running.title ?? "Title not read yet"}</span>} open={opened === running.issue} onOpen={onOpen}>
        {!aside ? null : !view?.stage ? "Its stage is not known" : `Stage ${view.stage.number} of ${stages}: ${view.stage.name} · ${formatMinutes(view.minutes)} so far${estimate ? ` · ${remaining(estimate)[0]}` : ""}`}
      </TaskRow>
      {aside ? null : <div className="px-2 pt-3"><Progress running={running} stages={stages} /></div>}
    </>
  );
}

export function RunningNow({ board, opened, onOpen, aside }: Props & { aside: boolean }) {
  const { running, last_run: last, queue_end: queue, replay } = board;
  return (
    <Panel title={replay ? "Replay of a past run, not live" : "Running now"}>
      {running ? <Live running={running} stages={board.stages} aside={aside} opened={opened} onOpen={onOpen} /> : (
        <>
          <Line>{replay ? (replay.done ? "The replay ended." : "Between two starts of the past run.") : board.lock === "unreadable" ? "Not known: the lock of the driver cannot be read." : "Nothing is running."}</Line>
          {replay ? null : (
            <div>
              {last ? (
                <TaskRow issue={last.issue} title={last.title} open={opened === last.issue} onOpen={onOpen}>
                  Last run: {last.result} · ended {formatDateTime(last.ended)} · ran {formatMinutes(last.minutes)}
                </TaskRow>
              ) : <Line>The last run is not known.</Line>}
              {queue ? <p className="px-2 pt-1.5 text-xs text-[var(--color-text-tertiary)]">{formatDateTime(queue.at)}: {queue.why}</p> : null}
            </div>
          )}
        </>
      )}
    </Panel>
  );
}

/** The place of the ones that can start; a sign for the ones that cannot. */
function places(next: Next[]): (string | null)[] {
  let place = 0;
  return next.map(({ why }) => (why ? null : String(++place)));
}

export function NextUp({ board, opened, onOpen }: Props) {
  const missing = unread(board);
  const place = places(board.next);
  return (
    <Panel
      title={`Next${missing ? "" : ` (${plural(place.filter(Boolean).length, "task")} can start)`}`}
      footer="The order is worked out here, by the driver's rule: saved runs first, then priority, then number. It can differ: a queue for one goal skips the other tasks, and the driver looks again when it starts."
    >
      {board.next.map((next, index) => (
        <TaskRow
          key={next.issue}
          issue={next.issue}
          title={next.title}
          open={opened === next.issue}
          onOpen={onOpen}
          lead={<span className="w-3 shrink-0 text-right font-mono" aria-label={place[index] ? `Place ${place[index]}` : "Cannot start"}>{place[index] ?? "–"}</span>}
        >
          {[next.kept ? "Saved run" : null, next.why === "?" ? "Not known whether it can start: GitHub was not read" : next.why ? `Cannot ${next.kept ? "continue" : "start"}: ${next.why}` : next.kept ? "Continues where it stopped" : null].filter(Boolean).join(" · ") || null}
        </TaskRow>
      ))}
      {missing ? <Line>{missing} The ready issues are not listed.</Line> : board.next.length ? null : <Line>Nothing is ready to start.</Line>}
    </Panel>
  );
}

const SHOWN = 5;
const PUBLISHED = { yes: "published", no: "not published yet", unknown: "publication not known" };

const line = (item: Delivered) => [
  formatDateTime(item.at), item.minutes === null ? null : `ran ${formatMinutes(item.minutes)}`, item.pr ? `PR #${item.pr}` : null, PUBLISHED[item.published.state], item.how,
].filter(Boolean).join(" · ");

export function DeliveredList({ board, opened, onOpen }: Props) {
  const [all, setAll] = useState(false);
  const list = board.delivered;
  if (!list) return <Panel title="Delivered"><Line>Not known: the ledger could not be read.</Line></Panel>;
  const version = list.find(({ published }) => published.tag)?.published;
  return (
    <Panel
      title={`Delivered (${list.length})`}
      footer={version ? `Published: the merge is in ${version.tag}${version.pre ? " (pre-release)" : ""}, the newest version on GitHub, or in one before it.` : "Whether these reached a version is not known: it comes from GitHub."}
    >
      {(all ? list : list.slice(0, SHOWN)).map((item) => (
        <TaskRow key={item.issue} issue={item.issue} title={item.title} open={opened === item.issue} onOpen={onOpen}>{line(item)}</TaskRow>
      ))}
      {list.length ? null : <Line>Nothing was delivered yet.</Line>}
      {list.length > SHOWN ? <Button variant="ghost" size="xs" className="mt-2" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${list.length}`}</Button> : null}
    </Panel>
  );
}

function Window({ name, reading, now }: { name: string; reading: Reading; now: Date }) {
  const share = reading && Math.round(reading.share * 100);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span>{name}</span>
        <span className={reading?.over ? "text-[var(--color-text-tertiary)]" : "font-medium"}>{share === null ? "—" : <><span className="font-mono">{share}%</span> used{reading?.over ? " then" : ""}</>}</span>
      </div>
      <div aria-hidden="true" className="my-1 h-1 overflow-hidden rounded-sm bg-[var(--color-surface-4)]">
        <div className="h-full" style={{ width: `${Math.min(100, share ?? 0)}%`, background: `var(${reading?.over ? "--color-border-strong" : (share ?? 0) >= 80 ? "--color-state-warn" : "--color-text-secondary"})` }} />
      </div>
      <p className="text-xs text-[var(--color-text-tertiary)]">
        {reading ? <>Read {formatDateTime(reading.at)}, {formatAge(reading.at, now)}. {reading.over ? <span className="text-[var(--color-state-warn)]">▲ That window has reset since: the share now is not known.</span> : "It may have changed since."}</> : "No reading was recorded."}
      </p>
    </div>
  );
}

export function PlanLimit({ board, now }: { board: Board; now: Date }) {
  return (
    <Panel title="Plan limit" subtitle="Claude only, as the driver last read it">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-x-6 gap-y-3">
        <Window name="5-hour window" reading={board.quota.five_hour} now={now} />
        <Window name="7-day window" reading={board.quota.seven_day} now={now} />
      </div>
    </Panel>
  );
}
