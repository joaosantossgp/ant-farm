import { useCallback, useEffect, useRef, useState } from "react";

import { callBridge, type AllTasks, type Board, type Lands, type NoBoard } from "./bridge";
import { poll, type Heard } from "./poll";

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

/** Every task of one project, asked only while the list is `open`: asking is what reads GitHub. The last one stays when it
 * closes, and goes when it is another project. */
export function useTasks(project: number | null, open: boolean): [Heard<AllTasks>, () => void] {
  const last = useRef<{ project: number; answer: AllTasks } | null>(null);
  const ask = useCallback((stamp: string | null) => callBridge("tasks", { project: project!, stamp }), [project]);
  const [heard, again] = usePoll<AllTasks>(project === null || !open ? null : ask, REPLAY_EVERY_MS);
  if (heard.answer && project !== null) last.current = { project, answer: heard.answer };
  return [{ ...heard, answer: heard.answer ?? (last.current?.project === project ? last.current.answer : null) }, again];
}

/** The board of one project, while the person is in its nest (null: in none), with the steps of the task `opened`. The
 * one before stays while another task is asked for, and goes when it is another project. */
export function useBoard(project: number | null, opened: number | null): [Heard<Board | NoBoard>, () => void] {
  const last = useRef<{ project: number; answer: Board | NoBoard } | null>(null);
  const ask = useCallback((stamp: string | null) => callBridge("read", { project: project!, opened, stamp }), [project, opened]);
  const [replays, setReplays] = useState(false);
  const [heard, again] = usePoll<Board | NoBoard>(project === null ? null : ask, replays ? REPLAY_EVERY_MS : EVERY_MS);
  if (heard.answer && project !== null) last.current = { project, answer: heard.answer };
  const answer = heard.answer ?? (last.current?.project === project ? last.current.answer : null);
  const now = Boolean(answer && answer.error === null && answer.replay);
  useEffect(() => setReplays(now), [now]);
  return [{ ...heard, answer }, again];
}
