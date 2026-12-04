import { mountChrome, BetControl, $, $$, rand, sfx, toast, wallet, fmt, icon, art, onLeave } from "./ui-kit.js";
import { WHEEL, colorOf, ROULETTE_BETS } from "./tables.js";

mountChrome();
$("#gIcon").innerHTML = art.roulette();
$("#infoIc").innerHTML = icon.info;

const N = WHEEL.length, STEP = (Math.PI * 2) / N, TAU = Math.PI * 2;
const cv = $("#cv"), ctx = cv.getContext("2d");
let S = 0, dpr = 1, rot = 0, lastIdx = null, spin = null, wheelLayer = null;

/* ───── Ставки ───── */
const selected = new Set();
const bet = new BetControl($("#bet"), { onChange: sync });
const byId = Object.fromEntries(ROULETTE_BETS.map((b) => [b.id, b]));
const fm = (m) => m.toFixed(2) + "×";
const mk = (id, cls, sm) => { const b = byId[id]; return `<button class="bet-btn ${cls}${sm ? " sm" : ""}" data-id="${id}">${b.label}<small>${fm(b.mult)}</small></button>`; };
$("#bets").innerHTML =
  `<div class="r1">${mk("red", "red")}${mk("black", "black")}${mk("zero", "green")}</div>` +
  `<div class="r2">${["even", "odd", "low", "high"].map((i) => mk(i, "", true)).join("")}</div>` +
  `<div class="r3">${["d1", "d2", "d3"].map((i) => mk(i, "", true)).join("")}</div>`;
$("#bets").addEventListener("click", (e) => {
  const b = e.target.closest(".bet-btn"); if (!b || spin) return;
  sfx.click(); b.classList.toggle("on"); selected.has(b.dataset.id) ? selected.delete(b.dataset.id) : selected.add(b.dataset.id); sync();
});

function total() { return selected.size * bet.cents; }
function sync() {
  $("#sumCount").textContent = selected.size;
  $("#sumBet").textContent = fmt(total()) + " ₵";
  $("#go").disabled = !!spin || !selected.size || total() > wallet.balance;
}
wallet.on(sync);

/* ───── Колесо (канвас) ───── */
function resize() {
  const r = cv.getBoundingClientRect(); if (!r.width) return;
  dpr = Math.min(2.5, window.devicePixelRatio || 1);
  S = r.width;
  cv.width = Math.round(S * dpr); cv.height = Math.round(r.height * dpr);
  buildWheel();
}
new ResizeObserver(resize).observe(cv);

const col = { red: ["#c4182f", "#7d0f1f"], black: ["#1b1c27", "#0b0c13"], green: ["#1e9a62", "#0e5a38"] };
const geo = () => ({ cx: S / 2, cy: S * 0.5 + S * 0.01, R: S * 0.455, r1: S * 0.315, r2: S * 0.425, hub: S * 0.14, ball: Math.max(5, S * 0.019) });

