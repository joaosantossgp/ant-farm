import { useCallback, useEffect, useRef, useState } from "react";

import { callBridge, type AllTasks, type Board, type Lands, type NoBoard } from "./bridge";
import { keep, poll, type Heard, type Known } from "./poll";

const EVERY_MS = 3000;
const REPLAY_EVERY_MS = 1000; // and a list that the person waits for
const NOTHING = { answer: null, at: null, failed: null };

function usePoll<T extends { stamp: string }>(ask: ((stamp: string | null) => Promise<T | { stamp: string }>) | null, every: number): [Heard<T>, () => void] {
  const [heard, setHeard] = useState<{ ask: unknown; said: Heard<T> }>({ ask, said: NOTHING });
  const running = useRef<ReturnType<typeof poll> | null>(null);
  useEffect(() => {
    if (!ask) return;
    const one = poll<T>(ask, (said) => setHeard({ ask, said }), every, () => document.hidden);
    running.current = one;
    document.addEventListener("visibilitychange", one.tick);
    return () => { one.stop(); document.removeEventListener("visibilitychange", one.tick); };
  }, [ask, every]);
  return [heard.ask === ask ? heard.said : NOTHING, useCallback(() => void running.current?.again(), [])];
}

/** Every project in short, asked again and again. */
export const useLand = () => usePoll<Lands>(askLand, EVERY_MS);
const askLand = (stamp: string | null) => callBridge("land", { stamp });

/** Every task of one project, asked only while the list is `open`, or a task `beside` it once it was read: asking is what reads GitHub. The
 * last one stays when both close, and goes when it is another project. */
export function useTasks(project: number | null, open: boolean, beside: boolean): [Heard<AllTasks>, () => void] {
  const last = useRef<Known<AllTasks> | null>(null);
  const ask = useCallback((stamp: string | null) => callBridge("tasks", { project: project!, stamp }), [project]);
  const known = last.current?.project === project ? last.current.heard.answer : null, wanted = open || (beside && known !== null);
  const [heard, again] = usePoll<AllTasks>(project === null || !wanted ? null : ask, known?.done && !known.reading ? EVERY_MS : REPLAY_EVERY_MS);
  const said = keep(last.current, project, heard);
  if (said.answer) last.current = { project, heard: said };
  return [said, again];
}

/** The board of one project, while the person is in its nest (null: in none), with the steps of the task `opened`. The
 * one before stays while another task is asked for, and goes when it is another project. */
export function useBoard(project: number | null, opened: number | null): [Heard<Board | NoBoard>, () => void] {
  const last = useRef<Known<Board | NoBoard> | null>(null);
  const ask = useCallback((stamp: string | null) => callBridge("read", { project: project!, opened, stamp }), [project, opened]);
  const [replays, setReplays] = useState(false);
  const [heard, again] = usePoll<Board | NoBoard>(project === null ? null : ask, replays ? REPLAY_EVERY_MS : EVERY_MS);
  const said = keep(last.current, project, heard), { answer } = said;
  if (answer) last.current = { project, heard: said };
  const now = Boolean(answer && answer.error === null && answer.replay);
  useEffect(() => setReplays(now), [now]);
  return [said, again];
}
