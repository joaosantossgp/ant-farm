import { createRoot } from "react-dom/client";

import "./index.css";
import { Failure } from "./components/Failure";
import { Home } from "./screens/Home";

// Every ant drawn leaves something behind, and by itself the browser collects it only when it is 60 MB or more. `gc` is
// there because `BROWSER` in ant_farm/__main__.py asks for it, and takes about 10 ms.
const { gc } = window as { gc?: () => void };
if (gc) setInterval(gc, 3000);

createRoot(document.getElementById("root")!).render(<Failure><Home /></Failure>);
