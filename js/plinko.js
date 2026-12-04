import { mountChrome, BetControl, $, $$, rand, sfx, toast, wallet, fmt, icon, art, onLeave, fmtMult } from "./ui-kit.js";
import { plinkoTable } from "./tables.js";

mountChrome();
$("#gIcon").innerHTML = art.plinko();
$("#infoIc").innerHTML = icon.info;

const cv = $("#cv"), ctx = cv.getContext("2d");
const TAU = Math.PI * 2, MAX_BALLS = 14;
let rows = 16, risk = "medium", table = plinkoTable(rows, risk);
let W = 0, H = 0, dpr = 1, L = null, pegLayer = null;
const balls = [], flashes = new Map(), hist = [];
let autoTimer = 0;

const bet = new BetControl($("#bet"), { onChange: sync });

/* ───── Геометрия поля: все размеры считаются из одного шага dx, шарики и колышки — настоящие круги ───── */
function layout() {
  const m = Math.max(8, W * 0.03), top = 34, slotH = Math.max(26, W * 0.075), bottom = 10;
  const dx = (W - 2 * m) / (rows + 1);
  const y0 = top;
  const avail = H - top - slotH - bottom - 14;
  const dy = Math.min(dx * 0.92, avail / rows);
  const pr = Math.max(2.2, Math.min(5, dx * 0.085));        // радиус колышка
  const br = Math.max(3.2, Math.min(11, Math.min(dx * 0.3, dy * 0.32))); // радиус шарика: заведомо меньше просвета между колышками
  const cx = W / 2;
  const slotTop = y0 + (rows - 1) * dy + dy * 0.82;
  return { m, top, slotH, dx, dy, y0, pr, br, cx, slotTop, rho: pr + br };
}
const pegXY = (r, j) => [L.cx + (j - r / 2) * L.dx, L.y0 + r * L.dy];
const slotX = (k) => L.cx + (k - rows / 2) * L.dx;

function resize() {
  const r = cv.getBoundingClientRect(); if (!r.width) return;
  dpr = Math.min(2.5, window.devicePixelRatio || 1);
  W = r.width; H = r.height;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  L = layout(); buildPegs();
}
new ResizeObserver(resize).observe(cv);

function buildPegs() {
  pegLayer = document.createElement("canvas"); pegLayer.width = Math.round(W * dpr); pegLayer.height = Math.round(H * dpr);
  const c = pegLayer.getContext("2d"); c.scale(dpr, dpr);
  for (let r = 0; r < rows; r++) for (let j = 0; j <= r; j++) {
    const [x, y] = pegXY(r, j);
    const g = c.createRadialGradient(x, y, 0, x, y, L.pr * 3.4); g.addColorStop(0, "rgba(255,255,255,.22)"); g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g; c.beginPath(); c.arc(x, y, L.pr * 3.4, 0, TAU); c.fill();
    const p = c.createRadialGradient(x - L.pr * 0.35, y - L.pr * 0.4, 0.3, x, y, L.pr); p.addColorStop(0, "#fff"); p.addColorStop(1, "#b9b3e0");
    c.fillStyle = p; c.beginPath(); c.arc(x, y, L.pr, 0, TAU); c.fill();
  }
}

