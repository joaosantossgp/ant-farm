/** The line icons the scene needs, as lines in a square of 24: on a canvas, and in the page beside the words. From Nodo
 * (github.com/NodoIcons/nodoicons, MIT). The page has its own copies in `ui/src/components`. */
import type { Pen } from "./math.ts";

const SIGNS = {
  bell: "M6.5 9.5a5.5 5.5 0 0 1 11 0v4.75L19.25 17H4.75l1.75-2.75Zm3.5 10a2 2 0 0 0 4 0",
  alert: "M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 7.5V12.5M11.25 16.25a.75.75 0 1 0 1.5 0a.75.75 0 1 0-1.5 0",
  ant: "M2.75 10.5a2.25 2.25 0 1 0 4.5 0a2.25 2.25 0 1 0-4.5 0M12.25 12.25A2.25 1.75 0 0 1 10 14a2.25 1.75 0 0 1-2.25-1.75A2.25 1.75 0 0 1 10 10.5a2.25 1.75 0 0 1 2.25 1.75m9 .25a4.5 3.25 0 0 1-4.5 3.25 4.5 3.25 0 0 1-4.5-3.25 4.5 3.25 0 0 1 4.5-3.25 4.5 3.25 0 0 1 4.5 3.25m-17-4.1C4 6.5 5 5 7 4.5m2 9.4-2.25 4.6M10.5 14l1 4.5m0-5 3 4.5",
  star: "m12 3.35 2.7 5.53 6.1.86-4.43 4.28 1.07 6.06L12 17.2l-5.44 2.88 1.07-6.06L3.2 9.74l6.1-.86Z",
  arrow: "M4 12H20M14 6l6 6-6 6",
};
export type Sign = keyof typeof SIGNS;

const paths = new Map<Sign, Path2D>();
export function drawSign(c: Pen, sign: Sign, x: number, y: number, size: number, color: string, filled = false): void {
  let path = paths.get(sign);
  if (!path) paths.set(sign, (path = new Path2D(SIGNS[sign])));
  c.save();
  c.translate(x, y); c.scale(size / 24, size / 24);
  c.strokeStyle = c.fillStyle = color; c.lineCap = c.lineJoin = "round"; c.lineWidth = (1.12 * 24) / size;
  if (filled) c.fill(path);
  c.stroke(path);
  c.restore();
}
const SVG = "http://www.w3.org/2000/svg";
/** The same sign as a part of the page. */
export function signElement(sign: Sign): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg"), path = document.createElementNS(SVG, "path");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  path.setAttribute("d", SIGNS[sign]);
  svg.append(path);
  return svg;
}
