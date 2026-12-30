/** Draws ant_farm/ant-farm.ico with the ant of the page (ui/src/scene/antSide.ts), in the Edge that Windows has: node tests/draw_icon.mjs
 *
 * Each size is drawn at that size, so its lines stay sharp. ui/dist/pictures/icon.png shows them side by side, over a light and a dark
 * taskbar. By hand, when the ant changes. */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url)), PICTURES = join(ROOT, "ui/dist/pictures");
const EDGE = join(process.env["ProgramFiles(x86)"] ?? "", "Microsoft/Edge/Application/msedge.exe");
const SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256];

/** A module of the scene as an address, with the ones it imports inside: Edge opens no module from a file. */
function asUrl(name) {
  const code = stripTypeScriptTypes(readFileSync(join(ROOT, "ui/src/scene", name), "utf8")).replace(/from "\.\/([\w.]+)"/g, (_, other) => `from "${asUrl(other)}"`);
  return `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
}

const PAGE = `<!doctype html><pre></pre><script type="module">
import { drawAntSide } from "${asUrl("antSide.ts")}";
import { tones } from "${asUrl("soils.ts")}";
const { ground, hot } = tones("dark");
const sheet = (width, height) => { const canvas = Object.assign(document.createElement("canvas"), { width, height }); return [canvas, canvas.getContext("2d")]; };
// The carrier without its leaf, on a tile of the ground: it is read over any taskbar. It takes some 126 by 52 of its units, more to the right.
const draw = (n) => {
  const [canvas, c] = sheet(n, n);
  c.fillStyle = ground; c.beginPath(); c.roundRect(0, 0, n, n, n * 0.2); c.fill();
  drawAntSide(c, { caste: "carrier", coat: { color: hot }, x: n * 0.45, y: n * 0.69, size: n / 136, phase: 0.1, t: 0, seed: 0, line: Math.max(0.5, n / 110) }, ground);
  return canvas;
};
const all = ${JSON.stringify(SIZES)}.map(draw), [taskbars, c] = sheet(all.reduce((sum, { width }) => sum + width + 16, 16), 576);
["#f3f3f3", "#202020"].forEach((color, i) => {
  c.fillStyle = color; c.fillRect(0, i * 288, taskbars.width, 288);
  all.reduce((x, one) => { c.drawImage(one, x, i * 288 + 16); return x + one.width + 16; }, 16);
});
document.querySelector("pre").textContent = [taskbars, ...all].map((canvas) => canvas.toDataURL("image/png").split(",")[1]).join(" ");
</script>`;

const folder = mkdtempSync(join(tmpdir(), "ant-farm-icon-"));
try {
  writeFileSync(join(folder, "icon.html"), PAGE);
  const said = spawnSync(EDGE, ["--headless=new", "--disable-gpu", `--user-data-dir=${folder}`, "--no-first-run", "--dump-dom", join(folder, "icon.html")], { encoding: "utf8", maxBuffer: 1e8, timeout: 60_000 });
  const found = said.stdout?.match(/<pre>([\w+/= ]+)<\/pre>/)?.[1];
  if (!found) throw new Error(`Edge drew nothing: ${said.error ?? said.stderr}`);
  const [taskbars, ...pictures] = found.split(" ").map((data) => Buffer.from(data, "base64"));
  mkdirSync(PICTURES, { recursive: true });
  writeFileSync(join(PICTURES, "icon.png"), taskbars);
  // An .ico: a head, one row of 16 bytes for each picture, and the pictures, each a whole PNG. The size 256 is written as 0.
  const head = Buffer.alloc(6 + 16 * SIZES.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(SIZES.length, 4);
  let at = head.length;
  SIZES.forEach((n, i) => {
    const row = 6 + 16 * i;
    head[row] = head[row + 1] = n % 256;
    head.writeUInt16LE(1, row + 4);
    head.writeUInt16LE(32, row + 6);
    head.writeUInt32LE(pictures[i].length, row + 8);
    head.writeUInt32LE(at, row + 12);
    at += pictures[i].length;
  });
  writeFileSync(join(ROOT, "ant_farm/ant-farm.ico"), Buffer.concat([head, ...pictures]));
} finally {
  rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