/* ───── Слоты ───── */
const slotColor = (m) => (m >= 10 ? ["#ff5a78", "#c01f48"] : m >= 3 ? ["#ff8a4a", "#d2531c"] : m >= 1.5 ? ["#ffb84a", "#d98a1c"] : m >= 1 ? ["#ffe07a", "#e0aa2a"] : ["#a98bff", "#6a44d4"]);
function drawSlots(now) {
  const w = L.dx * 0.9, fs = Math.max(7, Math.min(12.5, L.dx * 0.36));
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `800 ${fs}px system-ui,sans-serif`;
  for (let k = 0; k <= rows; k++) {
    const fl = flashes.get(k) || 0, bump = fl * 5, x = slotX(k) - w / 2, y = L.slotTop + bump, h = L.slotH;
    const [a, b] = slotColor(table[k]);
    const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, a); g.addColorStop(1, b);
    ctx.save();
    if (fl > 0) { ctx.shadowColor = a; ctx.shadowBlur = 16 * fl; }
    ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.min(8, w * 0.28)); ctx.fill();
    ctx.restore();
    ctx.fillStyle = "rgba(255,255,255,.28)"; ctx.beginPath(); ctx.roundRect(x + 1.5, y + 1.5, w - 3, h * 0.34, Math.min(6, w * 0.22)); ctx.fill();
    ctx.fillStyle = table[k] >= 1 ? "#2a1604" : "#fff"; ctx.fillText(fmtMult(table[k]), slotX(k), y + h / 2 + 0.5);
    if (fl > 0) flashes.set(k, Math.max(0, fl - 0.04));
  }
}

/* ───── Шарики ───── */
// Путь шара определяется заранее (честный бином), анимация лишь следует ему.
function makePath() {
  const dirs = Array.from({ length: rows }, () => (rand() < 0.5 ? 0 : 1));
  const way = []; let j = 0;
  for (let r = 0; r < rows; r++) { way.push(j); j += dirs[r]; }
  return { dirs, way, slot: j };
}
const contact = (r, j) => { const [x, y] = pegXY(r, j); return [x, y - L.rho]; };

function segmentPoint(ball, t) {
  const [x0, y0] = ball.p0, [x1, y1] = ball.p1;
  let x = x0 + (x1 - x0) * (t * (2 - t) * 0.35 + t * 0.65);
  let y = y0 + (y1 - y0) * t * t - Math.abs(y1 - y0) * 0.42 * 4 * t * (1 - t) * (ball.kick ? 1 : 0.2);
  // запрет перекрытия колышков: шарик скользит по окружности радиуса pr+br
  const r = ball.row;
  for (let rr = Math.max(0, r - 1); rr <= Math.min(rows - 1, r + 1); rr++) {
    for (let j = 0; j <= rr; j++) {
      const [px, py] = pegXY(rr, j), dxp = x - px, dyp = y - py, d = Math.hypot(dxp, dyp);
      if (d < L.rho - 0.01 && d > 0.0001) { x = px + (dxp / d) * L.rho; y = py + (dyp / d) * L.rho; }
    }
  }
  return [x, y];
}

function nextSegment(ball) {
  const r = ball.row;
  if (r === -1) { ball.p0 = [L.cx, L.y0 - L.dy * 0.9]; ball.p1 = contact(0, 0); ball.dur = 230; ball.kick = false; return; }
  if (r < rows) {
    const j = ball.path.way[r], d = ball.path.dirs[r];
    ball.p0 = contact(r, j);
    if (r + 1 < rows) { ball.p1 = contact(r + 1, j + d); ball.dur = 215 + rand() * 40; }
    else { ball.p1 = [slotX(ball.path.slot), L.slotTop - L.br * 0.15]; ball.dur = 230; }
    ball.kick = true;
  }
}

function drop() {
  if (!L || balls.length >= MAX_BALLS) return false;
  const stake = bet.cents;
  if (!wallet.spend(stake)) { toast("Недостаточно монет", "bad"); stopAuto(); return false; }
  const path = makePath(), mult = table[path.slot];
  const ball = { stake, path, mult, pay: Math.floor(stake * mult), row: -1, t0: performance.now(), x: L.cx, y: L.y0, done: false, risk, rows };
  nextSegment(ball); balls.push(ball); lockCtl(); sync(); sfx.click();
  return true;
}

