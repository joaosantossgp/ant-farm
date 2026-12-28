import { useEffect, useState } from "react";

import { OutlineButton } from "@/components/OutlineButton";
import { callBridge, type Board } from "@/lib/bridge";

const SPEEDS = [5, 20, 60];
const FIELD = "h-control rounded-control border border-edge bg-cave px-[0.6rem]";

type Props = {
  /** The project whose runs can be replayed: the one the person is in. */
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
  useEffect(() => {
    callBridge("replay_runs", { project }).then((found) => { setRuns(found); setIssue((picked) => (picked !== null && found.includes(picked) ? picked : found[0] ?? null)); }, (error) => setFailed(String(error)));
  }, [project]);
  const act = (work: Promise<unknown>) => void work.then(() => { setFailed(null); onChange(); }, (error) => setFailed(String(error)));
  return (
    <div role="region" aria-label="Dev mode" className="part flex shrink-0 flex-wrap items-center gap-[0.6rem] border-b border-hot bg-cave px-screen py-[0.3rem]">
      <b className="font-semibold text-hot">Dev mode</b>
      <select aria-label="Run to replay" className={FIELD} value={issue ?? ""} onChange={(event) => setIssue(Number(event.target.value))}>
        {runs.length ? runs.map((run) => <option key={run} value={run}>#{run}</option>) : <option value="">No run to replay here</option>}
      </select>
      <select aria-label="Speed" className={FIELD} value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
        {[...new Set([...SPEEDS, speed])].map((times) => <option key={times} value={times}>{times} times faster</option>)}
      </select>
      <OutlineButton disabled={issue === null} onClick={() => issue !== null && act(callBridge("replay_start", { project, issue, speed }))}>{replay ? "Restart" : "Replay"}</OutlineButton>
      {replay ? <OutlineButton onClick={() => act(callBridge("replay_stop", {}))}>Stop</OutlineButton> : null}
      {failed ? <span role="alert" className="text-bad">{failed}</span> : null}
      <OutlineButton className="ml-auto" title="Ctrl+Alt+D" onClick={onLeave}>Leave</OutlineButton>
    </div>
  );
}
