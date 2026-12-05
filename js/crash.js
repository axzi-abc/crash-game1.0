import { CrashEngine, Phase, MIN_BET_CENTS } from "./engine.js";
import { multiplierAt, payoutCents } from "./math.js";
import { mountChrome, BetControl, $, rand, sfx, toast, onLeave, wallet, fmt, icon, art } from "./ui-kit.js";

mountChrome();
$("#gIcon").innerHTML = art.crash();
$("#infoIc").innerHTML = icon.info;

const engine = new CrashEngine({ countdownMs: 7000, growthRate: 0.000075, random: rand });
const cv = $("#cv"), ctx = cv.getContext("2d");
const SKIN_KEY = "arcade-crash-skin";
let skin = "rocket";
try { skin = localStorage.getItem(SKIN_KEY) || "rocket"; } catch {}
$("#skin").value = skin;
$("#skin").addEventListener("change", (e) => { skin = e.target.value; try { localStorage.setItem(SKIN_KEY, skin); } catch {} });

/* ───── Ставка и автофункции ───── */
const bet = new BetControl($("#bet"), { min: 10, onChange: () => { updateSummary(); updateAction(); } });
const autoBet = $("#autoBet"), autoCash = $("#autoCash"), autoAt = $("#autoAt");
const autoTarget = () => Math.max(1.01, Math.min(1000, Number(String(autoAt.value).replace(",", ".")) || 2));
autoCash.addEventListener("change", () => { $("#autoRow").hidden = !autoCash.checked; updateSummary(); });
autoAt.addEventListener("input", updateSummary);
autoAt.addEventListener("change", () => { autoAt.value = autoTarget().toFixed(2); updateSummary(); });
autoBet.addEventListener("change", () => { if (autoBet.checked && engine.phase === Phase.COUNTDOWN) tryAutoBet(); });

function tryAutoBet() {
  if (!autoBet.checked || engine.bet || engine.phase !== Phase.COUNTDOWN) return;
  if (!engine.placeBet(bet.cents)) { autoBet.checked = false; toast("Автоставка остановлена: недостаточно монет", "bad"); }
}

/* ───── Состояние UI ───── */
const liveMult = () => {
  if (engine.phase === Phase.RUNNING) return Math.min(multiplierAt(performance.now() - engine.startedAt, engine.config.growthRate), engine.crashAt);
  if (engine.phase === Phase.CRASHED) return engine.crashAt;
  return 1;
};

function updateSummary() {
  const stake = engine.bet ? engine.bet.stake : bet.cents;
  $("#sumBet").textContent = fmt(stake) + " ₵";
  let win = "—";
  if (engine.bet && engine.phase === Phase.RUNNING && !engine.bet.cashedOut) win = fmt(payoutCents(engine.bet.stake, liveMult())) + " ₵";
  else if (engine.bet?.cashedOut) win = fmt(engine.bet.payout) + " ₵";
  else if (autoCash.checked) win = fmt(payoutCents(stake, autoTarget())) + " ₵";
  $("#sumWin").textContent = win;
  $("#sumWin").className = engine.bet?.cashedOut ? "green" : win !== "—" ? "gold" : "";
}

function setGo(html, { disabled = false, cash = false } = {}) {
  const b = $("#go");
  if (b.dataset.html !== html) { b.innerHTML = html; b.dataset.html = html; }
  b.disabled = disabled;
  b.classList.toggle("cash", cash);
  b.classList.toggle("two", html.includes("<small>"));
}

