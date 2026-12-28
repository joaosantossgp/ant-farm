/** An error of the page that nobody expected, as ant_farm/failures.py notes it. No page in it, so that Node can test it.
 * `place`: the file of the build with its line and column, "" when nobody said it. `message`: Python only looks whether it was expected, and lets it go. */
export type Broke = { place: string; kind: string; message: string };

const PLACE = /(?:assets|ui\/src)\/[\w./-]+(?::\d+){0,2}/;

/** `message` and `at` are what the browser says beside an error that comes without its object, as one of a worker does. */
export function brokeOf(error: unknown, message = String(error), at = ""): Broke {
  const own = error instanceof Error ? error : null;
  const lines = [...(own?.stack ?? "").split("\n").filter((line) => /^\s+at /.test(line)), at]; // the message is in the stack too, and may name a file
  return {
    place: lines.flatMap((line) => PLACE.exec(line) ?? [])[0] ?? "",
    kind: own?.name ?? /^(?:Uncaught )?(\w*(?:Error|Exception))\b/.exec(message)?.[1] ?? "Error",
    message: own?.message ?? message,
  };
}
