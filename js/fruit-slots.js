import { accountApi } from "./game-account.js?v=287";

async function refreshBalance() {
  const me = await accountApi("/api/me");
  balance = Number(me.balanceCents || 0);
  freeSpins = Number(me.fruitFreeSpins || 0);
  update();
  return me;
}

const $ = id => document.getElementById(id);
const assets = {
  apple: "./assets/fruits/apple.svg?v=2",
  lemon: "./assets/fruits/lemon.svg?v=3",
  grapes: "./assets/fruits/grapes.svg",
  cherries: "./assets/fruits/cherries.svg",
  watermelon: "./assets/fruits/watermelon.svg?v=11",
  pineapple: "./assets/fruits/pineapple.svg?v=2",
  wild: "./assets/fruits/crown.svg",
  scatter: "./assets/fruits/chest.svg"
};
const symbolIds = Object.keys(assets);
const MAX_STAKE = 10000000 * 100;
let stake = 1000;
let balance = 0;
let freeSpins = 0;
let busy = false;
let autoRunning = false;
let stopAutoRequested = false;
let buyingBonus = false;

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
  $("fruitStakeInput").value = (stake / 100).toString();
  $("fruitStakeInput").max = Math.min(MAX_STAKE / 100, Math.floor(balance / 100));
  $("fruitFreeSpins").textContent = String(freeSpins);
  $("fruitSpin").textContent = busy
    ? "БАРАБАНЫ ВРАЩАЮТСЯ…"
    : freeSpins > 0 ? "БЕСПЛАТНЫЙ СПИН · " + freeSpins : "КРУТИТЬ БАРАБАНЫ";
  $("fruitSpin").disabled = busy || buyingBonus || (!freeSpins && stake > balance);
  $("fruitAutoStart").disabled = busy || buyingBonus || (!freeSpins && stake > balance);
  $("fruitAutoStop").disabled = !busy || !autoRunning;
  $("fruitAutoCount").disabled = busy || buyingBonus;
  $("fruitAutoCountValue").textContent = $("fruitAutoCount").value + " ВРАЩЕНИЙ";
  $("fruitAutoStart").textContent = autoRunning ? "АВТОСТАВКА ИДЁТ…" : "ЗАПУСТИТЬ АВТОСТАВКУ";
  $("fruitMinus").disabled = busy || stake <= 1000;
  $("fruitPlus").disabled = busy || stake >= MAX_STAKE;
  $("fruitMax").disabled = busy || buyingBonus || balance < 1000;
  document.querySelectorAll("[data-bonus-price]").forEach(button => {
    button.disabled = busy || buyingBonus || freeSpins > 0 || balance < Number(button.dataset.bonusPrice);
  });
}

function randomSymbol() {
  return symbolIds[Math.floor(Math.random() * symbolIds.length)];
}

function addFruitFirework(field, count, originX = 50, originY = 50, delayOffset = 0) {
  const fruitAssets = ["apple", "lemon", "grapes", "cherries", "watermelon", "pineapple"];
  for (let i = 0; i < count; i++) {
    const img = document.createElement("img");
    img.src = assets[fruitAssets[Math.floor(Math.random() * fruitAssets.length)]];
    img.alt = "";
    img.className = "fruit-bonus-fly";
    img.style.left = originX + "%";
    img.style.top = originY + "%";
    img.style.setProperty("--fruit-dx", (Math.random() * 52 - 26) + "vw");
    img.style.setProperty("--fruit-dy", (Math.random() * 52 - 26) + "vh");
    img.style.setProperty("--fruit-rot", (Math.random() * 900 - 450) + "deg");
    img.style.setProperty("--fruit-delay", (delayOffset + Math.random() * 180) + "ms");
    field.append(img);
  }
}

function showBonusSpinResult(payoutCents, spinNumber) {
  const panel = $("fruitBonusSpinResult");
  const amount = panel.querySelector("strong");
  panel.querySelector("span").textContent = "БОНУСНОЕ ВРАЩЕНИЕ " + spinNumber + " / 5";
  panel.classList.toggle("is-empty", payoutCents <= 0);
  amount.textContent = payoutCents > 0 ? "+" + fmt(payoutCents) + " ₵" : "ВЫИГРЫША НЕТ";
  panel.hidden = false;
}