function settle(ball) {
  if (ball.done) return; ball.done = true;
  if (ball.pay) wallet.add(ball.pay);
  wallet.record({ game: "Плинко", stake: ball.stake, payout: ball.pay, mult: ball.mult, note: `${ball.rows} рядов · ${ball.risk === "low" ? "низкий" : ball.risk === "medium" ? "средний" : "высокий"} риск` });
}
function land(ball) {
  settle(ball);
  flashes.set(ball.path.slot, 1);
  hist.unshift(ball.mult); hist.length = Math.min(hist.length, 14);
  $("#history").innerHTML = hist.map((m) => `<span class="chip ${m < 1 ? "low" : m < 3 ? "mid" : "high"}">${fmtMult(m)}×</span>`).join("");
  ball.mult >= 1 ? sfx.win() : sfx.tick();
  if (ball.mult >= 5) toast(`${fmtMult(ball.mult)}× · +${fmt(ball.pay - ball.stake)} ₵`, "good");
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!L) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  // «стартовая воронка»
  ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.beginPath(); ctx.roundRect(L.cx - L.dx * 0.6, 8, L.dx * 1.2, 7, 4); ctx.fill();
  ctx.drawImage(pegLayer, 0, 0, W, H);
  drawSlots(now);
  for (let i = balls.length - 1; i >= 0; i--) {
    const b = balls[i];
    let t = (now - b.t0) / b.dur;
    while (t >= 1 && !b.done) {
      b.t0 += b.dur; b.row++;
      if (b.row >= rows + 0 && b.row > rows - 1 + 1) break;
      if (b.row > rows - 1) { land(b); break; }
      nextSegment(b); t = (now - b.t0) / b.dur;
    }
    if (b.done) { balls.splice(i, 1); if (!balls.length) { lockCtl(); sync(); } continue; }
    [b.x, b.y] = segmentPoint(b, Math.min(1, Math.max(0, t)));
    drawBall(b);
  }
}
function drawBall(b) {
  const r = L.br;
  ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.beginPath(); ctx.arc(b.x + 1.2, b.y + 2, r, 0, TAU); ctx.fill();
  const glow = ctx.createRadialGradient(b.x, b.y, r * 0.5, b.x, b.y, r * 2.2); glow.addColorStop(0, "rgba(255,90,220,.35)"); glow.addColorStop(1, "rgba(255,90,220,0)");
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(b.x, b.y, r * 2.2, 0, TAU); ctx.fill();
  const g = ctx.createRadialGradient(b.x - r * 0.35, b.y - r * 0.4, r * 0.1, b.x, b.y, r);
  g.addColorStop(0, "#ffd0f4"); g.addColorStop(0.45, "#f253d6"); g.addColorStop(1, "#8a1c9e");
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, TAU); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.8)"; ctx.beginPath(); ctx.arc(b.x - r * 0.33, b.y - r * 0.38, r * 0.24, 0, TAU); ctx.fill();
}

/* ───── Управление ───── */
function lockCtl() {
  const busy = balls.length > 0;
  $$("#rows button").forEach((b) => (b.disabled = busy));
  $("#risk").disabled = busy;
}
function sync() {
  const max = Math.max(...table);
  $("#sumBet").textContent = fmt(bet.cents) + " ₵";
  $("#sumMax").textContent = fmtMult(max) + "× · " + fmt(Math.floor(bet.cents * max)) + " ₵";
  $("#sumBalls").textContent = balls.length;
  $("#go").disabled = wallet.balance < 1000 || balls.length >= MAX_BALLS;
}
function rebuild() { table = plinkoTable(rows, risk); if (W) { L = layout(); buildPegs(); } sync(); }
$("#rows").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b || b.disabled) return; rows = Number(b.dataset.n); $$("#rows button").forEach((x) => x.classList.toggle("on", x === b)); sfx.click(); rebuild(); });
$("#risk").addEventListener("change", (e) => { risk = e.target.value; rebuild(); });
$("#go").addEventListener("click", drop);
function stopAuto() { clearInterval(autoTimer); autoTimer = 0; $("#auto").checked = false; }
$("#auto").addEventListener("change", (e) => { clearInterval(autoTimer); if (e.target.checked) { drop(); autoTimer = setInterval(drop, 800); } });
wallet.on(sync);
onLeave(() => balls.forEach(settle));

requestAnimationFrame(frame);
resize();
sync();