function updateAction() {
  const b = engine.bet;
  if (engine.phase === Phase.COUNTDOWN) {
    bet.lock(!!b);
    if (b) setGo("Отменить ставку<small>Ставка принята · ждём старт</small>");
    else setGo("Сделать ставку", { disabled: wallet.balance < MIN_BET_CENTS });
  } else if (engine.phase === Phase.RUNNING) {
    bet.lock(true);
    if (b && !b.cashedOut) setGo(`Забрать ${fmt(payoutCents(b.stake, liveMult()))} ₵<small>${liveMult().toFixed(2)}× · нажмите, чтобы зафиксировать</small>`, { cash: true });
    else if (b) setGo("Выигрыш зафиксирован", { disabled: true });
    else setGo("Раунд уже идёт", { disabled: true });
  } else {
    bet.lock(false);
    setGo(b?.cashedOut ? "Выигрыш зачислен" : "Раунд завершён", { disabled: true });
  }
}

function setStatus() {
  const el = $("#status");
  const run = engine.phase === Phase.RUNNING, bust = engine.phase === Phase.CRASHED;
  el.className = "pill" + (run ? " run" : bust ? " bad" : "");
  el.lastElementChild.textContent = run ? "Раунд идёт" : bust ? "Краш" : "Подготовка";
  $("#round").textContent = "Раунд #" + String(engine.round).padStart(3, "0");
}

function renderHistory(list) {
  const host = $("#history");
  host.innerHTML = list.length ? "" : '<span class="empty">Пока нет завершённых раундов</span>';
  list.forEach((r) => {
    const c = document.createElement("span");
    c.className = "chip " + (r.multiplier < 2 ? "low" : r.multiplier < 10 ? "mid" : "high");
    c.textContent = r.multiplier.toFixed(2) + "×";
    c.title = "Раунд #" + r.round;
    host.append(c);
  });
}

/* ───── События движка ───── */
engine.addEventListener("countdown", () => { setStatus(); tryAutoBet(); updateSummary(); updateAction(); parts.length = 0; shake = 0; $("#mult").className = "mult"; });
engine.addEventListener("start", () => { sfx.click(); setStatus(); updateAction(); });
engine.addEventListener("bet", () => { sfx.click(); updateSummary(); updateAction(); });
engine.addEventListener("cancel", () => { updateSummary(); updateAction(); });
engine.addEventListener("cashout", (e) => { sfx.win(); toast(`+${fmt(e.detail.payout - e.detail.bet.stake)} ₵ · ${e.detail.multiplier.toFixed(2)}×`, "good"); $("#mult").classList.add("won"); updateSummary(); updateAction(); });
engine.addEventListener("crash", (e) => {
  setStatus(); renderHistory(e.detail.history); explode(); sfx.boom();
  $("#mult").classList.remove("won"); $("#mult").classList.add("bust");
  if (e.detail.stake && !e.detail.won) toast("Ставка сгорела", "bad");
  updateSummary(); updateAction();
});
engine.addEventListener("tick", (e) => {
  autoCashCheck();
  if (e.detail.phase === Phase.COUNTDOWN) { updateAction(); }
});
engine.addEventListener("balance", () => updateAction());

function autoCashCheck() {
  if (autoCash.checked && engine.phase === Phase.RUNNING && engine.bet && !engine.bet.cashedOut && liveMult() >= autoTarget()) engine.cashOut();
}

$("#go").addEventListener("click", () => {
  if (engine.phase === Phase.RUNNING) engine.cashOut();
  else if (engine.phase === Phase.COUNTDOWN) { if (engine.bet) engine.cancelBet(); else if (!engine.placeBet(bet.cents)) toast("Недостаточно монет", "bad"); }
});

/* ───── Канвас: сцена, кривая, транспорт, частицы ───── */
let W = 0, H = 0, dpr = 1, scene = null, shake = 0;
const parts = [];

function resize() {
  const r = cv.getBoundingClientRect();
  if (!r.width || !r.height) return;
  dpr = Math.min(2.5, window.devicePixelRatio || 1);
  W = r.width; H = r.height;
  cv.width = Math.round(W * dpr);
  cv.height = Math.round(H * dpr);
  buildScene();
}
new ResizeObserver(resize).observe(cv);

