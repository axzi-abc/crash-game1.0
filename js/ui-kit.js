// Общие элементы интерфейса: шапка, меню-«шторка», нижняя навигация, ставка, звук, уведомления.
import { wallet, fmt, TOPUP_CENTS } from "./wallet.js";
import { icon, crown, art, GAMES } from "./art.js";

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const rand = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
export const randInt = (n) => Math.floor(rand() * n);
export function weighted(items) {
  const total = items.reduce((a, i) => a + i.w, 0);
  let r = rand() * total;
  for (const it of items) { if ((r -= it.w) < 0) return it; }
  return items[items.length - 1];
}

/* ───── Действия при уходе со страницы (досчитать ставки в полёте) ───── */
const leaveHooks = [];
export const onLeave = (fn) => leaveHooks.push(fn);
window.addEventListener("pagehide", () => leaveHooks.forEach((fn) => { try { fn(); } catch {} }));

/* ───── Звук ───── */
let audio = null;
const SOUND_KEY = "arcade-sound";
export const sfx = {
  get on() { try { return localStorage.getItem(SOUND_KEY) !== "0"; } catch { return true; } },
  set on(v) { try { localStorage.setItem(SOUND_KEY, v ? "1" : "0"); } catch {} },
  tone(freq, dur = 0.08, type = "sine", vol = 0.05, delay = 0) {
    if (!this.on) return;
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      const t = audio.currentTime + delay, o = audio.createOscillator(), g = audio.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur + 0.02);
    } catch {}
  },
  click() { this.tone(520, 0.05, "triangle", 0.04); },
  tick() { this.tone(900, 0.03, "square", 0.02); },
  win() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.14, "triangle", 0.06, i * 0.08)); },
  lose() { this.tone(220, 0.22, "sawtooth", 0.04); this.tone(165, 0.3, "sawtooth", 0.035, 0.14); },
  boom() { this.tone(120, 0.4, "sawtooth", 0.07); this.tone(70, 0.5, "square", 0.05, 0.05); },
};

/* ───── Уведомления ───── */
let toastTimer = 0;
export function toast(text, kind = "") {
  let el = $("#toast");
  if (!el) { el = document.createElement("div"); el.id = "toast"; el.setAttribute("role", "status"); document.body.append(el); }
  el.className = "toast show " + kind;
  el.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

/* ───── Нижние «листы» ───── */
export function openSheet(html, { onMount } = {}) {
  closeSheet();
  const wrap = document.createElement("div");
  wrap.id = "sheetWrap";
  wrap.innerHTML = `<div class="overlay show" data-close></div><section class="sheet" role="dialog" aria-modal="true"><i class="grab"></i>${html}</section>`;
  document.body.append(wrap);
  requestAnimationFrame(() => wrap.querySelector(".sheet").classList.add("open"));
  wrap.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeSheet(); });
  onMount?.(wrap);
  return wrap;
}
export function closeSheet() { $("#sheetWrap")?.remove(); }

const NAV = [
  { key: "home", href: "index.html", label: "Главная", icon: "home" },
  { key: "games", href: "index.html#games", label: "Игры", icon: "gamepad" },
  { key: "bonus", href: "account.html#bonus", label: "Бонусы", icon: "gift" },
  { key: "profile", href: "account.html#profile", label: "Профиль", icon: "user" },
];

function openTopUp() {
  const can = wallet.canTopUp();
  openSheet(`
    <h3>Демо-баланс</h3>
    <p class="sheet-text">Все монеты в Arcade виртуальные: платежей, ввода и вывода средств нет. Если монеты закончились, можно взять бесплатное пополнение.</p>
    <div class="sheet-balance"><span>Сейчас на балансе</span><b data-balance>${fmt(wallet.balance)} ₵</b></div>
    <button class="btn-gold" id="topUpBtn" ${can ? "" : "disabled"}>Получить +${fmt(TOPUP_CENTS)} ₵</button>
    <p class="sheet-hint">${can ? "Бесплатное пополнение доступно, пока баланс меньше стартового." : "Доступно, когда на балансе меньше 1 000 ₵. Ежедневный бонус — в разделе «Бонусы»."}</p>
    <a class="btn-ghost" href="account.html#bonus">Открыть бонусы</a>`,
  { onMount: (w) => w.querySelector("#topUpBtn")?.addEventListener("click", () => { if (wallet.topUp()) { sfx.win(); toast("Баланс пополнен", "good"); closeSheet(); } }) });
}

