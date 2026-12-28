/** What tests/pictures.mjs puts in the place of Python, and what it counts as an error of the page. Apart from it, so that a test needs no browser. */

/** Runs in the page, before it, sent as text: it can use nothing of this file. Python, the hour of the examples, and `resting()`, true
 * when the drawing has nothing left to do since `stir()`. */
export function standIn(land, parts, hour) {
  const shift = Date.parse(hour) - Date.now(), { Date: RealDate, Worker: RealWorker } = window;
  window.Date = class extends RealDate {
    constructor(...given) { super(...(given.length ? given : [RealDate.now() + shift])); }
    static now() { return RealDate.now() + shift; }
  };
  let jobs = 0, since = Infinity; // the drawing asked its worker for nothing yet
  window.stir = () => { since = performance.now(); };
  window.Worker = class extends RealWorker {
    constructor(...given) {
      super(...given);
      const ended = () => { jobs--; window.stir(); };
      this.addEventListener("message", ended);
      // ui/src/scene/helper.ts prevents the default of an error, and then the browser tells nobody of it
      this.addEventListener("error", ({ message }) => { ended(); console.error(message || "a worker did not start"); });
    }
    postMessage(...given) { jobs++; super.postMessage(...given); }
  };
  window.resting = () => jobs === 0 && performance.now() - since > 500 && document.fonts.status === "loaded";
  const read = ({ project }) => {
    const { repo, github, next, last, running, waits } = land.projects[project], names = parts.list.map(({ id }) => id);
    const tasks = Object.fromEntries([...running, ...waits, next, last].filter(Boolean).map(({ issue }, place) => [issue, { part: names[place], cut: [0.4, 1, 0, 1][place] ?? null }]));
    return {
      stamp: `invented ${project}`, error: null, projects: land.projects.map(({ name }) => name), repo, github, notices: [], stages: 9, needs: [], running: null, lock: "none", last_run: null, queue_end: null,
      next: next ? [{ ...next, kept: false, why: null }] : [], delivered: last ? [{ ...last, pr: null, how: null, minutes: null, published: { state: "unknown" } }] : [],
      quota: { five_hour: null, seven_day: null }, opened: null, replay: null, parts: { ...parts, tasks, done: [] },
    };
  };
  const answers = { settings: () => ({}), land: () => land, read, acts: () => [], note_failure: () => null };
  window.pywebview = { api: new Proxy(answers, { get: (_, name) => async (asked) => {
    if (Object.hasOwn(answers, name)) return answers[name](asked);
    console.error(`tests/stand_in.mjs has no answer for "${String(name)}"`); // the page would say it only on the screen
    throw new Error("no answer");
  } }) };
}

/** What went wrong in the page, from one event of the browser. null: nothing did. */
export function faultOf(method, params) {
  if (method === "Runtime.exceptionThrown") return params.exceptionDetails.exception?.description ?? params.exceptionDetails.text;
  if (method === "Runtime.consoleAPICalled" && params.type === "error") return params.args.map(({ value, description }) => value ?? description).join(" ");
  if (method !== "Log.entryAdded" || params.entry.level !== "error") return null;
  const fault = `${params.entry.text} ${params.entry.url ?? ""}`.trim();
  return fault.includes("/favicon.ico") ? null : fault; // a browser asks for it by itself, and the policy of the page refuses it
}