function buildScene() {
  const pad = 90, h = H + pad;
  scene = document.createElement("canvas");
  scene.width = Math.round(W * dpr); scene.height = Math.round(h * dpr);
  const c = scene.getContext("2d");
  c.scale(dpr, dpr);
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#120d3a"); sky.addColorStop(0.5, "#5a2f94"); sky.addColorStop(0.82, "#d56a9a"); sky.addColorStop(1, "#ffa58a");
  c.fillStyle = sky; c.fillRect(0, 0, W, h);
  for (let i = 0; i < 70; i++) { c.globalAlpha = 0.25 + rand() * 0.6; c.fillStyle = "#fff"; c.beginPath(); c.arc(rand() * W, rand() * h * 0.55, 0.5 + rand() * 1.1, 0, 7); c.fill(); }
  c.globalAlpha = 1;
  const moon = c.createRadialGradient(W * 0.78, h * 0.2, 0, W * 0.78, h * 0.2, 60);
  moon.addColorStop(0, "#fff4cc"); moon.addColorStop(0.3, "#fff4cc66"); moon.addColorStop(1, "#fff4cc00");
  c.fillStyle = moon; c.fillRect(W * 0.78 - 60, h * 0.2 - 60, 120, 120);
  c.fillStyle = "#fff6d6"; c.beginPath(); c.arc(W * 0.78, h * 0.2, 13, 0, 7); c.fill();
  const ridge = (base, amp, step, color, snow) => {
    c.fillStyle = color; c.beginPath(); c.moveTo(0, h);
    const pts = [];
    for (let x = -step; x <= W + step; x += step) pts.push([x, base - amp * (0.35 + 0.65 * Math.abs(Math.sin(x * 0.043 + base)))]);
    pts.forEach(([x, y]) => c.lineTo(x, y)); c.lineTo(W + step, h); c.fill();
    if (snow) { c.fillStyle = "#ece8ff"; pts.forEach(([x, y], i) => { if (y < base - amp * 0.78) { c.beginPath(); c.moveTo(x, y); c.lineTo(x - 14, y + 16); c.lineTo(x - 5, y + 12); c.lineTo(x + 2, y + 18); c.lineTo(x + 14, y + 16); c.fill(); } }); }
  };
  ridge(h * 0.74, 120, 56, "#3a2a7c", true);
  ridge(h * 0.84, 90, 44, "#241a58", false);
  ridge(h * 0.93, 55, 38, "#150f38", false);
  c.fillStyle = "#0a0724";
  for (let x = 6; x < W; x += 20 + rand() * 18) { const th = 24 + rand() * 26, y = h - 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 7, y - th); c.lineTo(x + 14, y); c.fill(); }
}

// Координаты точки на кривой для t∈[0,1]. Всё в CSS-пикселях → круги остаются кругами.
const curvePoint = (t) => {
  const left = 26, right = W - 70, base = H - 34, top = 58;
  return [left + (right - left) * (1 - Math.pow(1 - t, 1.35)) * 0.96 + (right - left) * 0.04 * t, base - (base - top) * Math.pow(t, 0.82)];
};
const progress = (m) => Math.pow(Math.min(1, Math.log(Math.max(1, m)) / Math.log(25)), 0.62);

