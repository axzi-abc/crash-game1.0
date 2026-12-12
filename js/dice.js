import { loadServerBalance, playDiceOnServer } from "./game-account.js?v=288";
const $ = id => document.getElementById(id);
const MAX_STAKE = 10000000;
let balance = 0, rolling = false, balanceReady = false, die = null;
let autoRunning = false, autoStopRequested = false, autoCompleted = 0, autoTarget = 0;
const stage = document.querySelector(".dice-stage");
const fmt = n => (n / 100).toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const bet = () => Math.max(10, Math.min(MAX_STAKE, Math.floor(Number($("betInput").value) || 10), Math.floor(balance / 100)));
const wait = ms => new Promise(resolve => window.setTimeout(resolve, ms));
const reduceMotion = () => Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

// 3D-кубик: если WebGL2 недоступен, игра работает так же — результат показывается числом.
import("./dice3d.js?v=3")
  .then(m => { die = m.createDie($("diceCanvas")); stage?.classList.add("is3d"); })
  .catch(error => { console.warn("DICE 3D:", error?.message || error); stage?.classList.add("flat"); });

function render() {
  $("balance").innerHTML = fmt(balance) + " <small>₵</small>";
  $("betInput").max = Math.min(MAX_STAKE, Math.floor(balance / 100));
  $("betInput").value = Math.min(
    Math.max(10, Math.floor(Number($("betInput").value) || 10)),
    Math.max(10, Math.min(MAX_STAKE, Math.floor(balance / 100)))
  );

  $("rollButton").disabled = !balanceReady || rolling || autoRunning || balance < 1000 || bet() * 100 > balance;
  $("rollButton").textContent = rolling
    ? "КУБИК БРОСАЕТСЯ…"
    : autoRunning ? "АВТОСТАВКА ВЫПОЛНЯЕТСЯ…" : "БРОСИТЬ КУБИК";

  const autoButton = $("autoDiceButton");
  autoButton.textContent = autoRunning ? "ОСТАНОВИТЬ" : "ЗАПУСТИТЬ АВТОСТАВКУ";
  autoButton.classList.toggle("active", autoRunning);
  autoButton.disabled = !balanceReady || (!autoRunning && (rolling || balance < 1000 || bet() * 100 > balance));
  $("autoDiceCountValue").textContent = $("autoDiceCount").value;
  $("autoDiceCount").disabled = rolling || autoRunning;

  const locked = rolling || autoRunning;
  $("betInput").disabled = locked;
  ["minusBet", "plusBet", "maxBet"].forEach(id => { $(id).disabled = locked; });
  document.querySelectorAll(".dice-panel [data-add]").forEach(button => { button.disabled = locked; });
}

async function refresh() {
  try {
    const data = await loadServerBalance();
    if (data === null) throw new Error("Откройте игру через Telegram-бота.");
    balance = data; balanceReady = true; render();
    $("diceMessage").textContent = "Баланс обновлён с сервера.";
  } catch (error) {
    $("diceMessage").textContent = error.message;
    render();
  }
}

function clearDiceEffects() {
  stage?.classList.remove("dice-charging", "dice-rolling", "dice-impact");
}

async function roll(isAuto = false, fixedStake = null) {
  if (!balanceReady || rolling || (!isAuto && autoRunning)) return false;
  const stakeUnits = fixedStake === null ? bet() : fixedStake;
  const stakeCents = stakeUnits * 100;
  if (stakeCents > balance || balance < 1000) return false;

  rolling = true;
  clearDiceEffects();
  stage?.classList.add("dice-charging");
  render();
  $("diceOutcome").className = "dice-outcome";
  $("diceOutcome").textContent = "…";
  $("diceMessage").textContent = autoRunning
    ? "АВТОСТАВКА · СЕРВЕР РАССЧИТЫВАЕТ БРОСОК…"
    : "Сервер рассчитывает результат…";

  try {
    const result = await playDiceOnServer(stakeCents);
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
    return true;
  } catch (error) {
    clearDiceEffects();
    $("diceOutcome").className = "dice-outcome";
    $("diceOutcome").textContent = "—";
    $("diceMessage").textContent = error.message || "Не удалось выполнить бросок";
    try {
      const fresh = await loadServerBalance();
      if (fresh !== null) balance = fresh;
    } catch {}
    return false;
  } finally {
    stage?.classList.remove("dice-charging", "dice-rolling");
    rolling = false;
    render();
  }
}

async function runAutoBet() {
  if (autoRunning) {
    autoStopRequested = true;
    $("diceMessage").textContent = "АВТОСТАВКА ОСТАНОВИТСЯ ПОСЛЕ ТЕКУЩЕГО БРОСКА";
    render();
    return;
  }
  if (!balanceReady || rolling || balance < 1000 || bet() * 100 > balance) return;

  // Размер ставки фиксируется на весь цикл: автоставка не уменьшает её незаметно.
  const fixedStake = bet();
  autoTarget = Number($("autoDiceCount").value) || 10;
  autoCompleted = 0;
  autoStopRequested = false;
  autoRunning = true;
  render();

  let stoppedForBalance = false;
  let failed = false;
  $("diceMessage").textContent = "АВТОСТАВКА · 0 / " + autoTarget;

  while (autoCompleted < autoTarget && !autoStopRequested) {
    if (fixedStake * 100 > balance || balance < 1000) {
      stoppedForBalance = true;
      break;
    }

    const success = await roll(true, fixedStake);
    if (!success) {
      failed = true;
      break;
    }

    autoCompleted++;
    if (autoCompleted < autoTarget && !autoStopRequested) {
      const lastResult = $("diceMessage").textContent;
      $("diceMessage").textContent = lastResult + " · " + autoCompleted + " / " + autoTarget;
      await wait(650);
    }
  }

  autoRunning = false;
  autoStopRequested = false;
  if (stoppedForBalance) {
    $("diceMessage").textContent = "АВТОСТАВКА ОСТАНОВЛЕНА · НЕДОСТАТОЧНО МОНЕТ · " + autoCompleted + " / " + autoTarget;
  } else if (!failed && autoCompleted >= autoTarget) {
    $("diceMessage").textContent = "АВТОСТАВКА ЗАВЕРШЕНА · " + autoCompleted + " БРОСКОВ";
  } else if (!failed) {
    $("diceMessage").textContent = "АВТОСТАВКА ОСТАНОВЛЕНА · " + autoCompleted + " / " + autoTarget;
  }
  render();
}

$("rollButton").addEventListener("click", () => roll(false));
$("autoDiceButton").addEventListener("click", runAutoBet);
$("autoDiceCount").addEventListener("input", render);
$("betInput").addEventListener("change", render);
$("minusBet").addEventListener("click", () => { $("betInput").value = Math.max(10, bet() - 10); render(); });
$("plusBet").addEventListener("click", () => { $("betInput").value = Math.min(MAX_STAKE, Math.floor(balance / 100), bet() + 10); render(); });
document.querySelectorAll("[data-add]").forEach(button => button.addEventListener("click", () => {
  $("betInput").value = Math.max(10, Math.min(MAX_STAKE, Math.floor(balance / 100), bet() + Number(button.dataset.add)));
  render();
}));
$("maxBet").addEventListener("click", () => { $("betInput").value = Math.min(MAX_STAKE, Math.floor(balance / 100)); render(); });
render();
refresh();

function pausePaidSeries(){ autoStopRequested=true; }
window.addEventListener("pagehide",pausePaidSeries);
document.addEventListener("visibilitychange",()=>{if(document.hidden)pausePaidSeries()});
