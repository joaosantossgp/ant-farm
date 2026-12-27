import { useEffect, useState } from "react";

import { Button } from "@/components/Button";
import { Select } from "@/components/Select";
import { callBridge, type Board } from "@/lib/bridge";

import { Parts } from "./Parts";

const SPEEDS = [5, 20, 60];

type Props = {
  project: number;
  replay: Board["replay"];
  /** A replay began or ended. */
  onChange: () => void;
  onLeave: () => void;
};

/** The mark of dev mode, and its tools. This file is loaded when dev mode is entered. */
export default function DevBar({ project, replay, onChange, onLeave }: Props) {
  const [runs, setRuns] = useState<number[]>([]);
  const [issue, setIssue] = useState(replay?.issue ?? null);
  const [speed, setSpeed] = useState(replay?.speed ?? 20);
  const [failed, setFailed] = useState<string | null>(null);
  const [parts, setParts] = useState(false);
  useEffect(() => {
    callBridge("replay_runs", { project }).then((found) => { setRuns(found); setIssue((picked) => picked ?? found[0] ?? null); }, (error) => setFailed(String(error)));
  }, [project]);
  const act = (work: Promise<unknown>) => work.then(() => { setFailed(null); onChange(); }, (error) => setFailed(String(error)));
  return (
    <div role="region" aria-label="Dev mode" className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-[var(--color-action-primary)] bg-[var(--color-surface-2)] px-4 py-1">
      <span className="font-medium text-[var(--color-action-primary)]">Dev mode</span>
      <span className="text-xs text-[var(--color-text-tertiary)]">Replay a past run</span>
      <Select size="xs" block={false} aria-label="Run to replay" value={issue ?? ""} onChange={(event) => setIssue(Number(event.target.value))}>
        {runs.map((run) => <option key={run} value={run}>#{run}</option>)}
      </Select>
      <Select size="xs" block={false} aria-label="Speed" value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
        {[...new Set([...SPEEDS, speed])].map((times) => <option key={times} value={times}>{times} times faster</option>)}
      </Select>
      <Button size="xs" disabled={issue === null} onClick={() => issue !== null && act(callBridge("replay_start", { project, issue, speed }))}>{replay ? "Restart" : "Start"}</Button>
      {replay ? <Button size="xs" onClick={() => act(callBridge("replay_stop", {}))}>Stop</Button> : null}
      {failed ? <span role="alert" className="text-xs text-[var(--color-state-err)]">! {failed}</span> : null}
      <Button size="xs" onClick={() => setParts(true)}>Parts of the new look</Button>
      {parts ? <Parts onClose={() => setParts(false)} /> : null}
      <Button variant="ghost" size="xs" className="ml-auto" title="Ctrl+Alt+D" onClick={onLeave}>Leave</Button>
    </div>
  );
}
