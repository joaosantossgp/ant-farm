import { createRoot } from "react-dom/client";

import "./index.css";
import { Failure } from "./components/Failure";
import { callBridge, fromPython } from "./lib/bridge";
import { brokeOf } from "./lib/failures";
import { Home } from "./screens/Home";

const tell = (error: unknown, message?: string, at?: string) => {
  if (!(error instanceof Object && fromPython.has(error))) callBridge("note_failure", brokeOf(error, message, at)).catch(() => {}); // or a failure to tell would be one more to tell
};
window.addEventListener("error", ({ error, message, filename, lineno, colno }) => tell(error, message, `${filename}:${lineno}:${colno}`));
window.addEventListener("unhandledrejection", ({ reason }) => tell(reason));

// Every ant drawn leaves something behind, and by itself the browser collects it only when it is 60 MB or more. `gc` is
// there because `BROWSER` in ant_farm/__main__.py asks for it, and takes about 10 ms.
const { gc } = window as { gc?: () => void };
if (gc) setInterval(gc, 3000);

// What `Failure` catches is on the screen, and is a failure all the same.
createRoot(document.getElementById("root")!, { onCaughtError: (error) => { console.error(error); tell(error); } }).render(<Failure><Home /></Failure>);
