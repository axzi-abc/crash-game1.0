import { mountChrome, BetControl, $, rand, sfx, toast, sleep, wallet, fmt, icon, art, onLeave } from "./ui-kit.js";
import { EDGE } from "./tables.js";

mountChrome();
$("#gIcon").innerHTML = art.dice();
$("#infoIc").innerHTML = icon.info;

const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const die = $("#die");
const showFace = (n) => {
  die.innerHTML = Array.from({ length: 9 }, (_, i) => `<i class="${PIPS[n].includes(i) ? "" : "off"}"></i>`).join("");
};
showFace(5);

const bet = new BetControl($("#bet"), { onChange: sync });
const chanceEl = $("#chance"), modeEl = $("#mode");
let busy = false, history = [], pending = null;
const chance = () => Number(chanceEl.value);
const mode = () => modeEl.value;
const multiplier = () => (100 * (1 - EDGE)) / chance();
const payout = (stakeCents) => Math.floor((stakeCents * 97) / chance());

function sync() {
  const c = chance(), under = mode() === "under";
  chanceEl.style.setProperty("--p", ((c - 2) / 93) * 100 + "%");
  $("#chanceVal").textContent = c + "%";
  $("#cond").textContent = under ? `≤ ${c}` : `> ${100 - c}`;
  $("#mult").textContent = multiplier().toFixed(2) + "×";
  $("#profit").textContent = fmt(payout(bet.cents) - bet.cents) + " ₵";
  const zone = $("#zone");
  zone.style.left = under ? "0%" : 100 - c + "%";
  zone.style.width = c + "%";
  $("#go").disabled = busy || wallet.balance < 1000;
}
chanceEl.addEventListener("input", sync);
modeEl.addEventListener("change", sync);
$("#quick").addEventListener("click", (e) => { const b = e.target.closest("[data-c]"); if (b) { sfx.click(); chanceEl.value = b.dataset.c; sync(); } });

function renderHistory() {
  const host = $("#history");
  host.innerHTML = history.length ? "" : '<span class="empty">Бросков пока не было</span>';
  history.forEach((h) => { const c = document.createElement("span"); c.className = "chip " + (h.win ? "mid" : "low"); c.textContent = h.roll + (h.win ? " ✓" : " ×"); host.append(c); });
}

function settle(r) {
  if (!r || r.done) return;
  r.done = true;
  if (r.win) wallet.add(r.pay);
  wallet.record({ game: "Кубик", stake: r.stake, payout: r.win ? r.pay : 0, mult: r.win ? r.mult : 0, note: `${r.roll} · ${r.cond}` });
}
onLeave(() => settle(pending));

async function roll() {
  if (busy || !wallet.canSpend(bet.cents)) return;
  const stake = bet.cents, c = chance(), under = mode() === "under";
  const value = Math.floor(rand() * 100) + 1;
  const win = under ? value <= c : value > 100 - c;
  const r = { stake, roll: value, win, pay: payout(stake), mult: multiplier(), cond: under ? `≤ ${c}` : `> ${100 - c}`, done: false };
  if (!wallet.spend(stake)) return;
  pending = r; busy = true; bet.lock(true); sync();
  $("#msg").textContent = "Кубик брошен…"; $("#num").className = "dice-num";
  $("#mark").style.opacity = "0";
  die.classList.remove("roll"); void die.offsetWidth; die.classList.add("roll");
  for (let i = 0; i < 9; i++) { $("#num").textContent = Math.floor(rand() * 100) + 1; showFace(1 + Math.floor(rand() * 6)); sfx.tick(); await sleep(70); }
  $("#num").textContent = value;
  showFace(win ? 6 : 1);
  const mark = $("#mark");
  mark.style.transition = "none"; mark.style.left = "50%"; void mark.offsetWidth; mark.style.transition = ""; mark.style.opacity = "1"; mark.style.left = value + "%";
  $("#markNum").textContent = value;
  $("#num").className = "dice-num " + (win ? "win" : "lose");
  $("#msg").textContent = win ? `ПОБЕДА · +${fmt(r.pay - stake)} ₵` : `НЕ ПОВЕЗЛО · −${fmt(stake)} ₵`;
  (win ? sfx.win() : sfx.lose());
  if (win) toast(`+${fmt(r.pay - stake)} ₵ · ${r.mult.toFixed(2)}×`, "good");
  settle(r); pending = null;
  history.unshift({ roll: value, win }); history = history.slice(0, 14); renderHistory();
  busy = false; bet.lock(false); sync();
}
$("#go").addEventListener("click", roll);
wallet.on(sync);
sync();