function drawVehicle(x, y, ang, t, running) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  if (skin === "rocket") {
    if (running) {
      const L = 22 + rand() * 14, g = ctx.createLinearGradient(-20, 0, -20 - L, 0);
      g.addColorStop(0, "#fff6c8"); g.addColorStop(0.4, "#ffb43a"); g.addColorStop(1, "rgba(255,80,30,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-19, -6); ctx.quadraticCurveTo(-19 - L, 0, -19, 6); ctx.fill();
    }
    ctx.fillStyle = "#d6304a"; ctx.beginPath(); ctx.moveTo(-14, -9); ctx.lineTo(-25, -21); ctx.lineTo(-2, -9); ctx.fill();
    ctx.fillStyle = "#a81c36"; ctx.beginPath(); ctx.moveTo(-14, 9); ctx.lineTo(-25, 21); ctx.lineTo(-2, 9); ctx.fill();
    const bg = ctx.createLinearGradient(0, -10, 0, 10); bg.addColorStop(0, "#fff"); bg.addColorStop(1, "#b9c0de");
    ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(-20, -9); ctx.lineTo(6, -9); ctx.quadraticCurveTo(28, -7, 35, 0); ctx.quadraticCurveTo(28, 7, 6, 9); ctx.lineTo(-20, 9); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#e23850"; ctx.beginPath(); ctx.moveTo(16, -8.2); ctx.quadraticCurveTo(29, -6.6, 35, 0); ctx.quadraticCurveTo(29, 6.6, 16, 8.2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#25345f"; ctx.strokeStyle = "#ffd989"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(2, 0, 5.2, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#9fc3ff"; ctx.beginPath(); ctx.arc(0.6, -1.3, 1.6, 0, 7); ctx.fill();
  } else if (skin === "comet") {
    const R = 11, L = 70;
    const tail = ctx.createLinearGradient(0, 0, -L, 0); tail.addColorStop(0, "rgba(255,210,120,.85)"); tail.addColorStop(1, "rgba(255,120,60,0)");
    ctx.fillStyle = tail; ctx.beginPath(); ctx.moveTo(0, -R * 0.92); ctx.quadraticCurveTo(-L * 0.6, -R * 0.5, -L, 0); ctx.quadraticCurveTo(-L * 0.6, R * 0.5, 0, R * 0.92); ctx.fill();
    for (let i = 0; i < 5; i++) { ctx.fillStyle = `rgba(255,230,160,${0.6 - i * 0.1})`; ctx.beginPath(); ctx.arc(-16 - i * 11 + Math.sin(t * 0.01 + i) * 2, Math.sin(t * 0.012 + i * 2) * 6, 2.6 - i * 0.3, 0, 7); ctx.fill(); }
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, R * 2.6); glow.addColorStop(0, "rgba(255,226,150,.65)"); glow.addColorStop(1, "rgba(255,226,150,0)");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, R * 2.6, 0, 7); ctx.fill();
    const g = ctx.createRadialGradient(-R * 0.35, -R * 0.4, 1, 0, 0, R); g.addColorStop(0, "#fffbe0"); g.addColorStop(0.5, "#ffc247"); g.addColorStop(1, "#e0731c");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.fill();
  } else {
    ctx.rotate(0.12);
    const g = ctx.createLinearGradient(0, -5, 0, 5); g.addColorStop(0, "#9a7bff"); g.addColorStop(1, "#5a2fd0");
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-30, 6); ctx.quadraticCurveTo(-34, 0, -26, -2); ctx.lineTo(24, -2); ctx.quadraticCurveTo(36, -3, 38, -9); ctx.quadraticCurveTo(38, 4, 24, 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ffe3a0"; ctx.fillRect(-12, -5, 6, 5); ctx.fillRect(8, -5, 6, 5);
    ctx.fillStyle = "#f4f2ff"; ctx.beginPath(); ctx.moveTo(-6, -4); ctx.quadraticCurveTo(-8, -20, 2, -24); ctx.quadraticCurveTo(12, -20, 9, -4); ctx.fill();
    ctx.fillStyle = "#ff4fa6"; ctx.beginPath(); ctx.moveTo(-1, -22); ctx.lineTo(14, -14); ctx.lineTo(10, -8); ctx.lineTo(-4, -14); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(3, -31, 7.5, 0, 7); ctx.fill();
    ctx.fillStyle = "#2a2160"; ctx.beginPath(); ctx.arc(6, -31, 4, 0, 7); ctx.fill();
    ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(7.2, -32, 1.2, 0, 7); ctx.fill();
  }
  ctx.restore();
}

