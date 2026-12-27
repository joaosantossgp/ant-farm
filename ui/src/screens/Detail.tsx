import { lazy, Suspense } from "react";

import { Button } from "@/components/Button";
import { Failure } from "@/components/Failure";
import { StateBanner } from "@/components/StateBanner";
import { callBridge, type Board, type Opened } from "@/lib/bridge";
import { formatDateTime, formatMinutes } from "@/lib/format";

const Steps = lazy(() => import("./Steps"));

/** What waits for an answer, in the words of the issue. */
function Why({ board, issue }: { board: Board; issue: number }) {
  const need = board.needs.find((found) => found.issue === issue);
  if (!need) return null;
  if (need.why) return <p className="shrink-0 wrap-anywhere text-[var(--color-text-secondary)]">{need.kind === "green" ? "The pull request is ready and waits for you to merge it:" : "Stopped"} {need.why}</p>;
  return (
    <div className="min-h-0 shrink space-y-3 overflow-auto text-[var(--color-text-secondary)]">
      <p>It has the label since {formatDateTime(need.since)}. The label carries no reason: this is what the issue says.</p>
      {need.body ? <p className="whitespace-pre-line wrap-anywhere">{need.body}…</p> : <p>The issue has no text.</p>}
      {need.comment ? (
        <div>
          <p className="text-xs text-[var(--color-text-tertiary)]">Newest comment, {formatDateTime(need.comment.at)}</p>
          <p className="whitespace-pre-line wrap-anywhere">{need.comment.text}…</p>
        </div>
      ) : null}
    </div>
  );
}

export const facts = ({ view, live }: Opened, replay: boolean) => view && [
  `${live ? (replay ? "Replayed" : "Running") : "Ran"} ${formatMinutes(view.minutes)}${view.starts > 1 ? ` over ${view.starts} starts` : ""}`, `${view.sessions} ${view.sessions === 1 ? "session" : "sessions"}`, `${view.repairs} ${view.repairs === 1 ? "repair" : "repairs"}`,
].filter(Boolean).join(" · ");

/** Opens the issue in the person's browser, by Python: the window never leaves its own page. */
export function GitHubLink({ board, issue }: { board: Board; issue: number }) {
  return (
    <Button variant="ghost" size="xs" icon="open" title="Open the issue in the browser" onClick={() => void callBridge("open_link", { url: `https://github.com/${board.repo}/issues/${issue}` })}>GitHub</Button>
  );
}

/** The body of the detail of a task, in the panel of one layout or the right side of the other. */
export function Detail({ board, issue, onRetry }: { board: Board; issue: number; onRetry: () => void }) {
  const opened = board.opened?.issue === issue ? board.opened : null;
  if (!opened) return <p role="status" className="text-xs text-[var(--color-text-tertiary)]">Loading steps…</p>;
  return (
    <>
      <Why board={board} issue={issue} />
      {opened.problem ? <StateBanner size="dense" variant="error" title="The log of this run could not be read" details={opened.problem} action={<Button size="xs" onClick={onRetry}>Retry</Button>} />
        : opened.view?.stages.length ? <Failure key={issue}><Suspense fallback={<p role="status" className="text-xs text-[var(--color-text-tertiary)]">Loading steps…</p>}><Steps stages={opened.view.stages} /></Suspense></Failure>
        : <p className="shrink-0 text-[var(--color-text-tertiary)]">The driver has no log for this task: it never started it.</p>}
    </>
  );
}
