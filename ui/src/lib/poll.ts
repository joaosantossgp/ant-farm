type Stamped = { stamp: string };
/** `answer`: the last good one. `at`: when it was last confirmed. `failed`: why the newest question got none. */
export type Heard<T> = { answer: T | null; at: Date | null; failed: string | null };

/** What was heard of a project. While nothing was, as when another task is asked for, the last answer about it, with its own age. */
export type Known<T> = { project: number | null; heard: Heard<T> };
export function keep<T>(last: Known<T> | null, project: number | null, heard: Heard<T>): Heard<T> {
  return heard.answer || !last || last.project !== project ? heard : { ...last.heard, failed: heard.failed };
}

/** One that hangs is given up after this, and said to have failed, so that the next can be asked. */
const HANGS_MS = 10_000;

/**
 * Asks at once and then every `every` ms, one question at a time, and none while `hidden`. The last good answer stays when
 * one fails, and one that took long never lands on a newer one. Python answers only `{stamp}` when nothing changed.
 * Apart from React, so that a test can run it.
 */
export function poll<T extends Stamped>(ask: (stamp: string | null) => Promise<T | Stamped>, hear: (heard: Heard<T>) => void, every: number, hidden: () => boolean) {
  let heard: Heard<T> = { answer: null, at: null, failed: null }, asked = 0, landed = 0, since: number | null = null, stopped = false;
  const again = async () => {
    const mine = ++asked;
    since = Date.now();
    let next: Heard<T>;
    try {
      const found = await ask(heard.answer?.stamp ?? null);
      if (Object.keys(found).length > 1) next = { answer: found as T, at: new Date(), failed: null };
      // the stamp of an answer that is not the one kept here: ask for the whole of it
      else if (found.stamp !== heard.answer?.stamp) next = { ...heard, answer: heard.answer && { ...heard.answer, stamp: "" } };
      else next = { ...heard, at: new Date(), failed: null };
    } catch (error) {
      next = { ...heard, failed: error instanceof Error ? error.message : String(error) };
    }
    if (mine === asked) since = null;
    if (stopped || mine < landed) return;
    landed = mine;
    heard = next;
    hear(heard);
  };
  const tick = () => {
    if (hidden() || (since !== null && Date.now() - since <= HANGS_MS)) return;
    if (since !== null) hear(heard = { ...heard, failed: "sem resposta" });
    void again();
  };
  void again();
  const timer = setInterval(tick, every);
  return { again, tick, stop: () => { stopped = true; clearInterval(timer); } };
}
