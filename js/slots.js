import { mountChrome, BetControl, $, rand, weighted, sleep, sfx, toast, wallet, fmt, icon, art, onLeave } from "./ui-kit.js";
import { slotSymbol } from "./art.js";
import { SLOT_SYMS, SLOT_PAY, slotLinePay } from "./tables.js";

mountChrome();
$("#gIcon").innerHTML = art.slots();
$("#infoIc").innerHTML = icon.info;

const CELL = () => parseFloat(getComputedStyle($(".reel")).getPropertyValue("--cell")) || 78;
const bet = new BetControl($("#bet"), { onChange: sync });
const reelsEl = $("#reels");
const NAMES = { cherry: "Вишня", lemon: "Лимон", bell: "Колокол", bar: "BAR", gem: "Алмаз", seven: "Семёрка" };
const ids = SLOT_SYMS.map((s) => s.id);
const rnd = () => ids[Math.floor(rand() * ids.length)];

const reels = [0, 1, 2].map((i) => {
  const el = document.createElement("div"); el.className = "reel"; el.innerHTML = '<div class="strip"></div>';
  reelsEl.insertBefore(el, $("#payline"));
  return { el, strip: el.firstElementChild, y: 0, shown: [rnd(), rnd(), rnd()] };
});
const cell = (id, cls = "") => `<div class="cell ${cls}">${slotSymbol(id)}</div>`;
function paint(r, list, cls = {}) { r.strip.innerHTML = list.map((id, i) => cell(id, cls[i] || "")).join(""); }
reels.forEach((r) => { paint(r, r.shown); r.strip.style.transform = "translateY(0)"; });

$("#pay").innerHTML = Object.entries(SLOT_PAY).sort((a, b) => b[1] - a[1]).map(([id, m]) => `<div>${slotSymbol(id)}<span>×3</span><small>${m}×</small></div>`).join("") + '<div class="full"><span>🍒🍒 любые две вишни — 1.8×</span></div>';

let spinning = false, hist = [], pending = null, autoOn = false;
const mult = () => ($("#speed").value === "fast" ? 0.55 : 1);

function sync() {
  $("#sumBet").textContent = fmt(bet.cents) + " ₵";
  $("#sumMax").textContent = SLOT_PAY.seven + "× · " + fmt(bet.cents * SLOT_PAY.seven) + " ₵";
  $("#go").disabled = spinning || wallet.balance < 1000;
}
wallet.on(sync);

const spinReel = (r, finalCol, dur) => new Promise((resolve) => {
  const cs = CELL(), n = 14 + Math.floor(dur / 90);
  const seq = Array.from({ length: n }, rnd);
  const list = [...seq, ...finalCol];
  paint(r, list);
  const total = (list.length - 3) * cs;
  r.strip.style.transition = "none"; r.strip.style.transform = `translateY(${-total}px)`; void r.strip.offsetWidth;
  // идём «сверху вниз»: начинаем с конца ленты и приходим к финальным трём символам
  r.strip.style.transform = "translateY(0)";
  paint(r, [...finalCol, ...seq.reverse()]);
  r.strip.style.transform = `translateY(${-(seq.length) * cs}px)`; void r.strip.offsetWidth;
  r.strip.style.transition = `transform ${dur}ms cubic-bezier(.12,.72,.18,1.0)`;
  r.strip.style.transform = "translateY(0)";
  setTimeout(() => { r.strip.style.transition = "none"; paint(r, finalCol); r.strip.style.transform = "translateY(0)"; resolve(); }, dur + 30);
});

function settle(p) {
  if (!p || p.done) return; p.done = true;
  if (p.pay) wallet.add(p.pay);
  wallet.record({ game: "Слоты", stake: p.stake, payout: p.pay, mult: p.m, note: p.line.map((i) => NAMES[i]).join(" · ") });
}
onLeave(() => settle(pending));

async function play() {
  if (spinning || !wallet.canSpend(bet.cents)) return;
  const stake = bet.cents;
  const line = [weighted(SLOT_SYMS).id, weighted(SLOT_SYMS).id, weighted(SLOT_SYMS).id];
  const m = slotLinePay(line), pay = Math.floor(stake * m);
  if (!wallet.spend(stake)) return;
  pending = { stake, line, m, pay, done: false };
  spinning = true; bet.lock(true); sync();
  $("#res").className = "slot-res"; $("#res").textContent = "Барабаны крутятся…"; $("#payline").classList.remove("hit");
  const f = mult();
  const cols = line.map((id) => [rnd(), id, rnd()]);
  let k = 0; const tk = setInterval(() => k++ < 26 && sfx.tick(), 90 * f + 20);
  await Promise.all(reels.map((r, i) => spinReel(r, cols[i], (1300 + i * 520) * f)));
  clearInterval(tk);
  if (m > 0) {
    const winIdx = line[0] === line[1] && line[1] === line[2] ? [0, 1, 2] : line.map((s, i) => (s === "cherry" ? i : -1)).filter((i) => i >= 0);
    winIdx.forEach((i) => paint(reels[i], cols[i], { 1: "win" }));
    $("#payline").classList.add("hit");
    $("#res").className = "slot-res win"; $("#res").textContent = `ВЫИГРЫШ ${m}× · +${fmt(pay - stake)} ₵`;
    sfx.win(); if (m >= 20) toast(`${m}× · +${fmt(pay - stake)} ₵`, "good");
  } else { $("#res").className = "slot-res lose"; $("#res").textContent = "Не повезло · попробуйте ещё"; sfx.lose(); }
  settle(pending); pending = null;
  hist.unshift(m); hist.length = Math.min(hist.length, 14);
  $("#history").innerHTML = hist.map((x) => `<span class="chip ${x === 0 ? "low" : x < 10 ? "mid" : "high"}">${x ? x + "×" : "0"}</span>`).join("");
  spinning = false; bet.lock(false); sync();
  if ($("#auto").checked) { await sleep(450); if ($("#auto").checked) { if (wallet.canSpend(bet.cents)) play(); else { $("#auto").checked = false; toast("Автокрутка остановлена: недостаточно монет", "bad"); } } }
}
$("#go").addEventListener("click", play);
$("#auto").addEventListener("change", (e) => { if (e.target.checked && !spinning) play(); });
sync();
