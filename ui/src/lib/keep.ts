import type { Bridge, Settings } from "./bridge";

type Call = <K extends "settings" | "save_settings">(method: K, asked: Parameters<Bridge[K]>[0]) => Promise<ReturnType<Bridge[K]>>;

/** The later one holds, project by project in the two maps. */
const over = (before: Settings, later: Settings): Settings => ({
  ...before, ...later, // a map that nobody chose is left out: the file has only what was chosen
  ...(before.stars || later.stars ? { stars: { ...before.stars, ...later.stars } } : {}),
  ...(before.soils || later.soils ? { soils: { ...before.soils, ...later.soils } } : {}),
});

/** Reads what the person chose, and gives how to change it. A change sends only what changed and could not be kept yet:
 * another window, or a hand in the file, may have changed the rest. `tell` hears what holds now, and why it is not being
 * kept (null: it is). Apart from `useLook`, so that a test can run it. */
export function keep(call: Call, tell: (chosen: Settings, problem: string | null) => void): (changes: Settings) => void {
  let chosen: Settings = {}, mine: Settings = {}, unsent: Settings | null = null, read = false, line: Promise<void> = Promise.resolve();
  const say = (problem: string | null) => tell(chosen, problem);
  const failed = (error: unknown) => say(error instanceof Error ? error.message : String(error));
  const load = async () => { chosen = over(await call("settings", {}), mine); read = true; say(null); };
  const send = async () => {
    const changes = unsent;
    if (!changes) return; // it went with the one before
    unsent = null;
    try { await call("save_settings", changes); } catch (error) { unsent = over(changes, unsent ?? {}); throw error; }
    if (read) say(null); else await load(); // the file was broken when the page opened
  };
  load().catch(failed);
  return (changes) => {
    [chosen, mine, unsent] = [over(chosen, changes), over(mine, changes), over(unsent ?? {}, changes)];
    tell(chosen, null);
    line = line.then(send).catch(failed); // one after the other: two quick clicks must not land in the wrong order
  };
}
