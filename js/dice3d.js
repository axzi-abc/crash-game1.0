/*
  DICE — цельный 3D-кубик на чистом WebGL2 (без внешних зависимостей, работает офлайн).

  Геометрия: ОДНА замкнутая сетка скруглённого куба. Каждая грань — сетка вершин, у которых
  позиция считается одной и той же формулой «зажать точку куба внутрь и вытолкнуть по нормали на радиус
  фаски», поэтому грани, 12 рёбер и 8 углов сходятся в общих вершинах без щелей и перекрытий.
  Пипсы — не геометрия, а вогнутые круглые вставки, нарисованные в шейдере по расстоянию до центра.
  Ориентация хранится кватернионом и никогда не сбрасывается между бросками.
*/

const BEVEL = 0.13;      // радиус фаски в долях половины ребра
const HALF = 0.86;       // половина ребра в мировых единицах
const DIE_SCALE = 0.82;   // компактнее кубик, не меняя размеры сцены
const PIP_G = 0.46;      // шаг сетки пипсов
const PIP_R = 0.15;      // радиус пипса
const BEV_SEG = 10, FLAT_SEG = 6;

// value, нормаль, оси грани (u вправо, w вверх). Противоположные грани дают в сумме 7.
const FACES = [
  { v: 1, n: [0, 0, 1], u: [1, 0, 0], w: [0, 1, 0] },
  { v: 6, n: [0, 0, -1], u: [-1, 0, 0], w: [0, 1, 0] },
  { v: 2, n: [1, 0, 0], u: [0, 0, -1], w: [0, 1, 0] },
  { v: 5, n: [-1, 0, 0], u: [0, 0, 1], w: [0, 1, 0] },
  { v: 3, n: [0, 1, 0], u: [1, 0, 0], w: [0, 0, -1] },
  { v: 4, n: [0, -1, 0], u: [1, 0, 0], w: [0, 0, 1] },
];
const PIPS = [
  [[0, 0]],
  [[-1, 1], [1, -1]],
  [[-1, 1], [0, 0], [1, -1]],
  [[-1, 1], [1, 1], [-1, -1], [1, -1]],
  [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]],
  [[-1, 1], [1, 1], [-1, 0], [1, 0], [-1, -1], [1, -1]],
];

/* ---------- математика ---------- */
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const norm3 = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const qnorm = q => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
const qinv = q => [-q[0], -q[1], -q[2], q[3]];
const qaxis = (axis, ang) => { const s = Math.sin(ang / 2); return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(ang / 2)]; };
function qfromUnit(a, b) {
  const d = dot3(a, b);
  if (d < -0.999999) {
    const ax = Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0]);
    return qaxis(norm3(ax), Math.PI);
  }
  const c = cross(a, b);
  return qnorm([c[0], c[1], c[2], 1 + d]);
}
// кватернион -> mat3 (column-major)
function qmat3(q) {
  const [x, y, z, w] = q;
  return new Float32Array([
    1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w),
    2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w),
    2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y),
  ]);
}
function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
}
function lookAt(eye, target, up) {
  const z = norm3(sub3(eye, target)), x = norm3(cross(up, z)), y = cross(z, x);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot3(x, eye), -dot3(y, eye), -dot3(z, eye), 1];
}
function mul4(a, b) { // a * b, column-major
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return new Float32Array(o);
}

/* ---------- геометрия ---------- */
function buildMesh() {
  const ticks = [];
  for (let i = 0; i <= BEV_SEG; i++) ticks.push(-1 + (BEVEL * i) / BEV_SEG);
  for (let i = 1; i < FLAT_SEG; i++) ticks.push(-(1 - BEVEL) + ((2 * (1 - BEVEL)) * i) / FLAT_SEG);
  for (let i = 0; i <= BEV_SEG; i++) ticks.push(1 - BEVEL + (BEVEL * i) / BEV_SEG);
  const N = ticks.length, lim = 1 - BEVEL;
  const verts = [], idx = [];
  for (const f of FACES) {
    const base = verts.length / 15;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = ticks[i], b = ticks[j];
      const p = [f.n[0] + f.u[0] * a + f.w[0] * b, f.n[1] + f.u[1] * a + f.w[1] * b, f.n[2] + f.u[2] * a + f.w[2] * b];
      const inner = [clamp(p[0], -lim, lim), clamp(p[1], -lim, lim), clamp(p[2], -lim, lim)];
      const n = norm3(sub3(p, inner));
      verts.push(inner[0] + n[0] * BEVEL, inner[1] + n[1] * BEVEL, inner[2] + n[2] * BEVEL,
        n[0], n[1], n[2], a, b, f.v, f.u[0], f.u[1], f.u[2], f.w[0], f.w[1], f.w[2]);
    }
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
      const k = base + j * N + i;
      idx.push(k, k + 1, k + N, k + 1, k + N + 1, k + N);
    }
  }
  return { verts: new Float32Array(verts), idx: new Uint16Array(idx) };
}