function explode() {
  const m = engine.crashAt, [x, y] = curvePoint(progress(m));
  shake = 1;
  for (let i = 0; i < 46; i++) {
    const a = rand() * Math.PI * 2, v = 1 + rand() * 5;
    parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, r: 1.5 + rand() * 3.5, life: 1, hue: rand() < 0.5 ? "255,190,70" : "255,90,90" });
  }
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(48, now - last); last = now;
  if (!W) return;
  const m = liveMult(), t = progress(m), running = engine.phase === Phase.RUNNING, crashed = engine.phase === Phase.CRASHED;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const sx = shake > 0 ? (rand() - 0.5) * 9 * shake : 0, sy = shake > 0 ? (rand() - 0.5) * 9 * shake : 0;
  shake = Math.max(0, shake - dt / 450);
  ctx.save(); ctx.translate(sx, sy);
  const drop = running || crashed ? Math.min(80, Math.log(Math.max(1, m)) * 24) : 0;
  ctx.drawImage(scene, 0, -90 + drop * 0.9, W, H + 90);

  if (t > 0.001 || running) {
    const N = 64; ctx.beginPath();
    for (let i = 0; i <= N; i++) { const [x, y] = curvePoint((t * i) / N); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    const [ex, ey] = curvePoint(t);
    ctx.save(); ctx.lineTo(ex, H); ctx.lineTo(curvePoint(0)[0], H); ctx.closePath();
    const fill = ctx.createLinearGradient(0, ey, 0, H); fill.addColorStop(0, crashed ? "rgba(224,54,79,.32)" : "rgba(255,227,160,.28)"); fill.addColorStop(1, "rgba(255,227,160,0)");
    ctx.fillStyle = fill; ctx.fill(); ctx.restore();
    ctx.beginPath();
    for (let i = 0; i <= N; i++) { const [x, y] = curvePoint((t * i) / N); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.shadowColor = crashed ? "#e0364f" : "#f3b04c"; ctx.shadowBlur = 14;
    ctx.strokeStyle = crashed ? "#ff6b82" : "#ffe3a0"; ctx.lineWidth = 4; ctx.stroke();
    ctx.shadowBlur = 0;
    if (!crashed) {
      const [px, py] = curvePoint(Math.max(0, t - 0.012));
      drawVehicle(ex, ey, Math.atan2(ey - py, ex - px), now, running);
    }
  } else {
    const [bx, by] = curvePoint(0);
    drawVehicle(bx + 8, by - 6, -0.35, now, false);
  }

  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.vx *= 0.985; p.life -= dt / 900;
    if (p.life <= 0) { parts.splice(i, 1); continue; }
    ctx.fillStyle = `rgba(${p.hue},${p.life})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * p.life + 0.4, 0, 7); ctx.fill();
  }
  ctx.restore();

  $("#mult").innerHTML = m.toFixed(2) + "<span>×</span>";
  if (engine.phase === Phase.COUNTDOWN) {
    const left = Math.max(0, engine.deadline - performance.now());
    $("#msg").textContent = engine.bet ? `Ставка принята · старт через ${(left / 1000).toFixed(1)} с` : `Новый раунд через ${(left / 1000).toFixed(1)} с`;
    $("#cdBar").style.width = Math.max(0, Math.min(100, (1 - left / engine.config.countdownMs) * 100)) + "%";
  } else if (running) {
    $("#msg").textContent = engine.bet && !engine.bet.cashedOut ? "Заберите выигрыш вовремя" : "Раунд идёт";
    $("#cdBar").style.width = "100%";
    updateSummary(); updateAction();
  } else {
    $("#msg").textContent = engine.bet && !engine.bet.cashedOut ? `КРАШ на ${engine.crashAt.toFixed(2)}× · ставка сгорела` : `КРАШ на ${engine.crashAt.toFixed(2)}×`;
    $("#cdBar").style.width = "0%";
  }
}

onLeave(() => engine.dispose());
engine.start();
requestAnimationFrame(frame);
resize();
