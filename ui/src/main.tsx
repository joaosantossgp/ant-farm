import { createRoot } from "react-dom/client";

import "./index.css";
import { Failure } from "./components/Failure";
import { Home } from "./screens/Home";

createRoot(document.getElementById("root")!).render(<Failure><Home /></Failure>);
