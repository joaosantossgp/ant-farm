/** What tests/pictures.mjs puts in the place of Python, and what it counts as an error of the page. Apart from it, so that a test needs no browser. */

/** What the window is seldom seen with: a picture each, by its `name`. `change`: what is another in the invented land. `fails`: the methods that Python refuses, and
 * its words. `typed`: in the search. `find`: typed there too, and then opened. `at`: where that leads. `words`: on the screen all together only in this state. */
export const STATES = [
  { name: "no-project", change: (land) => ({ ...land, projects: [] }), words: ["Nenhum projeto ainda"] },
  { name: "one-project", change: (land) => ({ ...land, projects: land.projects.slice(0, 1) }), words: ["Vende portas pintadas à mão"] }, // on its card: from afar only a few have theirs open
  { name: "first-reading-failed", fails: { land: "[WinError 5] Access is denied" }, words: ["A leitura falhou", "Tentar de novo"] },
  {
    name: "github-silent-and-old", words: ["GitHub não respondeu: sem internet, visto há 3 h"], // with only some of them silent, it says how many
    change: (land) => { const { github } = land.projects.find((one) => one.github.failed); return { ...land, projects: land.projects.map((one) => ({ ...one, github })) }; },
  },
  { name: "question", find: "Escolher a cor do botão de comprar", at: "nest", words: ["Qual cor fica no botão de comprar?", "recomendada", "Laranja"] },
  { name: "ready-to-let-in", find: "Capa nova do caderno", at: "nest", words: ["Pronta para entrar", "A capa mostra o prato do dia.", "Pode entrar"] },
  { name: "task-failed", find: "Medir a umidade", at: "nest", words: ["Não deu certo", "O executor parou no meio dela", "Tentar de novo"] },
  { name: "list", find: "Lista de projetos", words: ["Entregou", "Trocar xícaras por gramas"] },
  { name: "search-found", typed: "foto", words: ["Projetos", "Tarefas", "Entregas", "Girar a foto deitada", "Fotos maiores na página do produto"] },
  {
    name: "settings-not-kept", find: "Do seu jeito", words: ["Corrija ou apague o arquivo settings.local.json"],
    fails: { settings: "settings.local.json cannot be read, and was left as it is: Expecting value: line 1 column 1 (char 0)" }, // as `read` in ant_farm/kept.py
  },
];

/** Runs in the page, before it, sent as text: it can use nothing of this file. Python, the hour of the examples, and `resting()`, true
 * when the drawing has nothing left to do since `stir()`. `fails`: as in STATES. */
export function standIn(land, parts, hour, fails = {}) {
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
  const read = ({ project, opened }) => {
    const { repo, github, next, last, running, waits } = land.projects[project], names = parts.list.map(({ id }) => id);
    const tasks = Object.fromEntries([...running, ...waits, next, last].filter(Boolean).map(({ issue }, place) => [issue, { part: names[place], cut: [0.4, 1, 0, 1][place] ?? null }]));
    const needs = waits.filter(({ kind }) => kind === "green").map(({ issue, title, pr, since }) => ({
      issue, title, pr, since, kind: "green", why: "it changes a screen", body: null, comment: null, outsider: null, change: { title, body: "A capa mostra o prato do dia." },
    }));
    return {
      stamp: `invented ${project} ${opened}`, error: null, projects: land.projects.map(({ name }) => name), repo, github, notices: [], stages: 9, needs, running: [], lock: "none", last_run: null, queue_end: null,
      next: next ? [{ ...next, kept: false, why: null }] : [], delivered: last ? [{ ...last, pr: null, how: null, minutes: null, published: { state: "unknown" } }] : [],
      quota: { five_hour: null, seven_day: null }, opened: opened ? { issue: opened, title: null, live: false, view: null, problem: null } : null, replay: null, parts: { ...parts, tasks, done: [] },
    };
  };
  const answers = { settings: () => ({}), land: () => land, read, acts: () => [], note_failure: () => null };
  window.pywebview = { api: new Proxy(answers, { get: (_, name) => async (asked) => {
    if (Object.hasOwn(fails, name)) throw new Error(fails[name]);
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