function buildWheel() {
  const g = geo(), c = (wheelLayer = document.createElement("canvas")).getContext("2d");
  wheelLayer.width = wheelLayer.height = Math.round(S * dpr);
  c.scale(dpr, dpr); c.translate(S / 2, S / 2);
  const rim = c.createLinearGradient(-g.R, -g.R, g.R, g.R); rim.addColorStop(0, "#fff0b8"); rim.addColorStop(0.5, "#e1a23c"); rim.addColorStop(1, "#8a5512");
  c.fillStyle = rim; c.beginPath(); c.arc(0, 0, g.R + S * 0.028, 0, TAU); c.fill();
  c.fillStyle = "#2a1408"; c.beginPath(); c.arc(0, 0, g.R, 0, TAU); c.fill();
  for (let i = 0; i < N; i++) {
    const a0 = i * STEP - STEP / 2 - Math.PI / 2, a1 = a0 + STEP, k = col[colorOf(WHEEL[i])];
    const grad = c.createRadialGradient(0, 0, g.r1, 0, 0, g.r2); grad.addColorStop(0, k[1]); grad.addColorStop(1, k[0]);
    c.fillStyle = grad; c.beginPath(); c.arc(0, 0, g.r2, a0, a1); c.arc(0, 0, g.r1, a1, a0, true); c.closePath(); c.fill();
    c.strokeStyle = "#e5b050"; c.lineWidth = 1.1; c.beginPath(); c.moveTo(Math.cos(a0) * g.r1, Math.sin(a0) * g.r1); c.lineTo(Math.cos(a0) * g.r2, Math.sin(a0) * g.r2); c.stroke();
    c.save(); c.rotate(i * STEP); c.translate(0, -(g.r2 - S * 0.034)); c.fillStyle = "#fff"; c.font = `700 ${Math.max(8, S * 0.03)}px system-ui,sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(WHEEL[i], 0, 0); c.restore();
  }
  c.strokeStyle = "#f0c060"; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, g.r2, 0, TAU); c.stroke(); c.beginPath(); c.arc(0, 0, g.r1, 0, TAU); c.stroke();
  // внутренний диск со «спицами»
  for (let i = 0; i < N; i++) {
    const a0 = i * STEP - STEP / 2 - Math.PI / 2;
    c.fillStyle = i % 2 ? "#a8182f" : "#12131c"; c.beginPath(); c.arc(0, 0, g.r1 - 2, a0, a0 + STEP); c.arc(0, 0, g.hub, a0 + STEP, a0, true); c.closePath(); c.fill();
  }
  const sh = c.createRadialGradient(0, 0, g.hub, 0, 0, g.r1); sh.addColorStop(0, "rgba(0,0,0,.55)"); sh.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = sh; c.beginPath(); c.arc(0, 0, g.r1 - 2, 0, TAU); c.moveTo(g.hub, 0); c.arc(0, 0, g.hub, 0, TAU, true); c.fill("evenodd");
  const hubG = c.createRadialGradient(-g.hub * 0.3, -g.hub * 0.4, 2, 0, 0, g.hub * 1.1); hubG.addColorStop(0, "#fff0b8"); hubG.addColorStop(0.6, "#e1a23c"); hubG.addColorStop(1, "#8a5512");
  c.fillStyle = hubG; c.beginPath(); c.arc(0, 0, g.hub, 0, TAU); c.fill();
  c.fillStyle = "#1a0f06"; c.beginPath(); c.arc(0, 0, g.hub * 0.72, 0, TAU); c.fill();
  c.fillStyle = hubG; const u = g.hub / 40; c.beginPath();
  c.moveTo(-18 * u, 10 * u); c.lineTo(-22 * u, -10 * u); c.lineTo(-10 * u, -2 * u); c.lineTo(0, -16 * u); c.lineTo(10 * u, -2 * u); c.lineTo(22 * u, -10 * u); c.lineTo(18 * u, 10 * u); c.closePath(); c.fill();
}

const ease = (t) => 1 - Math.pow(1 - t, 3);
const pocketAngle = (i) => i * STEP - Math.PI / 2;

function draw(now) {
  requestAnimationFrame(draw);
  if (!S || !wheelLayer) return;
  const g = geo();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, S, cv.getBoundingClientRect().height);
  let ballA = null, ballR = (g.r1 + g.r2) / 2;
  if (spin) {
    const t = Math.min(1, (now - spin.t0) / spin.dur), e = ease(t);
    rot = spin.rot0 + (spin.rot1 - spin.rot0) * e;
    const orbit = -spin.turns * TAU * (1 - ease(Math.min(1, t * 1.04)));
    ballA = -Math.PI / 2 + orbit;
    const fall = Math.min(1, Math.max(0, (t - 0.62) / 0.38));
    const outer = g.r2 + g.ball * 1.15, inner = (g.r1 + g.r2) / 2;
    ballR = outer + (inner - outer) * (fall * fall * (3 - 2 * fall)) + Math.sin(fall * Math.PI * 3) * (1 - fall) * g.ball * 1.4;
    if (t >= 1) finish();
  } else {
    rot += 0.0016;
    if (lastIdx !== null) { ballA = pocketAngle(lastIdx) + rot; ballR = (g.r1 + g.r2) / 2; }
  }
  // колесо
  ctx.save(); ctx.translate(g.cx, g.cy); ctx.rotate(rot); ctx.drawImage(wheelLayer, -S / 2, -S / 2, S, S); ctx.restore();
  // блик
  ctx.save(); ctx.translate(g.cx, g.cy); const gl = ctx.createLinearGradient(-g.R, -g.R, g.R, g.R); gl.addColorStop(0, "rgba(255,255,255,.12)"); gl.addColorStop(0.5, "rgba(255,255,255,0)"); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, g.r2, 0, TAU); ctx.fill(); ctx.restore();
  // шарик — всегда идеальный круг
  if (ballA !== null) {
    const bx = g.cx + Math.cos(ballA) * ballR, by = g.cy + Math.sin(ballA) * ballR;
    ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.beginPath(); ctx.arc(bx + 1.5, by + 2, g.ball, 0, TAU); ctx.fill();
    const bg = ctx.createRadialGradient(bx - g.ball * 0.35, by - g.ball * 0.4, 0.5, bx, by, g.ball);
    bg.addColorStop(0, "#fff"); bg.addColorStop(0.6, "#dfe3f2"); bg.addColorStop(1, "#8c93ad");
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(bx, by, g.ball, 0, TAU); ctx.fill();
  }
  // указатель
  const px = g.cx, py = g.cy - g.R - S * 0.028, pw = S * 0.032;
  ctx.fillStyle = "#f6c35a"; ctx.strokeStyle = "#8a5512"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(px - pw, py - pw * 0.9); ctx.lineTo(px + pw, py - pw * 0.9); ctx.lineTo(px, py + pw * 1.1); ctx.closePath(); ctx.fill(); ctx.stroke();
}

/* ───── Игровой цикл ───── */
const history = [];
function start() {
  if (spin || !selected.size || !wallet.canSpend(total())) return;
  const stake = bet.cents, ids = [...selected], all = stake * ids.length;
  if (!wallet.spend(all)) return;
  const idx = Math.floor(rand() * N), num = WHEEL[idx];
  let pay = 0; const wins = [];
  ids.forEach((id) => { const b = byId[id]; if (b.test(num)) { pay += stake * b.mult; wins.push(b.label); } });
  const fast = $("#mode").value === "fast";
  const rot0 = rot % TAU;
  let delta = (((-idx * STEP - rot0) % TAU) + TAU) % TAU;
  const turns = fast ? 3 : 5;
  spin = { idx, num, stake, all, pay, wins, ids, done: false, rot0, rot1: rot0 + turns * TAU + delta, turns: fast ? 4 : 7, t0: performance.now(), dur: fast ? 2800 : 5600 };
  lastIdx = null;
  $("#out").innerHTML = '<div class="res">Колесо вращается…</div>';
  bet.lock(true); $$(".bet-btn").forEach((b) => (b.disabled = true)); sync();
  let k = 0; spin.tickTimer = setInterval(() => { if (k++ < (fast ? 14 : 30)) sfx.tick(); }, fast ? 160 : 170);
}
function finish() {
  const s = spin; if (!s || s.done) return; s.done = true; clearInterval(s.tickTimer);
  rot = s.rot1; lastIdx = s.idx;
  if (s.pay) wallet.add(s.pay);
  wallet.record({ game: "Рулетка", stake: s.all, payout: s.pay, mult: s.pay ? s.pay / s.all : 0, note: `${s.num} · ${colorOf(s.num) === "red" ? "красное" : colorOf(s.num) === "black" ? "чёрное" : "зеро"}` });
  const c = colorOf(s.num), name = c === "red" ? "КРАСНОЕ" : c === "black" ? "ЧЁРНОЕ" : "ZERO";
  const win = s.pay > 0, net = s.pay - s.all;
  $("#out").innerHTML = `<div class="big ${c}">${s.num}<i>·</i><em>${name}</em></div><div class="res ${win ? "win" : "lose"}">${win ? `ПОБЕДА · ВЫПЛАТА ${fmt(s.pay)} ₵` : `НЕ ПОВЕЗЛО · −${fmt(s.all)} ₵`}</div>`;
  win ? sfx.win() : sfx.lose();
  if (win) toast(`+${fmt(net)} ₵`, net > 0 ? "good" : "");
  history.unshift(s.num); history.length = Math.min(history.length, 16);
  $("#history").innerHTML = history.map((n) => `<span class="chip dot ${colorOf(n)}">${n}</span>`).join("");
  spin = null; bet.lock(false); $$(".bet-btn").forEach((b) => (b.disabled = false)); sync();
}
onLeave(() => { if (spin && !spin.done) { spin.done = true; if (spin.pay) wallet.add(spin.pay); wallet.record({ game: "Рулетка", stake: spin.all, payout: spin.pay, mult: spin.pay ? spin.pay / spin.all : 0, note: String(spin.num) }); } });
$("#go").addEventListener("click", start);
requestAnimationFrame(draw);
resize();
sync();
