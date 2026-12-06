import { loadServerBalance, playDiceOnServer } from "./game-account.js";
const $ = id => document.getElementById(id);
let balance = 0, rolling = false, balanceReady = false, die = null;
const stage = document.querySelector(".dice-stage");
const fmt = n => (n / 100).toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const bet = () => Math.max(10, Math.min(Math.floor(Number($("betInput").value) || 10), Math.floor(balance / 100)));
const reduceMotion = () => Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

// 3D-кубик: если WebGL2 недоступен, игра работает так же — результат показывается числом
import("./dice3d.js?v=3")
  .then(m => { die = m.createDie($("diceCanvas")); stage?.classList.add("is3d"); })
  .catch(error => { console.warn("DICE 3D:", error?.message || error); stage?.classList.add("flat"); });

function render() {
  $("balance").innerHTML = fmt(balance) + " <small>₵</small>";
  $("betInput").max = Math.floor(balance / 100);
  $("betInput").value = Math.min(Math.max(10, Math.floor(Number($("betInput").value) || 10)), Math.max(10, Math.floor(balance / 100)));
  $("rollButton").disabled = !balanceReady || rolling || balance < 1000 || bet() * 100 > balance;
}

async function refresh() {
  try {
    const data = await loadServerBalance();
    if (data === null) throw new Error("Откройте игру через Telegram-бота.");
    balance = data; balanceReady = true; render();
    $("diceMessage").textContent = "Баланс обновлён с сервера.";
  } catch (error) { $("diceMessage").textContent = error.message; }
}

function clearDiceEffects() {
  stage?.classList.remove("dice-charging", "dice-rolling", "dice-impact");
}

async function roll(gesture = null) {
  if (!balanceReady || rolling || bet() * 100 > balance || balance < 1000) return;
  rolling = true; clearDiceEffects(); stage?.classList.add("dice-charging"); if (gesture) stage?.classList.add("dice-swipe-roll"); render();
  $("diceOutcome").className = "dice-outcome";
  $("diceOutcome").textContent = "…";
  $("diceMessage").textContent = "Сервер рассчитывает результат…";
  try {
    const result = await playDiceOnServer(bet() * 100);
    // Свет арены усиливается на время вращения, затем расходится волна при остановке.
    stage?.classList.remove("dice-charging");
    stage?.classList.add("dice-rolling");
    if (die) await die.roll(result.roll, reduceMotion() ? 500 : 1900, reduceMotion(), gesture);
    stage?.classList.remove("dice-rolling");
    stage?.classList.add("dice-impact");
    window.setTimeout(() => stage?.classList.remove("dice-impact"), reduceMotion() ? 250 : 1050);
    balance = result.balanceCents;
    $("diceOutcome").className = "dice-outcome " + (result.win ? "win" : "lose");
    $("diceOutcome").textContent = String(result.roll);
    $("diceMessage").textContent = result.win
      ? "ВЫПЛАТА " + result.multiplier.toFixed(2) + "× · ЧИСТАЯ ПРИБЫЛЬ +" + fmt(result.payoutCents - result.stakeCents) + " ₵"
      : "НЕ ПОВЕЗЛО · −" + fmt(result.stakeCents) + " ₵";
  } catch (error) {
    clearDiceEffects();
    $("diceOutcome").className = "dice-outcome";
    $("diceOutcome").textContent = "—";
    $("diceMessage").textContent = error.message;
    try { const fresh = await loadServerBalance(); if (fresh !== null) balance = fresh; } catch {}
  } finally {
    stage?.classList.remove("dice-charging", "dice-rolling", "dice-swipe-roll");
    rolling = false; render();
  }
}


/* Свайп по кубику: направление жеста задаёт направление вращения, а кольца повторяют его путь. */
const diceVisual = $("diceVisual");
let activeSwipe = null;
let lastWavePoint = null;
function addSwipeWave(x, y, angle) {
  const ring = document.createElement("i");
  ring.className = "dice-swipe-ring";
  ring.style.left = x + "px";
  ring.style.top = y + "px";
  ring.style.setProperty("--wave-angle", angle + "deg");
  swipeLayer.appendChild(ring);
  ring.addEventListener("animationend", () => ring.remove(), { once: true });
}
const swipeLayer = document.createElement("div");
swipeLayer.className = "dice-swipe-layer";
swipeLayer.setAttribute("aria-hidden", "true");
diceVisual?.appendChild(swipeLayer);
diceVisual?.addEventListener("pointerdown", event => {
  if (rolling || !balanceReady || event.button > 0) return;
  const rect = diceVisual.getBoundingClientRect();
  activeSwipe = { id: event.pointerId, x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY, rect };
  lastWavePoint = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  diceVisual.setPointerCapture?.(event.pointerId);
  diceVisual.classList.add("is-swiping");
  stage?.classList.add("dice-swipe-active");
  event.preventDefault();
});
diceVisual?.addEventListener("pointermove", event => {
  if (!activeSwipe || event.pointerId !== activeSwipe.id) return;
  const dx = event.clientX - activeSwipe.lastX;
  const dy = event.clientY - activeSwipe.lastY;
  const distance = Math.hypot(dx, dy);
  if (distance < 18) return;
  const steps = Math.max(1, Math.floor(distance / 18));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const px = activeSwipe.lastX + dx * t - activeSwipe.rect.left;
    const py = activeSwipe.lastY + dy * t - activeSwipe.rect.top;
    addSwipeWave(px, py, Math.atan2(dy, dx) * 180 / Math.PI);
  }
  activeSwipe.lastX = event.clientX;
  activeSwipe.lastY = event.clientY;
  event.preventDefault();
});
function finishSwipe(event, cancelled = false) {
  if (!activeSwipe || (event && event.pointerId !== activeSwipe.id)) return;
  const swipe = activeSwipe;
  activeSwipe = null;
  diceVisual?.classList.remove("is-swiping");
  stage?.classList.remove("dice-swipe-active");
  if (cancelled) return;
  const dx = (event?.clientX ?? swipe.lastX) - swipe.x;
  const dy = (event?.clientY ?? swipe.lastY) - swipe.y;
  if (Math.hypot(dx, dy) >= 42) {
    const length = Math.hypot(dx, dy) || 1;
    roll({ x: dx / length, y: dy / length });
  }
}
diceVisual?.addEventListener("pointerup", event => finishSwipe(event));
diceVisual?.addEventListener("pointercancel", event => finishSwipe(event, true));
\n$("rollButton").addEventListener("click", roll);
$("betInput").addEventListener("change", render);
$("minusBet").addEventListener("click", () => { $("betInput").value = Math.max(10, bet() - 10); render(); });
$("plusBet").addEventListener("click", () => { $("betInput").value = Math.min(Math.floor(balance / 100), bet() + 10); render(); });
document.querySelectorAll("[data-add]").forEach(b => b.addEventListener("click", () => { $("betInput").value = Math.max(10, Math.min(Math.floor(balance / 100), bet() + Number(b.dataset.add))); render(); }));
$("maxBet").addEventListener("click", () => { $("betInput").value = Math.floor(balance / 100); render(); });
render();
refresh();