/* ---------- шейдеры ---------- */
const pipConsts = (() => {
  const pts = [], start = [];
  PIPS.forEach(list => { start.push(pts.length); list.forEach(([x, y]) => pts.push(`vec2(${(x * PIP_G).toFixed(3)},${(y * PIP_G).toFixed(3)})`)); });
  return { pts: pts.join(","), count: pts.length, start: start.join(",") };
})();

const VS = `#version 300 es
in vec3 aPos; in vec3 aNrm; in vec2 aAB; in float aVal; in vec3 aTU; in vec3 aTV;
uniform mat4 uVP; uniform mat3 uRot; uniform vec3 uOff; uniform float uScale;
out vec3 vW; out vec3 vN; out vec2 vAB; out float vVal; out vec3 vTU; out vec3 vTV;
void main(){
  vec3 w = uRot * (aPos * uScale) + uOff;
  vW = w; vN = uRot * aNrm; vTU = uRot * aTU; vTV = uRot * aTV; vAB = aAB; vVal = aVal;
  gl_Position = uVP * vec4(w, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
in vec3 vW; in vec3 vN; in vec2 vAB; in float vVal; in vec3 vTU; in vec3 vTV;
uniform vec3 uCam; uniform float uAA;
out vec4 outColor;
const vec2 PIP[${pipConsts.count}] = vec2[${pipConsts.count}](${pipConsts.pts});
const int START[6] = int[6](${pipConsts.start});
const float PR = ${PIP_R.toFixed(3)};

vec3 studio(vec3 R){
  vec3 c = mix(vec3(0.010,0.011,0.014), vec3(0.060,0.066,0.080), smoothstep(-0.35, 0.75, R.y));
  c += vec3(1.5,1.46,1.4) * smoothstep(0.80, 0.985, R.y);                                  // верхний софтбокс (компактный)
  c += vec3(1.9,1.95,2.05) * pow(max(dot(R, normalize(vec3(-0.85,0.35,0.45))), 0.0), 20.0); // левая полоса
  c += vec3(1.25,1.2,1.1)  * pow(max(dot(R, normalize(vec3(0.9,0.25,-0.35))), 0.0), 16.0);  // правый контровой
  c += vec3(0.30,0.30,0.32)* pow(max(dot(R, normalize(vec3(0.05,0.15,1.0))), 0.0), 5.0);    // фронтальная заливка
  return c;
}
vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }

void main(){
  vec3 N = normalize(vN);
  int val = int(vVal + 0.5);
  int s = START[val-1];
  float d = 1e3; vec2 q = vec2(0.0);
  for(int i=0;i<6;i++){
    if(i>=val) break;
    vec2 qq = vAB - PIP[s+i];
    float l = length(qq) - PR;
    if(l < d){ d = l; q = qq; }
  }
  float inside = 1.0 - smoothstep(-uAA, uAA, d);
  // вогнутая чаша пипса: нормаль наклоняется к центру
  N = normalize(N - (vTU * q.x + vTV * q.y) * (0.8 / PR) * inside);

  vec3 V = normalize(uCam - vW);
  vec3 R = reflect(-V, N);
  float NV = max(dot(N, V), 0.0);

  vec3 bodyAlb = vec3(0.050,0.055,0.064), pipAlb = vec3(0.70,0.63,0.50);
  vec3 alb = mix(bodyAlb, pipAlb, inside);
  float metal = mix(0.42, 0.92, inside);
  float groove = smoothstep(0.05, 0.0, abs(d)) * (1.0 - inside);   // тонкая канавка вокруг вставки
  alb *= 1.0 - 0.55 * groove;

  vec3 F0 = mix(vec3(0.045), mix(vec3(0.34,0.36,0.40), pipAlb * 1.15, inside), metal);
  vec3 F = F0 + (1.0 - F0) * pow(1.0 - NV, 5.0);
  vec3 env = studio(R) * (1.0 - 0.6 * groove);

  vec3 L = normalize(vec3(0.45, 0.85, 0.55)), H = normalize(L + V);
  float diff = max(dot(N, L), 0.0);
  float amb = mix(0.015, 0.07, N.y * 0.5 + 0.5);
  vec3 col = alb * (1.0 - metal) * (amb + diff * 0.9);
  col += env * F;
  col += F * pow(max(dot(N, H), 0.0), 90.0) * 0.9;
  col += alb * metal * (amb * 0.6 + diff * 0.25);

  col = pow(aces(col * 0.95), vec3(1.0 / 2.2));
  outColor = vec4(col, 1.0);
}`;