function openMore() {
  openSheet(`
    <h3>Настройки</h3>
    <button class="row-btn" id="mSound"><span class="ri">${icon.sound}</span><span>Звук</span><em id="mSoundState">${sfx.on ? "включён" : "выключен"}</em></button>
    <button class="row-btn" id="mReset"><span class="ri">${icon.refresh}</span><span>Сбросить демо-баланс</span><em>1 000 ₵</em></button>
    <a class="row-btn" href="account.html#history"><span class="ri">${icon.history}</span><span>История игр</span><em>${icon.chevron}</em></a>
    <p class="sheet-hint">Arcade — демонстрационный проект. Все игры работают на виртуальных монетах, результаты генерируются на этом устройстве и не являются provably fair.</p>`,
  { onMount: (w) => {
    w.querySelector("#mSound").addEventListener("click", () => { sfx.on = !sfx.on; w.querySelector("#mSoundState").textContent = sfx.on ? "включён" : "выключен"; sfx.click(); });
    w.querySelector("#mReset").addEventListener("click", () => { if (confirm("Сбросить баланс до 1 000 виртуальных монет?")) { wallet.reset(); toast("Баланс сброшен"); closeSheet(); } });
  } });
}

const bind = () => $$("[data-balance]").forEach((n) => { n.textContent = fmt(wallet.balance) + " ₵"; });

export function mountChrome() {
  const body = document.body, page = body.dataset.page || "", back = "back" in body.dataset, nav = "nav" in body.dataset;
  const app = $(".app");

  app.insertAdjacentHTML("afterbegin", `
    <header class="appbar">
      <button class="ic-btn" id="btnLeft" aria-label="${back ? "Назад" : "Меню"}">${back ? icon.back : icon.menu}</button>
      <div class="appbar-title"><b>Arcade</b><small>мини-приложение · демо</small></div>
      <button class="ic-btn" id="btnMore" aria-label="Ещё">${icon.dots}</button>
    </header>`);

  body.insertAdjacentHTML("beforeend", `
    <div class="overlay" id="drawerOv"></div>
    <aside class="drawer" id="drawer" aria-label="Меню">
      <button class="ic-btn drawer-close" id="drawerClose" aria-label="Закрыть">${icon.close}</button>
      <a class="brand" href="index.html">${crown(30)}<span>ARCADE<i>.</i></span></a>
      <div class="balance-pill"><b data-balance></b><button class="plus" data-topup aria-label="Пополнить демо-баланс">${icon.plus}</button></div>
      <nav class="drawer-nav">
        <a class="dn ${page === "home" ? "active" : ""}" href="index.html"><span class="ri">${icon.home}</span>Главная</a>
        <button class="dn dn-toggle" id="gamesToggle" aria-expanded="true"><span class="ri">${icon.gamepad}</span>Игры<span class="chev">${icon.chevron}</span></button>
        <div class="dn-sub" id="gamesSub">${GAMES.map((g) => `<a href="${g.href}" class="${page === g.id ? "active" : ""}">${g.name}</a>`).join("")}</div>
        <a class="dn" href="account.html#bonus"><span class="ri">${icon.gift}</span>Бонусы</a>
        <a class="dn" href="account.html#rating"><span class="ri">${icon.trophy}</span>Рейтинг</a>
        <a class="dn" href="account.html#history"><span class="ri">${icon.history}</span>История игр</a>
        <a class="dn" href="account.html#profile"><span class="ri">${icon.user}</span>Личный кабинет</a>
      </nav>
    </aside>`);

  if (nav) {
    app.insertAdjacentHTML("afterend", `<nav class="bottom-nav" aria-label="Основная навигация"><div class="bn-inner">${NAV.map((n) =>
      `<a href="${n.href}" data-nav="${n.key}"><span class="bn-ic">${icon[n.icon]}</span><span>${n.label}</span></a>`).join("")}</div></nav>`);
    const setActive = () => {
      const h = location.hash;
      const key = page === "account" ? (h === "#bonus" ? "bonus" : "profile") : h === "#games" ? "games" : "home";
      $$(".bottom-nav a").forEach((a) => a.classList.toggle("active", a.dataset.nav === key));
    };
    setActive();
    window.addEventListener("hashchange", setActive);
  }

  const drawer = $("#drawer"), ov = $("#drawerOv");
  const toggle = (open) => { drawer.classList.toggle("open", open); ov.classList.toggle("show", open); document.body.classList.toggle("no-scroll", open); };
  $("#btnLeft").addEventListener("click", () => (back ? (location.href = "index.html") : toggle(true)));
  $("#drawerClose").addEventListener("click", () => toggle(false));
  ov.addEventListener("click", () => toggle(false));
  $("#gamesToggle").addEventListener("click", (e) => { const open = e.currentTarget.getAttribute("aria-expanded") !== "true"; e.currentTarget.setAttribute("aria-expanded", open); $("#gamesSub").classList.toggle("collapsed", !open); });
  $$("#drawer a").forEach((a) => a.addEventListener("click", () => toggle(false)));
  $("#btnMore").addEventListener("click", openMore);
  document.addEventListener("click", (e) => { if (e.target.closest("[data-topup]")) { toggle(false); openTopUp(); } });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { toggle(false); closeSheet(); } });

  wallet.on(bind);
  bind();

  if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}

