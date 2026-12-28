/** The helper of the page of `depth.html`: paints once, away from the page's own time. */
import { paint, type Ask } from "./paint.ts";

const port = self as unknown as { onmessage: (e: MessageEvent<Ask>) => void; postMessage(message: unknown, move: Transferable[]): void };
port.onmessage = ({ data }) => { const done = paint(data); port.postMessage(done, Object.values(done).filter((x) => x instanceof ImageBitmap)); };