const SVS = `#version 300 es
in vec2 aP; uniform mat4 uVP; uniform vec3 uPos; uniform float uSize; out vec2 vP;
void main(){ vP = aP; gl_Position = uVP * vec4(uPos.x + aP.x * uSize, uPos.y, uPos.z + aP.y * uSize, 1.0); }`;
const SFS = `#version 300 es
precision mediump float; in vec2 vP; uniform float uStr; out vec4 outColor;
void main(){ float r = length(vP); float a = pow(clamp(1.0 - r, 0.0, 1.0), 1.7) * uStr; outColor = vec4(0.0, 0.0, 0.0, a); }`;

function program(gl, vs, fs) {
  const mk = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error("shader: " + gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("link: " + gl.getProgramInfoLog(p));
  return p;
}

/* ---------- кубик ---------- */
export function createDie(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: "high-performance" });
  if (!gl) throw new Error("WebGL2 недоступен");

  const eye = [0, 1.4, 6], target = [0, -0.05, 0];
  const camDir = norm3(sub3(eye, target));
  const fov = (30 * Math.PI) / 180;
  const view = lookAt(eye, target, [0, 1, 0]);

  const mesh = buildMesh();
  let cubeProg, shProg, cubeVao, shVao, U = {}, SU = {};

  function build() {
    cubeProg = program(gl, VS, FS);
    shProg = program(gl, SVS, SFS);
    cubeVao = gl.createVertexArray(); gl.bindVertexArray(cubeVao);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, mesh.verts, gl.STATIC_DRAW);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.idx, gl.STATIC_DRAW);
    const stride = 15 * 4;
    [["aPos", 3, 0], ["aNrm", 3, 3], ["aAB", 2, 6], ["aVal", 1, 8], ["aTU", 3, 9], ["aTV", 3, 12]].forEach(([name, size, off]) => {
      const loc = gl.getAttribLocation(cubeProg, name);
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off * 4);
    });
    shVao = gl.createVertexArray(); gl.bindVertexArray(shVao);
    const sb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, sb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
    const sl = gl.getAttribLocation(shProg, "aP"); gl.enableVertexAttribArray(sl); gl.vertexAttribPointer(sl, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    U = {}; SU = {};
    ["uVP", "uRot", "uOff", "uScale", "uCam", "uAA"].forEach(n => (U[n] = gl.getUniformLocation(cubeProg, n)));
    ["uVP", "uPos", "uSize", "uStr"].forEach(n => (SU[n] = gl.getUniformLocation(shProg, n)));
  }
  build();

  // стартовая ориентация (3/4 вид); дальше хранится только здесь и только растёт из предыдущего броска
  const euler = (x, y, z) => qmul(qmul(qaxis([1, 0, 0], x), qaxis([0, 1, 0], y)), qaxis([0, 0, 1], z));
  let quat = euler(0.55, -0.62, 0.12);
  let hop = 0;
  let vp = null, aa = 0.01;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    vp = mul4(perspective(fov, w / h, 1, 30), view);
    const pxPerWorld = h / (2 * Math.tan(fov / 2) * Math.hypot(...sub3(eye, target)));
    aa = 1 / (HALF * pxPerWorld);
  }

  function draw() {
    if (gl.isContextLost()) return;
    if (!vp) resize();
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(shProg); gl.bindVertexArray(shVao);
    gl.uniformMatrix4fv(SU.uVP, false, vp);
    gl.uniform3f(SU.uPos, 0, -1.22, 0);
    gl.uniform1f(SU.uSize, 1.12 + hop * 0.42);
    gl.uniform1f(SU.uStr, Math.max(0, 0.78 - hop * 0.7));
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.useProgram(cubeProg); gl.bindVertexArray(cubeVao);
    gl.uniformMatrix4fv(U.uVP, false, vp);
    gl.uniformMatrix3fv(U.uRot, false, qmat3(quat));
    gl.uniform3f(U.uOff, 0, hop, 0);
    gl.uniform1f(U.uScale, HALF * DIE_SCALE);
    gl.uniform3f(U.uCam, eye[0], eye[1], eye[2]);
    gl.uniform1f(U.uAA, aa);
    gl.drawElements(gl.TRIANGLES, mesh.idx.length, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);
  }

  if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => { resize(); draw(); }).observe(canvas);
  window.addEventListener("resize", () => { resize(); draw(); });
  canvas.addEventListener("webglcontextlost", e => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => { build(); resize(); draw(); });
  resize(); draw();

  /* ---------- бросок ---------- */
  const easeOut = t => 1 - Math.pow(1 - t, 3.2);
  const tilt = qmul(qaxis([1, 0, 0], 0.38), qaxis([0, 1, 0], -0.3));
  let busy = false;

  function roll(value, ms = 1900, calm = false, gesture = null) {
    if (busy) return Promise.resolve();
    const face = FACES.find(f => f.v === value) || FACES[0];
    busy = true;

    // цель: нужная грань смотрит в камеру (с небольшим наклоном для объёма)
    const align = qfromUnit(face.n, camDir);
    const twist = qaxis(camDir, (Math.random() - 0.5) * 0.5);
    const qTarget = qnorm(qmul(tilt, qmul(twist, align)));

    // вращение стартует из ТЕКУЩЕЙ ориентации: дельта до цели + целые обороты вокруг её оси
    const qStart = quat.slice();
    let delta = qnorm(qmul(qTarget, qinv(qStart)));
    if (delta[3] < 0) delta = delta.map(x => -x);
    const half = Math.acos(clamp(delta[3], -1, 1));
    let axis = [delta[0], delta[1], delta[2]];
    if (Math.hypot(...axis) < 1e-6) axis = [Math.random() - 0.5, 1, Math.random() - 0.5];
    axis = norm3(axis);
    // Дополнительные полные обороты вокруг оси, заданной свайпом.
    // Два полных оборота сохраняют точную конечную ориентацию нужной грани.
    const swipeAxis = gesture
      ? norm3([gesture.y * 0.9, -gesture.x * 0.9, 0.42])
      : null;
    const swipeTurns = gesture && !calm ? 2 : 0;
    const turns = calm ? 0 : 3 + Math.floor(Math.random() * 2);
    const total = 2 * half + Math.PI * 2 * turns;
    const hopH = calm ? 0 : 0.55;

    const t0 = performance.now();
    return new Promise(resolve => {
      const tick = now => {
        const t = clamp((now - t0) / ms, 0, 1);
        const progress = easeOut(t);
        const baseRotation = qmul(qaxis(axis, total * progress), qStart);
        quat = swipeAxis
          ? qnorm(qmul(qaxis(swipeAxis, Math.PI * 2 * swipeTurns * progress), baseRotation))
          : qnorm(baseRotation);
        let y = 0;
        if (t < 0.5) { const u = t / 0.5; y = hopH * 4 * u * (1 - u); }
        else if (t < 0.78) { const u = (t - 0.5) / 0.28; y = hopH * 0.22 * 4 * u * (1 - u); }
        hop = y;
        draw();
        if (t < 1) requestAnimationFrame(tick);
        else { quat = qTarget; hop = 0; draw(); busy = false; resolve(); }
      };
      requestAnimationFrame(tick);
    });
  }

  return { roll, draw, get busy() { return busy; } };
}
