import { mountChrome, $, $$, rand, weighted, sfx, toast, wallet, fmt, icon, art, onLeave, fmtMult } from "./ui-kit.js";
import { CASES, caseRTP, rarityOf } from "./tables.js";

mountChrome();
$("#gIcon").innerHTML = art.cases();
$("#infoIc").innerHTML = icon.info;

let cur = CASES[0], busy = false, pending = null;
const RL = { empty: "МАЛО", common: "ОБЫЧНЫЙ", good: "ХОРОШИЙ", rare: "РЕДКИЙ", epic: "ЭПИЧЕСКИЙ", legend: "ЛЕГЕНДА" };
const price = (c) => c.price * 100;

$("#pick").innerHTML = CASES.map((c) => `<button class="case-card ${c.tone}" data-id="${c.id}">${art.cases()}<b>${c.name}</b><small>${c.price} ₵</small></button>`).join("");
function select(c) {
  cur = c;
  $$(".case-card").forEach((b) => b.classList.toggle("on", b.dataset.id === c.id));
  const total = c.items.reduce((a, i) => a + i.w, 0);
  $("#drops").innerHTML = [...c.items].sort((a, b) => b.m - a.m).map((i) => `<div class="${rarityOf(i.m)}"><i class="sw"></i><b>${fmtMult(i.m)}×</b><span>${fmt(Math.floor(price(c) * i.m))} ₵</span><small>${((i.w / total) * 100).toFixed(i.w / total < 0.01 ? 2 : 1)}%</small></div>`).join("");
  $("#sumPrice").textContent = c.price + " ₵";
  $("#sumRtp").textContent = (caseRTP(c) * 100).toFixed(1) + "%";
  buildRail(null); sync();
}
$("#pick").addEventListener("click", (e) => { const b = e.target.closest(".case-card"); if (b && !busy) { sfx.click(); select(CASES.find((c) => c.id === b.dataset.id)); } });
function sync() { $("#go").disabled = busy || wallet.balance < price(cur); }
wallet.on(sync);

const prizeHtml = (m, hit = false) => { const r = rarityOf(m); return `<div class="prize ${r}${hit ? " hit" : ""}"><i class="gem"></i><b>${fmtMult(m)}×</b><small>${RL[r]}</small></div>`; };
const ITEM = 100; // 92px + 8px gap
function buildRail(win) {
  const rail = $("#rail"), N = 56, WIN_AT = 46;
  const list = Array.from({ length: N }, (_, i) => (win !== null && i === WIN_AT ? win : weighted(cur.items).m));
  rail.style.transition = "none"; rail.innerHTML = list.map((m, i) => prizeHtml(m, false)).join("");
  const w = $("#roller").clientWidth;
  rail.style.transform = `translateX(${w / 2 - 46 - 8}px)`;
  rail.dataset.win = WIN_AT;
}

function settle(p) {
  if (!p || p.done) return; p.done = true;
  if (p.pay) wallet.add(p.pay);
  wallet.record({ game: "Кейсы · " + p.name, stake: p.stake, payout: p.pay, mult: p.pay ? p.m : 0, note: `${fmtMult(p.m)}×` });
}
onLeave(() => settle(pending));

function open() {
  if (busy || !wallet.canSpend(price(cur))) return;
  const stake = price(cur), item = weighted(cur.items), pay = Math.floor(stake * item.m);
  if (!wallet.spend(stake)) return;
  pending = { stake, m: item.m, pay, name: cur.name, done: false };
  busy = true; $$(".case-card").forEach((b) => (b.disabled = true)); sync();
  $("#out").className = "case-out"; $("#out").textContent = "Открываем…";
  buildRail(item.m);
  const rail = $("#rail"), w = $("#roller").clientWidth, WIN_AT = Number(rail.dataset.win);
  const jitter = (rand() - 0.5) * 60;
  const target = w / 2 - (WIN_AT * ITEM + 46) + jitter;
  const dur = $("#speed").value === "fast" ? 2600 : 6200;
  void rail.offsetWidth;
  rail.style.transition = `transform ${dur}ms cubic-bezier(.08,.6,.12,1)`;
  rail.style.transform = `translateX(${target}px)`;
  let k = 0; const tk = setInterval(() => k++ < 36 && sfx.tick(), dur / 40);
  setTimeout(() => {
    clearInterval(tk);
    rail.children[WIN_AT].classList.add("hit");
    const win = pay > stake, net = pay - stake;
    $("#out").className = "case-out " + (pay >= stake ? "win" : "lose");
    $("#out").innerHTML = `<b>${fmt(pay)} ₵</b>${fmtMult(item.m)}× · ${net >= 0 ? "+" : "−"}${fmt(Math.abs(net))} ₵`;
    win ? sfx.win() : sfx.lose();
    if (item.m >= 10) toast(`${fmtMult(item.m)}× · ${fmt(pay)} ₵`, "good");
    settle(pending); pending = null; busy = false; $$(".case-card").forEach((b) => (b.disabled = false)); sync();
  }, dur + 80);
}
$("#go").addEventListener("click", open);
select(CASES[0]);
