import { accountApi } from "./game-account.js";

async function refreshBalance() {
  const me = await accountApi("/api/me");
  balance = Number(me.balanceCents || 0);
  freeSpins = Number(me.fruitFreeSpins || 0);
  update();
  return me;
}

const $ = id => document.getElementById(id);
const assets = {
  apple: "./assets/fruits/apple.svg",
  lemon: "./assets/fruits/lemon.svg",
  grapes: "./assets/fruits/grapes.svg",
  cherries: "./assets/fruits/cherries.svg",
  watermelon: "./assets/fruits/watermelon.svg",
  pineapple: "./assets/fruits/pineapple.svg",
  wild: "./assets/fruits/crown.svg",
  scatter: "./assets/fruits/chest.svg"
};
const symbolIds = Object.keys(assets);
let stake = 1000;
let balance = 0;
let freeSpins = 0;
let busy = false;
let autoRunning = false;
let stopAutoRequested = false;

const fmt = cents => (Number(cents || 0) / 100).toLocaleString("ru-RU", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function makeCell(symbol, row) {
  const cell = document.createElement("div");
  cell.className = "fruit-cell";
  const img = document.createElement("img");
  img.src = assets[symbol] || assets.apple;
  img.alt = symbol;
  img.draggable = false;
  cell.append(img);
  return cell;
}

function renderColumn(column, grid, reelIndex) {
  column.replaceChildren();
  for (let row = 0; row < 3; row++) {
    column.append(makeCell(grid[row][reelIndex], row));
  }
}

function renderGrid(grid) {
  const root = $("fruitReels");
  root.replaceChildren();
  for (let reel = 0; reel < 5; reel++) {
    const column = document.createElement("div");
    column.className = "fruit-reel";
    renderColumn(column, grid, reel);
    root.append(column);
  }
}

function update() {
  $("fruitBalance").textContent = fmt(balance) + " ₵";
  $("fruitStakeValue").textContent = fmt(stake) + " ₵";
  $("fruitFreeSpins").textContent = String(freeSpins);
  $("fruitSpin").textContent = busy
    ? "БАРАБАНЫ ВРАЩАЮТСЯ…"
    : freeSpins > 0 ? "БЕСПЛАТНЫЙ СПИН · " + freeSpins : "КРУТИТЬ БАРАБАНЫ";
  $("fruitSpin").disabled = busy || (!freeSpins && stake > balance);
  $("fruitAutoStart").disabled = busy || (!freeSpins && stake > balance);
  $("fruitAutoStop").disabled = !busy || !autoRunning;\n  $("fruitAutoCount").disabled = busy;
  $("fruitAutoStart").textContent = autoRunning ? "АВТОСТАВКА ИДЁТ…" : "ЗАПУСТИТЬ АВТОСТАВКУ";
  $("fruitMinus").disabled = busy || stake <= 1000;
  $("fruitPlus").disabled = busy || stake >= 100000000;
  $("fruitMax").disabled = busy || balance < 1000;
}

function randomSymbol() {
  return symbolIds[Math.floor(Math.random() * symbolIds.length)];
}

async function spinOnce() {
  const root = $("fruitReels");
  const columns = [...root.children];
  const timers = columns.map(column => {
    // A stopped reel must be reset before the next spin; otherwise the
    // later .stopped rule cancels the rolling animation.
    column.classList.remove("stopped");
    column.classList.add("rolling");
    return setInterval(() => {
      const imgs = [...column.querySelectorAll("img")];
      imgs.forEach(img => {
        const symbol = randomSymbol();
        img.src = assets[symbol];
        img.alt = symbol;
      });
    }, 55);
  });

  let result;
  try {
    result = await accountApi("/api/games/fruit-slots/spin", {
      method: "POST",
      body: JSON.stringify({ stakeCents: stake })
    });

    // The server decides the complete result first; reels reveal it one by one, left to right.
    for (let reel = 0; reel < columns.length; reel++) {
      await wait(430);
      clearInterval(timers[reel]);
      renderColumn(columns[reel], result.grid, reel);
      columns[reel].classList.remove("rolling");
      columns[reel].classList.add("stopped");
      if (reel === columns.length - 1) {
        balance = Number(result.balanceCents || 0);
        freeSpins = Number(result.freeSpins || 0);
        update();
      }
    }
    return result;
  } catch (error) {
    timers.forEach(clearInterval);
    columns.forEach(column => column.classList.remove("rolling"));
    throw error;
  }
}

async function runSpins(autoCount = null) {
  if (busy) return;
  busy = true;
  autoRunning = autoCount !== null;
  stopAutoRequested = false;
  update();
  try {
    await refreshBalance();
  } catch (error) {
    $("fruitMessage").textContent = error.message || "Не удалось обновить баланс";
    busy = false;
    autoRunning = false;
    update();
    return;
  }

  let totalPayout = 0;
  let paidSpinsDone = 0;
  let allSpinsDone = 0;
  let lastResult = null;
  let bonusStarted = freeSpins > 0;
  let stoppedForBalance = false;
  $("fruitMessage").textContent = autoRunning
    ? "АВТОСТАВКА ЗАПУЩЕНА · " + autoCount + " ПЛАТНЫХ ВРАЩЕНИЙ"
    : bonusStarted ? "БОНУСНАЯ СЕРИЯ · БАРАБАНЫ КРУТЯТСЯ" : "БАРАБАНЫ ЗАПУЩЕНЫ";

  try {
    // Any already-awarded bonus is completed first. Bonus spins never count
    // toward the selected number of paid auto spins.
    while (freeSpins > 0) {
      $("fruitMessage").textContent = "БОНУС · ОСТАЛОСЬ " + freeSpins + " БЕСПЛАТНЫХ ВРАЩЕНИЙ";
      await wait(450);
      lastResult = await spinOnce();
      totalPayout += Number(lastResult.payoutCents || 0);
      allSpinsDone++;
    }

    const targetPaidSpins = autoCount === null ? (bonusStarted ? 0 : 1) : autoCount;
    while (paidSpinsDone < targetPaidSpins) {
      if (autoRunning && stopAutoRequested) break;
      if (stake > balance) {
        stoppedForBalance = true;
        break;
      }
      if (paidSpinsDone > 0) await wait(350);
      $("fruitMessage").textContent = autoRunning
        ? "АВТОСТАВКА · " + paidSpinsDone + " / " + targetPaidSpins + " ПЛАТНЫХ"
        : "БАРАБАНЫ ВРАЩАЮТСЯ…";
      lastResult = await spinOnce();
      totalPayout += Number(lastResult.payoutCents || 0);
      paidSpinsDone++;
      allSpinsDone++;
      if (Number(lastResult.awardedFreeSpins || 0) > 0) bonusStarted = true;

      // A bonus round is always played to completion automatically and is
      // excluded from the paid-spin counter.
      while (freeSpins > 0) {
        $("fruitMessage").textContent = "БОНУС · ОСТАЛОСЬ " + freeSpins + " БЕСПЛАТНЫХ ВРАЩЕНИЙ";
        await wait(450);
        lastResult = await spinOnce();
        totalPayout += Number(lastResult.payoutCents || 0);
        allSpinsDone++;
      }
    }

    if (stoppedForBalance) {
      $("fruitMessage").textContent = "АВТОСТАВКА ОСТАНОВЛЕНА · НЕДОСТАТОЧНО МОНЕТ · " + paidSpinsDone + " / " + targetPaidSpins;
      $("fruitMessage").classList.remove("fruit-has-win", "fruit-big-win");
    } else if (autoRunning && stopAutoRequested && paidSpinsDone < targetPaidSpins) {
      $("fruitMessage").textContent = "АВТОСТАВКА ОСТАНОВЛЕНА · " + paidSpinsDone + " / " + targetPaidSpins + " ПЛАТНЫХ";
      $("fruitMessage").classList.remove("fruit-has-win", "fruit-big-win");
    } else if (bonusStarted) {
      $("fruitMessage").textContent = "БОНУС ЗАВЕРШЁН · " + fmt(totalPayout) + " ₵ · ПЛАТНЫХ: " + paidSpinsDone;
      $("fruitMessage").classList.add("fruit-big-win");
    } else if (totalPayout > 0) {
      $("fruitMessage").textContent = "ВЫИГРЫШ " + fmt(totalPayout) + " ₵ · ПЛАТНЫХ ВРАЩЕНИЙ: " + paidSpinsDone;
      $("fruitMessage").classList.add("fruit-has-win");
    } else {
      $("fruitMessage").textContent = "СЕРИЯ ЗАВЕРШЕНА · " + paidSpinsDone + " ПЛАТНЫХ ВРАЩЕНИЙ · БЕЗ ВЫИГРЫША";
      $("fruitMessage").classList.remove("fruit-has-win", "fruit-big-win");
    }
  } catch (error) {
    $("fruitMessage").textContent = error.message || "Не удалось выполнить вращение";
  } finally {
    busy = false;
    autoRunning = false;
    stopAutoRequested = false;
    update();
  }
}

function spin() {
  return runSpins(null);
}
async function init() {
  try {
    await refreshBalance();
    if (freeSpins > 0) spin();
  } catch (error) {
    $("fruitMessage").textContent = error.message || "Не удалось загрузить аккаунт";
    $("fruitSpin").disabled = true;
  }
}

$("fruitSpin").addEventListener("click", spin);
$("fruitAutoStart").addEventListener("click", () => runSpins(Number($("fruitAutoCount").value)));
$("fruitAutoStop").addEventListener("click", () => { if (autoRunning) { stopAutoRequested = true; $("fruitMessage").textContent = "ОСТАНОВКА ПОСЛЕ ТЕКУЩЕГО БОНУСА…"; } });
$("fruitMinus").addEventListener("click", () => { stake = Math.max(1000, stake - 1000); update(); });
$("fruitPlus").addEventListener("click", () => { stake = Math.min(100000000, stake + 1000); update(); });
document.querySelectorAll("[data-fruit-step]").forEach(button => {
  button.addEventListener("click", () => {
    stake = Math.max(1000, Math.min(100000000, stake + Number(button.dataset.fruitStep)));
    update();
  });
});
$("fruitMax").addEventListener("click", () => {
  stake = Math.max(1000, Math.floor(balance / 1000) * 1000);
  update();
});

window.addEventListener("focus", () => { if (!busy) refreshBalance().catch(() => {}); });
document.addEventListener("visibilitychange", () => { if (!document.hidden && !busy) refreshBalance().catch(() => {}); });

renderGrid([
  ["apple", "cherries", "watermelon", "cherries", "watermelon"],
  ["lemon", "apple", "lemon", "pineapple", "scatter"],
  ["grapes", "pineapple", "grapes", "wild", "grapes"]
]);
init();