/* ───── Компонент «Ставка» ───── */
export class BetControl {
  constructor(host, { min = 10, max = Infinity, value = 100, onChange = () => {} } = {}) {
    this.min = min; this.max = max; this.onChange = onChange; this.locked = false;
    host.innerHTML = `
      <div class="bet-head"><span>Ставка</span><span class="virt">Виртуальные ₵</span></div>
      <div class="stepper">
        <button type="button" data-a="-" aria-label="Уменьшить ставку">−</button>
        <div class="field"><input type="text" inputmode="numeric" autocomplete="off" aria-label="Размер ставки" value="${value}"><span>₵</span></div>
        <button type="button" data-a="+" aria-label="Увеличить ставку">+</button>
      </div>
      <div class="chips"><button type="button" data-add="-100">−100</button><button type="button" data-add="-10">−10</button><button type="button" data-add="10">+10</button><button type="button" data-add="100">+100</button><button type="button" data-max class="gold">MAX</button></div>`;
    this.input = $("input", host);
    this.host = host;
    host.addEventListener("click", (e) => {
      if (this.locked) return;
      const b = e.target.closest("button"); if (!b) return;
      sfx.click();
      if (b.dataset.a) this.set(this.coins + (b.dataset.a === "+" ? 10 : -10));
      else if (b.dataset.add) this.set(this.coins + Number(b.dataset.add));
      else if ("max" in b.dataset) this.set(this.limit);
    });
    this.input.addEventListener("input", () => this.onChange(this));
    this.input.addEventListener("change", () => this.set(this.coins));
    this.input.addEventListener("focus", () => this.input.select());
    wallet.on(() => this.refresh());
  }
  get limit() { return Math.max(this.min, Math.min(this.max, Math.floor(wallet.balance / 100))); }
  get coins() { return clamp(Math.floor(Number(String(this.input.value).replace(/\D/g, "")) || this.min), this.min, this.limit); }
  get cents() { return this.coins * 100; }
  set(n) { this.input.value = clamp(Math.round(n), this.min, this.limit); this.onChange(this); }
  refresh() { if (Number(this.input.value) > this.limit) this.input.value = this.limit; this.onChange(this); }
  lock(v) { if (this.locked === v) return; this.locked = v; $$("button,input", this.host).forEach((el) => { el.disabled = v; }); }
}

export const fmtMult = (m) => (m >= 100 ? String(Math.round(m)) : m >= 10 ? String(Number(m.toFixed(1))) : String(Number(m.toFixed(2))));
export const gameIcon = (id) => art[id]();
export { wallet, fmt, icon, crown, art, GAMES };
