import { loadServerBalance, playDiceOnServer } from "./game-account.js";
const $ = id => document.getElementById(id);
const MAX_STAKE = 10000000;
let balance = 0, rolling = false, balanceReady = false, die = null;
const stage = document.querySelector(".dice-stage");
const fmt = n => (n / 100).toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const bet = () => Math.max(10, Math.min(MAX_STAKE, Math.floor(Number($("betInput").value) || 10), Math.floor(balance / 100)));
const reduceMotion = () => Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

// 3D-кубик: если WebGL2 недоступен, игра работает так же — результат показывается числом
import("./dice3d.js?v=3")
  .then(m => { die = m.createDie($("diceCanvas")); stage?.classList.add("is3d"); })
  .catch(error => { console.warn("DICE 3D:", error?.message || error); stage?.classList.add("flat"); });

function render() {
  $("balance").innerHTML = fmt(balance) + " <small>₵</small>";
  $("betInput").max = Math.min(MAX_STAKE, Math.floor(balance / 100));
  $("betInput").value = Math.min(Math.max(10, Math.floor(Number($("betInput").value) || 10)), Math.max(10, Math.min(MAX_STAKE, Math.floor(balance / 100))));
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

async function roll() {
  if (!balanceReady || rolling || bet() * 100 > balance || balance < 1000) return;
  rolling = true; clearDiceEffects(); stage?.classList.add("dice-charging"); render();
  $("diceOutcome").className = "dice-outcome";
  $("diceOutcome").textContent = "…";
  $("diceMessage").textContent = "Сервер рассчитывает результат…";
  try {
    const result = await playDiceOnServer(bet() * 100);
    // Свет арены усиливается на время вращения, затем расходится волна при остановке.
    stage?.classList.remove("dice-charging");
    stage?.classList.add("dice-rolling");
    if (die) await die.roll(result.roll, reduceMotion() ? 500 : 1900, reduceMotion());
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
    stage?.classList.remove("dice-charging", "dice-rolling");
    rolling = false; render();
  }
}


$("rollButton").addEventListener("click", roll);
$("betInput").addEventListener("change", render);
$("minusBet").addEventListener("click", () => { $("betInput").value = Math.max(10, bet() - 10); render(); });
$("plusBet").addEventListener("click", () => { $("betInput").value = Math.min(MAX_STAKE, Math.floor(balance / 100), bet() + 10); render(); });
document.querySelectorAll("[data-add]").forEach(b => b.addEventListener("click", () => { $("betInput").value = Math.max(10, Math.min(MAX_STAKE, Math.floor(balance / 100), bet() + Number(b.dataset.add))); render(); }));
$("maxBet").addEventListener("click", () => { $("betInput").value = Math.min(MAX_STAKE, Math.floor(balance / 100)); render(); });
render();
refresh();
