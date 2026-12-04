import { mountChrome, $, wallet, fmt, icon, crown, art, GAMES, fmtMult } from "./ui-kit.js";
import { heroScene } from "./art.js";

mountChrome();
$("#brand").innerHTML = `${crown(32)}<span>ARCADE<i>.</i></span>`;
$("#plusBtn").innerHTML = icon.plus;
$("#heroArrow").innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7M8 7h9v9"/></svg>';
$("#hero").insertAdjacentHTML("afterbegin", heroScene());
$("#tiles").innerHTML = GAMES.map((g) => `<a class="tile ${g.cls}" href="${g.href}"><b>${g.name}</b><small>${g.sub}</small>${art[g.id]()}</a>`).join("");

function renderExtras() {
  $("#bonusSlot").innerHTML = wallet.dailyReady()
    ? `<a class="bonus-banner" href="account.html#bonus"><span class="gi">${icon.gift}</span><div><b>Ежедневный бонус готов</b><span>Заберите +${fmt(50000)} ₵ виртуальных монет</span></div><span class="muted">${icon.chevron.replace("<svg", '<svg width="20" height="20"')}</span></a>`
    : "";
  const s = wallet.stats();
  $("#stats").innerHTML = `<div><span>Раундов</span><b>${s.played}</b></div><div><span>Побед</span><b>${s.wins}</b></div><div><span>Лучший ×</span><b>${s.bestMult ? fmtMult(s.bestMult) + "×" : "—"}</b></div>`;
}
renderExtras();
if (location.hash === "#games") $("#games").scrollIntoView();