async function showBonusSplash() {
  const overlay = $("fruitBonusOverlay");
  const field = $("fruitBonusFruitField");
  const title = overlay.querySelector(".fruit-bonus-title");
  title.innerHTML = "БОНУС!<small>5 БЕСПЛАТНЫХ ВРАЩЕНИЙ</small>";
  overlay.classList.remove("is-result");
  field.replaceChildren();
  addFruitFirework(field, 28);
  overlay.classList.add("is-visible");
  await wait(2500);
  overlay.classList.remove("is-visible");
  await wait(280);
  field.replaceChildren();
}

async function showBonusResult(totalCents) {
  const overlay = $("fruitBonusOverlay");
  const field = $("fruitBonusFruitField");
  const title = overlay.querySelector(".fruit-bonus-title");
  field.replaceChildren();
  title.innerHTML = '<small>ИТОГ БОНУСНОЙ СЕРИИ</small><span class="fruit-bonus-total">+' + fmt(totalCents) + ' ₵</span>';
  overlay.classList.add("is-result", "is-visible");
  // Three staggered fruit bursts make the final amount feel like a jackpot reveal.
  addFruitFirework(field, 22, 18, 30, 0);
  addFruitFirework(field, 22, 82, 34, 260);
  addFruitFirework(field, 26, 50, 78, 520);
  await wait(3900);
  overlay.classList.remove("is-visible", "is-result");
  await wait(280);
  field.replaceChildren();
  title.innerHTML = "БОНУС!<small>5 БЕСПЛАТНЫХ ВРАЩЕНИЙ</small>";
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
      body: JSON.stringify({stakeCents:stake,expectedFree:freeSpins})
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
    if (Number(result.awardedFreeSpins || 0) > 0) await showBonusSplash();
    return result;
  } catch (error) {
    timers.forEach(clearInterval);
    columns.forEach(column => column.classList.remove("rolling"));
    throw error;
  }
}

