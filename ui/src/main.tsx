import { createRoot } from "react-dom/client";

import "./index.css";
import { Failure } from "./components/Failure";
import { Desk } from "./screens/Desk";

createRoot(document.getElementById("root")!).render(<Failure><Desk /></Failure>);
