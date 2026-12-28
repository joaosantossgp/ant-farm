/** B: the same cave and the same ants in real 3D, drawn live by the card. WebGL 2 by itself, no package: what is needed is one
 * mesh with a skin, balls and rods many at once, and a few flat pictures. */
import { drawLeaf } from "../scene/garden.ts";
import { sheet, TAU } from "../scene/math.ts";
import { INSIDE, rgb, tones, triple } from "../scene/soils.ts";
import { BALL, build, Parts, ROD } from "./body.ts";
import { BACK, CENTER, FAR, GROUND, LAMP, LAMP_FAR, mesh, MOUTH, RISE, SUN, type V3 } from "./cave.ts";
import { colorsOf, grass, props, type Painted, type View } from "./paint.ts";
import { EDGE, grains, GREEN, LEAF_FOOT, MIDDLE, pile, shadeOf, type Mood, type Stage } from "./stage.ts";
import type { Swarm } from "./swarm.ts";

const n = (x: number) => x.toFixed(4), v3 = (v: V3) => `vec3(${v.map(n)})`;
/** The eye and the light of `cave.ts`, for the card. */
const EYE = `uniform vec4 view; uniform vec2 size, lean;
vec4 eye(vec3 p) { float s = 1.0 / (1.0 - p.z / ${n(FAR)}); vec2 q = vec2(${CENTER.map(n)}); vec2 w = q + (p.xy - q) * s + vec2(0.0, p.z * ${n(RISE)}) - lean * p.z / 100.0;
  vec2 c = (w * view.x + view.yz) / size * 2.0 - 1.0; return vec4(c.x, -c.y, -p.z / 400.0, 1.0); }`;
const LIGHT = `uniform vec3 day, hue; vec3 lit(vec3 p, vec3 up) { float depth = max(0.0, p.y - ${n(GROUND)}), o = depth < 4.0 ? 1.0 : exp(-depth / 78.0) * exp(-abs(p.x - ${n(MOUTH)}) / 260.0);
  vec3 l = ${v3(LAMP)} - p; float far = length(l), a = 0.2 + 0.1 * (0.5 - 0.5 * up.y) + o * (0.25 + 0.62 * max(0.0, dot(up, ${v3(SUN)})));
  a *= 1.0 + max(0.0, 0.3 + p.z / 700.0); float b = min(0.74, (0.16 + 0.95 * max(0.0, dot(up, l / far))) / (1.0 + pow(far / ${n(LAMP_FAR)}, 3.0))); return min(a, 1.02) * day + b * hue; }`;
const HEAD = "#version 300 es\nprecision highp float;\n";
const SHADERS = {
  cave: [`${EYE} layout(location=0) in vec3 p; layout(location=1) in vec3 up; layout(location=2) in vec2 at; out vec3 P, U; out vec2 T; void main() { P = p; U = up; T = at; gl_Position = eye(p); }`,
    `${LIGHT} in vec3 P, U; in vec2 T; uniform sampler2D skin; out vec4 o; void main() { o = vec4(texture(skin, T).rgb * lit(P, normalize(U)), 1.0); }`],
  // a ball is a round mesh pulled along its three axes; `rim` draws it again, a little larger and from behind: its line
  ball: [`${EYE} uniform float rim; layout(location=0) in vec3 p; layout(location=1) in vec3 c; layout(location=2) in vec3 x; layout(location=3) in vec3 y; layout(location=4) in vec3 z; layout(location=5) in vec4 color; out vec3 P, U, C;
    void main() { U = normalize(x * p.x / dot(x, x) + y * p.y / dot(y, y) + z * p.z / dot(z, z)); P = c + x * p.x + y * p.y + z * p.z + U * rim; C = color.rgb; gl_Position = rim > 0.0 && color.a < 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : eye(P); }`, ""],
  rod: [`${EYE} uniform float rim, least; layout(location=0) in vec3 p; layout(location=1) in vec3 a; layout(location=2) in vec3 b; layout(location=3) in vec2 r; layout(location=4) in vec4 color; out vec3 P, U, C;
    void main() { vec3 f = normalize(b - a), s = normalize(cross(f, abs(f.z) < 0.8 ? vec3(0, 0, 1) : vec3(0, 1, 0))), t = cross(f, s); U = s * p.y + t * p.z; P = mix(a, b, p.x) + f * (p.x * 2.0 - 1.0) * rim * 0.5 + U * (max(least, mix(r.x, r.y, p.x)) + rim); C = color.rgb; gl_Position = rim > 0.0 && color.a < 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : eye(P); }`, ""],
  // flat pictures: `on` 0 in the window, 1 in the world
  flat: [`${EYE} uniform vec3 o0, ox, oy; uniform float on; layout(location=0) in vec2 q; out vec2 T; void main() { T = q * 0.5 + 0.5; vec3 p = o0 + ox * q.x + oy * q.y; gl_Position = on > 0.5 ? eye(p) : vec4(p, 1.0); }`,
    "in vec2 T; uniform sampler2D skin; uniform vec4 tint; out vec4 o; void main() { o = texture(skin, T) * tint; }"],
};
const PARTS = `${LIGHT} uniform float rim; in vec3 P, U, C; out vec4 o; void main() { if (rim > 0.0) { o = vec4(${rgb(INSIDE.cut).map((x) => n(x / 255))}, 1.0); return; }
  vec3 up = normalize(U); float side = smoothstep(-0.15, 0.55, dot(up, ${v3(SUN)})); o = vec4(C * min(vec3(1.12), 0.24 + lit(P, normalize(mix(up, vec3(0.0, -0.8, 0.6), 0.55))) * 1.1) * mix(0.78, 1.24, side), 1.0); }`;