async function runSpins(autoCount = null) {
  const resuming=freeSpins>0;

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

  let paidSpinsDone = 0;
  const targetPaidSpins = autoCount === null ? (resuming || freeSpins > 0 ? 0 : 1) : autoCount;
  if (freeSpins === 0) $("fruitBonusSpinResult").hidden = true;
  let stoppedForBalance = false;
  $("fruitMessage").textContent = autoRunning
    ? "АВТОСТАВКА · 0 / " + targetPaidSpins
    : freeSpins > 0 ? "БОНУСНЫЕ ВРАЩЕНИЯ ПРОДОЛЖАЮТСЯ" : "БАРАБАНЫ ЗАПУЩЕНЫ";

  const playAndReport = async (isBonus = false) => {
    const result = await spinOnce();
    const payout = Number(result.payoutCents || 0);
    $("fruitMessage").classList.remove("fruit-has-win", "fruit-big-win");
    if (payout > 0) {
      $("fruitMessage").textContent = (isBonus ? "БОНУСНЫЙ ВЫИГРЫШ +" : "ВЫИГРЫШ +") + fmt(payout) + " ₵";
      $("fruitMessage").classList.add(isBonus ? "fruit-big-win" : "fruit-has-win");
    } else {
      $("fruitMessage").textContent = isBonus
        ? "БОНУСНОЕ ВРАЩЕНИЕ · ВЫИГРЫША НЕТ"
        : "ВЫИГРЫША НЕТ · ПОПРОБУЙ ЕЩЁ РАЗ";
    }
    return result;
  };

  const playBonusSeries = async () => {
    let bonusTotalCents = 0;
    while (freeSpins > 0) {
      $("fruitMessage").textContent = "БОНУС · ОСТАЛОСЬ " + freeSpins + " БЕСПЛАТНЫХ ВРАЩЕНИЙ";
      await wait(950);
      const bonusResult = await playAndReport(true);
      const spinPayout = Number(bonusResult.payoutCents || 0);
      bonusTotalCents += spinPayout;
      showBonusSpinResult(spinPayout, Math.min(5, 5 - freeSpins));
    }
    await showBonusResult(bonusTotalCents);
    $("fruitMessage").textContent = "ИТОГ БОНУСА: +" + fmt(bonusTotalCents) + " ₵";
    $("fruitMessage").classList.remove("fruit-has-win");
    $("fruitMessage").classList.add("fruit-big-win");
  };

  try {
    // Existing free spins are always completed first and never count as paid spins.
    if (freeSpins > 0) await playBonusSeries();

    while (paidSpinsDone < targetPaidSpins) {
      if (autoRunning && stopAutoRequested) break;
      if (stake > balance) {
        stoppedForBalance = true;
        break;
      }
      if (paidSpinsDone > 0) await wait(850);
    if(stopAutoRequested || document.hidden)break;
      if (autoRunning) {
        $("fruitMessage").textContent = "АВТОСТАВКА · " + paidSpinsDone + " / " + targetPaidSpins;
      }
      const result = await playAndReport(false);
      paidSpinsDone++;

      // A bonus awarded by this paid spin is played out in full. Its results
      // are credited and displayed one spin at a time; it does not use quota.
      if (Number(result.awardedFreeSpins || 0) > 0) {
        $("fruitMessage").classList.remove("fruit-has-win");
        $("fruitMessage").classList.add("fruit-big-win");
        $("fruitMessage").textContent = "БОНУС АКТИВИРОВАН · 5 БЕСПЛАТНЫХ ВРАЩЕНИЙ";
      }
      if (freeSpins > 0) await playBonusSeries();
    }

    if (stoppedForBalance) {
      $("fruitMessage").textContent = "АВТОСТАВКА ОСТАНОВЛЕНА · НЕДОСТАТОЧНО МОНЕТ · " + paidSpinsDone + " / " + targetPaidSpins;
      $("fruitMessage").classList.remove("fruit-has-win", "fruit-big-win");
    } else if (autoRunning && stopAutoRequested && paidSpinsDone < targetPaidSpins) {
      $("fruitMessage").textContent = "АВТОСТАВКА ОСТАНОВЛЕНА · " + paidSpinsDone + " / " + targetPaidSpins;
      $("fruitMessage").classList.remove("fruit-has-win", "fruit-big-win");
    } else if (autoRunning) {
      $("fruitMessage").textContent = "АВТОСТАВКА ЗАВЕРШЕНА · " + paidSpinsDone + " ВРАЩЕНИЙ";
      $("fruitMessage").classList.remove("fruit-has-win");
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
async function buyBonus(priceCents) {
  if (busy || buyingBonus || freeSpins > 0) return;
  buyingBonus = true;
  update();
  try {
    const result = await accountApi("/api/games/fruit-slots/buy-bonus", {
      method: "POST",
      body: JSON.stringify({ priceCents })
    });
    balance = Number(result.balanceCents || 0);
    freeSpins = Number(result.freeSpins || 0);
    $("fruitMessage").textContent = "БОНУС КУПЛЕН · 5 ВРАЩЕНИЙ · " + fmt(priceCents) + " ₵";
  } catch (error) {
    $("fruitMessage").textContent = error.message || "Не удалось купить бонус";
    try { await refreshBalance(); } catch {}
    buyingBonus = false;
    update();
    return;
  }
  buyingBonus = false;
  update();
  await runSpins(null);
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
$("fruitStakeInput").addEventListener("change", () => { stake = Math.max(1000, Math.min(MAX_STAKE, Math.floor(Number($("fruitStakeInput").value || 10) * 100))); update(); });
document.querySelectorAll("[data-bonus-price]").forEach(button => button.addEventListener("click", () => buyBonus(Number(button.dataset.bonusPrice))));
$("fruitAutoCount").addEventListener("input", () => { $("fruitAutoCountValue").textContent = $("fruitAutoCount").value + " ВРАЩЕНИЙ"; });
$("fruitAutoStart").addEventListener("click", () => runSpins(Number($("fruitAutoCount").value)));
$("fruitAutoStop").addEventListener("click", () => { if (autoRunning) { stopAutoRequested = true; $("fruitMessage").textContent = "ОСТАНОВКА ПОСЛЕ ТЕКУЩЕГО БОНУСА…"; } });
$("fruitMinus").addEventListener("click", () => { stake = Math.max(1000, stake - 1000); update(); });
$("fruitPlus").addEventListener("click", () => { stake = Math.min(MAX_STAKE, stake + 1000); update(); });
document.querySelectorAll("[data-fruit-step]").forEach(button => {
  button.addEventListener("click", () => {
    stake = Math.max(1000, Math.min(MAX_STAKE, stake + Number(button.dataset.fruitStep)));
    update();
  });
});
$("fruitMax").addEventListener("click", () => {
  stake = Math.max(1000, Math.min(MAX_STAKE, Math.floor(balance / 100) * 100));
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

function pausePaidSeries(){ stopAutoRequested=true; }
window.addEventListener("pagehide",pausePaidSeries);
document.addEventListener("visibilitychange",()=>{if(document.hidden)pausePaidSeries()});
