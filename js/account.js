import { mountChrome, $, $$, wallet, fmt, icon, toast, sfx, fmtMult, GAMES, art, closeSheet } from "./ui-kit.js";
import { DAILY_CENTS, TOPUP_CENTS } from "./wallet.js";

mountChrome();
const view = $("#view");
const gameArt = (name) => { const g = GAMES.find((x) => name.startsWith(x.name)); return g ? art[g.id]() : ""; };
const when = (t) => new Date(t).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const left = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":"); };
let timer = 0;

const views = {
  profile() {
    const s = wallet.stats(), net = s.returned - s.wagered, rtp = s.wagered ? ((s.returned / s.wagered) * 100).toFixed(1) + "%" : "—";
    return `<div class="card profile-head"><div class="avatar">${icon.user.replace("<svg", '<svg width="30" height="30"')}</div><div><b>Игрок демо-режима</b><span>Данные хранятся только на этом устройстве</span></div></div>
    <div class="grid2"><div class="kpi"><span>Баланс</span><b>${fmt(wallet.balance)} ₵</b></div><div class="kpi"><span>Сыграно раундов</span><b>${s.played}</b></div>
    <div class="kpi"><span>Побед</span><b>${s.wins}</b></div><div class="kpi"><span>Лучший множитель</span><b>${s.bestMult ? fmtMult(s.bestMult) + "×" : "—"}</b></div>
    <div class="kpi"><span>Поставлено всего</span><b>${fmt(s.wagered)} ₵</b></div><div class="kpi"><span>Итог</span><b class="${net >= 0 ? "up" : "down"}">${net >= 0 ? "+" : "−"}${fmt(Math.abs(net))} ₵</b></div>
    <div class="kpi"><span>Лучший выигрыш</span><b>${fmt(s.bestWin)} ₵</b></div><div class="kpi"><span>Возврат (RTP)</span><b>${rtp}</b></div></div>
    <button class="btn-ghost" id="resetBal">Сбросить демо-баланс</button><button class="btn-ghost danger" id="clearHist">Очистить историю и статистику</button>`;
  },
  bonus() {
    const ready = wallet.dailyReady(), can = wallet.canTopUp();
    return `<div class="card bonus-card"><div class="gift">${icon.gift}</div><h3>Ежедневный бонус</h3><p>Раз в 24 часа — +${fmt(DAILY_CENTS)} виртуальных монет.</p>
      ${ready ? "" : `<div class="timer" id="timer">${left(wallet.nextDailyAt() - Date.now())}</div>`}<button class="btn-gold" id="daily" ${ready ? "" : "disabled"}>${ready ? `Забрать +${fmt(DAILY_CENTS)} ₵` : "Уже получен"}</button></div>
    <div class="card bonus-card"><div class="gift">${icon.refresh}</div><h3>Пополнение при нуле</h3><p>Если баланс меньше 1 000 ₵, можно взять +${fmt(TOPUP_CENTS)} ₵. Это демо — платежей нет.</p><button class="btn-gold" id="topup" ${can ? "" : "disabled"}>${can ? `Получить +${fmt(TOPUP_CENTS)} ₵` : "Баланс достаточный"}</button></div>`;
  },
  rating() {
    const h = wallet.history().filter((x) => x.payout > x.stake).sort((a, b) => b.payout - b.stake - (a.payout - a.stake)).slice(0, 10);
    return h.length ? `<div class="list">${h.map((x, i) => `<div class="li"><span class="rank r${i + 1}">${i + 1}</span><div><b>${x.game}</b><small>${when(x.t)} · ${x.note || ""}</small></div><span class="sum-r up">+${fmt(x.payout - x.stake)} ₵</span></div>`).join("")}</div>` : '<div class="card pad empty">Здесь появятся ваши лучшие выигрыши.</div>';
  },
  history() {
    const h = wallet.history();
    return h.length ? `<div class="list">${h.slice(0, 60).map((x) => { const net = x.payout - x.stake; return `<div class="li"><span class="gi">${gameArt(x.game)}</span><div><b>${x.game}</b><small>${when(x.t)} · ${x.note || ""}</small></div><span class="sum-r ${net >= 0 ? "up" : "down"}">${net >= 0 ? "+" : "−"}${fmt(Math.abs(net))} ₵</span></div>`; }).join("")}</div>` : '<div class="card pad empty">Игр пока не было. Сыграйте раунд — он появится здесь.</div>';
  },
};

function render() {
  clearInterval(timer);
  const t = views[location.hash.slice(1)] ? location.hash.slice(1) : "profile";
  $$("#tabs a").forEach((a) => a.classList.toggle("on", a.dataset.t === t));
  view.innerHTML = views[t]();
  $("#daily")?.addEventListener("click", () => { if (wallet.claimDaily()) { sfx.win(); toast("Бонус получен", "good"); render(); } });
  $("#topup")?.addEventListener("click", () => { if (wallet.topUp()) { sfx.win(); toast("Баланс пополнен", "good"); render(); } });
  $("#resetBal")?.addEventListener("click", () => { if (confirm("Сбросить баланс до 1 000 виртуальных монет?")) { wallet.reset(); render(); } });
  $("#clearHist")?.addEventListener("click", () => { if (confirm("Очистить историю и статистику?")) { wallet.clearHistory(); render(); } });
  if ($("#timer")) timer = setInterval(() => { const ms = wallet.nextDailyAt() - Date.now(); if (ms <= 0) render(); else $("#timer").textContent = left(ms); }, 1000);
}
window.addEventListener("hashchange", render);
wallet.on(() => { if (["profile", ""].includes(location.hash.slice(1))) render(); });
render();