type Name = keyof typeof SHADERS;
type Program = { program: WebGLProgram; at: (name: string) => WebGLUniformLocation | null };
type Buffer = { vao: WebGLVertexArrayObject; data: WebGLBuffer; count: number; size: number };

export class SolidStage implements Stage {
  readonly canvas: HTMLCanvasElement;
  #gl: WebGL2RenderingContext; #lost: () => void;
  #programs = {} as Record<Name, Program>;
  #cave: { vao: WebGLVertexArrayObject; count: number };
  #still: [Buffer, Buffer]; #moving: [Buffer, Buffer]; #quad: WebGLVertexArrayObject;
  #textures: Record<"skin" | "front" | "shade" | "leaf" | "edge" | "glow" | "grass", WebGLTexture>;
  #parts = new Parts(); #view: View | null = null; #colors = colorsOf(false); #sky = [0, 0, 0]; #leaf = "";
  constructor(canvas: HTMLCanvasElement, lost: () => void) {
    this.canvas = canvas;
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "low-power" });
    if (!gl) throw new Error("Este computador não desenha em 3D nesta janela.");
    this.#gl = gl; this.#lost = () => lost(); canvas.addEventListener("webglcontextlost", this.#lost);
    for (const name of Object.keys(SHADERS) as Name[]) this.#programs[name] = this.#link(HEAD + SHADERS[name][0], HEAD + (SHADERS[name][1] || PARTS));
    const { points, faces } = mesh(6), vao = this.#vao(points, [3, 3, 2]);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW);
    this.#cave = { vao, count: faces.length };
    this.#still = this.#kinds(); this.#moving = this.#kinds();
    this.#quad = this.#vao(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), [2]);
    this.#textures = Object.fromEntries(["skin", "front", "shade", "leaf", "edge", "glow", "grass"].map((name) => [name, gl.createTexture()])) as never;
    const [shade, c] = sheet(64, 64), g = c.createRadialGradient(32, 32, 4, 32, 32, 32), [light, d] = sheet(128, 128), h = d.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, a] of [[0, 0.62], [0.45, 0.42], [1, 0]]) g.addColorStop(at, `rgba(12,5,2,${a})`);
    for (const [at, a] of [[0, 0.62], [0.3, 0.3], [0.62, 0.08], [1, 0]]) h.addColorStop(at, `rgba(255,255,255,${a})`);
    c.fillStyle = g; c.fillRect(0, 0, 64, 64); d.fillStyle = h; d.fillRect(0, 0, 128, 128);
    this.#picture("shade", shade); this.#picture("glow", light);
    this.#parts.clear(); props(this.#parts); this.#fill(this.#still, gl.STATIC_DRAW);
  }
  #link(vertex: string, fragment: string): Program {
    const gl = this.#gl, program = gl.createProgram();
    for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) { const s = gl.createShader(kind)!; gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader"); gl.attachShader(program, s); }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "program");
    const known = new Map<string, WebGLUniformLocation | null>();
    return { program, at: (name) => { if (!known.has(name)) known.set(name, gl.getUniformLocation(program, name)); return known.get(name)!; } };
  }
  #vao(data: Float32Array, sizes: number[]): WebGLVertexArrayObject {
    const gl = this.#gl, vao = gl.createVertexArray(), stride = sizes.reduce((a, b) => a + b) * 4;
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    let from = 0; sizes.forEach((size, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride, from); from += size * 4; });
    return vao;
  }
  /** Balls and rods: one small mesh each, and a list of where they are. */
  #kinds(): [Buffer, Buffer] {
    const gl = this.#gl, ball: number[] = [], rod: number[] = [], A = 12, B = 8, on = (i: number, j: number) => { const a = (i / A) * TAU, b = (j / B) * Math.PI; return [Math.cos(b), Math.sin(b) * Math.cos(a), Math.sin(b) * Math.sin(a)]; };
    for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const [p, q, r, s] = [on(i, j), on(i + 1, j), on(i, j + 1), on(i + 1, j + 1)]; if (j) ball.push(...p, ...q, ...r); if (j < B - 1) ball.push(...q, ...s, ...r); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, b = ((i + 1) / 6) * TAU, p = (x: number, t: number) => [x, Math.cos(t), Math.sin(t)]; rod.push(...p(0, a), ...p(1, a), ...p(0, b), ...p(0, b), ...p(1, a), ...p(1, b)); }
    return ([[ball, [3, 3, 3, 3, 4]], [rod, [3, 3, 2, 4]]] as const).map(([shape, sizes]) => {
      const vao = this.#vao(new Float32Array(shape), [3]), data = gl.createBuffer(), stride = sizes.reduce((a, b) => a + b, 0) * 4;
      gl.bindBuffer(gl.ARRAY_BUFFER, data);
      let from = 0; sizes.forEach((size, i) => { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, size, gl.FLOAT, false, stride, from); gl.vertexAttribDivisor(i + 1, 1); from += size * 4; });
      return { vao, data, count: 0, size: shape.length / 3 };
    }) as [Buffer, Buffer];
  }
  #fill(to: [Buffer, Buffer], how: number): void {
    const gl = this.#gl, { balls, rods, nb, nr } = this.#parts;
    for (const [buffer, data, count, size] of [[to[0], balls, nb, BALL], [to[1], rods, nr, ROD]] as const) { gl.bindBuffer(gl.ARRAY_BUFFER, buffer.data); gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count * size), how); buffer.count = count; }
  }
  #picture(name: keyof SolidStage["texturesOf"], source: TexImageSource, small = false): void {
    const gl = this.#gl;
    gl.bindTexture(gl.TEXTURE_2D, this.#textures[name]); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    if (small) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, small ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
  }
  /** Only for the names. */
  declare texturesOf: Record<"skin" | "front" | "shade" | "leaf" | "edge" | "glow" | "grass", 0>;

  show(view: View, { skin, front }: Painted, pale: boolean): void {
    this.#view = view; this.#colors = colorsOf(pale); this.#sky = rgb(tones(pale ? "light" : "dark").sky).map((x) => x / 255);
    this.canvas.width = view.width; this.canvas.height = view.height;
    this.#picture("skin", skin!, true); this.#picture("front", front);
    skin!.close(); front.close();
    const [edge, c] = sheet(view.width / 2, view.height / 2), path = new Path2D(); EDGE.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
    c.setTransform(view.k / 2, 0, 0, view.k / 2, view.x / 2, view.y / 2); c.strokeStyle = "#fff"; c.lineWidth = 3.4; c.lineJoin = "round"; c.stroke(path);
    this.#picture("edge", edge); edge.width = edge.height = 0;
    const [blades, g] = sheet(2000 * view.k * 0.8, 50 * view.k * 0.8), q = blades.width / 2000; g.setTransform(q, 0, 0, q, 300 * q, (50 - GROUND) * q); grass(g, -BACK, 60, triple(tones(pale ? "light" : "dark").edge), 0.45, 3, true);
    this.#picture("grass", blades); blades.width = blades.height = 0;
  }
  stop(): void { this.canvas.removeEventListener("webglcontextlost", this.#lost); this.#gl.getExtension("WEBGL_lose_context")?.loseContext(); }

  #use(name: Name, { lean, lamp, need }: Mood): Program {
    const gl = this.#gl, view = this.#view!, program = this.#programs[name], { day, warm, red } = this.#colors;
    gl.useProgram(program.program);
    gl.uniform4f(program.at("view"), view.k, view.x, view.y, 0); gl.uniform2f(program.at("size"), view.width, view.height); gl.uniform2f(program.at("lean"), lean.x, lean.y);
    gl.uniform3f(program.at("day"), day[0], day[1], day[2]); gl.uniform3f(program.at("hue"), ...([0, 1, 2].map((i) => (warm[i] * (1 - need) + red[i] * need) * lamp) as V3));
    return program;
  }
  #flat(program: Program, name: keyof SolidStage["texturesOf"], on: boolean, o: V3, x: V3, y: V3, tint: number[]): void {
    const gl = this.#gl;
    gl.bindTexture(gl.TEXTURE_2D, this.#textures[name]); gl.uniform1f(program.at("on"), +on);
    gl.uniform3f(program.at("o0"), ...o); gl.uniform3f(program.at("ox"), ...x); gl.uniform3f(program.at("oy"), ...y); gl.uniform4f(program.at("tint"), tint[0], tint[1], tint[2], tint[3]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  frame(swarm: Swarm, mood: Mood): void {
    const gl = this.#gl, view = this.#view;
    if (!view || gl.isContextLost()) return;
    gl.viewport(0, 0, view.width, view.height); gl.clearColor(this.#sky[0], this.#sky[1], this.#sky[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(true);
    this.#use("cave", mood); gl.bindTexture(gl.TEXTURE_2D, this.#textures.skin); gl.bindVertexArray(this.#cave.vao); gl.drawElements(gl.TRIANGLES, this.#cave.count, gl.UNSIGNED_INT, 0);

    // shadows lie on the sheet, before those who throw them
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    let flat = this.#use("flat", mood); gl.bindVertexArray(this.#quad);
    this.#flat(flat, "grass", true, [700, GROUND - 25, -BACK], [1000, 0, 0], [0, 25, 0], [1, 1, 1, 1]);
    for (const ant of swarm.ants) this.#flat(flat, "shade", true, ...shadeOf(ant), [1, 1, 1, 1]);
    gl.disable(gl.BLEND); gl.depthMask(true);

    const parts = this.#parts; parts.clear(); grains(parts, swarm); pile(parts, swarm.things.pile);
    for (const ant of swarm.ants) build(ant.pose(GREEN), parts);
    this.#fill(this.#moving, gl.DYNAMIC_DRAW);
    gl.enable(gl.CULL_FACE);
    for (const [i, name] of (["ball", "rod"] as const).entries()) {
      const program = this.#use(name, mood);
      if (name === "rod") gl.uniform1f(program.at("least"), 0.5);
      for (const [rim, side] of [[0, gl.BACK], [1.15, gl.FRONT]]) {
        gl.uniform1f(program.at("rim"), rim); gl.cullFace(side);
        for (const buffer of [this.#still[i], this.#moving[i]]) { gl.bindVertexArray(buffer.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, buffer.size, buffer.count); }
      }
    }
    gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND);
    // the leaf outside stands in the world; it is painted again only when a piece was cut
    const { things } = swarm, step = [Math.round(things.left * 30), mood.light].join();
    if (step !== this.#leaf) { this.#leaf = step; const [leaf, c] = sheet(320, 220); drawLeaf(c, { x: 70, y: 170, dir: 1, size: 3.4, left: things.left, green: GREEN.join(), lit: 1, turn: 0.1, back: mood.light ? "#f7f0e4" : "#17110d" }); this.#picture("leaf", leaf); }
    flat = this.#use("flat", mood); gl.bindVertexArray(this.#quad);
    const f = things.falls; this.#flat(flat, "leaf", true, [LEAF_FOOT[0] - 9 + Math.sin(f * 9) * 20 * f, LEAF_FOOT[1] - 40 - f * f * 190, LEAF_FOOT[2]], [98, 0, 0], [0, 68, 0], [1, 1, 1, 1]);
    // the glass
    gl.disable(gl.DEPTH_TEST);
    const all: [V3, V3, V3] = [[0, 0, 0], [1, 0, 0], [0, -1, 0]];
    this.#flat(flat, "front", false, ...all, [1, 1, 1, 1]);
    if (mood.edge > 0.01) {
      const calls = mood.need > 0.5, color = (calls ? INSIDE.need : INSIDE.hot).split(",").map((x) => (+x / 255)), a = mood.edge * (calls ? 0.36 + 0.12 * mood.beat : 0.26), R = 400;
      gl.blendFunc(gl.ONE, mood.light ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE);
      this.#flat(flat, "glow", true, [MIDDLE[0], MIDDLE[1], 0], [R, 0, 0], [0, R, 0], [...color.map((x) => x * a), a]);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.#flat(flat, "edge", false, ...all, [...color.map((x) => x * mood.edge), mood.edge]);
    }
  }
}
