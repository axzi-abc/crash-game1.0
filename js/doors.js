import { accountApi, hasTelegramAccount } from "./game-account.js";
import { steps, maxStake, minStake, multiplier, start, move, view } from "../backend/src/doors-rules.mjs?v=1";

const byId = id => document.getElementById(id);
const live = hasTelegramAccount();
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const money = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
const coins = amount => money.format(amount / 100) + " ₵";
const factor = step => money.format(step ? multiplier(step) : 1) + "×";
const modeButtons = [...document.querySelectorAll("[data-mode]")].filter(node => node.tagName === "BUTTON");
const demoKey = "arcade.doors.v1";

let demo = { round: null, balance: 100000 };
if (!live) {
  byId("wallet").textContent = "Локальный баланс";
  try {
    const saved = JSON.parse(sessionStorage.getItem(demoKey));
    if (Number.isSafeInteger(saved?.balance)) demo = saved;
  } catch {}
}
let state = view(null, 0);
let mode = "doors";
let ready = false;
let busy = false;
let pending = null;
let reveal = null;
let errorMessage = "";

function makeChoice(style, side, row) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "choice " + style;
  button.setAttribute("aria-label", style === "door"
    ? (side === 0 ? "Левая дверь" : "Правая дверь")
    : (side === 0 ? "Левая плита, шаг " : "Правая плита, шаг ") + (row + 1));
  if (style === "door") {
    const leaf = document.createElement("span");
    leaf.className = "leaf";
    button.append(leaf);
  }
  button.addEventListener("click", () => {
    if (!active() || busy || !ready || (row !== null && row !== state.step)) return;
    void perform("pick", side);
  });
  return button;
}

const doors = [0, 1].map(side => makeChoice("door", side, null));
byId("doorway").append(...doors);
const bridge = Array.from({ length: steps }, (_, step) => {
  const row = document.createElement("div");
  row.className = "bridge-row";
  row.style.setProperty("--span", 83 - step * 9 + "%");
  const tiles = [0, 1].map(side => makeChoice("glass", side, step));
  row.append(...tiles);
  byId("bridge").prepend(row);
  return tiles;
});

const active = () => state.phase === "playing";
const stake = () => {
  const value = byId("stake").value.trim().replace(",", ".");
  return /^\d{0,5}(?:\.\d{1,2})?$/.test(value) ? Math.round(Number(value) * 100) : NaN;
};

function mark(button, outcome, available, waiting) {
  button.disabled = !available;
  button.classList.toggle("ready", available);
  button.classList.toggle("pending", waiting);
  button.classList.toggle("safe", outcome === "safe");
  button.classList.toggle("trap", outcome === "trap");
}

function render() {
  const sameMode = state.mode === mode;
  const phase = sameMode ? state.phase : "idle";
  const step = sameMode ? state.step : 0;
  const history = sameMode ? state.history : [];
  const valid = stake() >= minStake && stake() <= Math.min(state.balanceCents, maxStake);
  byId("scene").dataset.mode = mode;
  byId("scene").dataset.phase = phase;
  byId("doorway").hidden = mode !== "doors";
  byId("bridge").hidden = mode !== "bridge";
  byId("balance").textContent = ready ? coins(state.balanceCents) : "—";
  byId("step").textContent = step + " / " + steps;
  byId("factor").textContent = phase === "lost" ? "0×" : factor(step);
  byId("next").textContent = (phase === "idle" || active()) ? "Следом " + factor(step + 1) : "";
  for (const button of modeButtons) {
    button.disabled = busy || active();
    button.setAttribute("aria-pressed", String(mode === button.dataset.mode));
  }
  for (const id of ["stake", "half", "double"]) byId(id).disabled = busy || active();
  const canPick = active() && !busy && ready;
  for (const side of [0, 1]) {
    const shown = reveal ?? (!active() ? history.at(-1) : null);
    mark(doors[side], shown?.side === side ? (shown.safe === side ? "safe" : "trap") : "",
      canPick && mode === "doors", pending === side);
    bridge.forEach((row, i) => {
      const chosen = history[i];
      mark(row[side], chosen?.side === side ? (chosen.safe === side ? "safe" : "trap") : "",
        canPick && mode === "bridge" && i === step, pending === side && i === step);
    });
  }

  byId("status").textContent = errorMessage || (pending !== null ? "Проверяем выбор…" :
    phase === "lost" ? (mode === "bridge" ? "Плита разбилась" : "За дверью ловушка") :
    phase === "won" || phase === "finished" ? "Зачислено " + coins(state.payoutCents) :
    active() ? (mode === "bridge" ? "Выберите плиту" : "Выберите дверь") :
    "Выберите режим и сумму ставки");

  const play = byId("play");
  play.disabled = busy || (ready && (active() ? !step : !valid));
  if (!ready) play.textContent = busy ? "Загрузка…" : "Обновить";
  else if (active()) play.textContent = step ? "Забрать " + coins(state.payoutCents) : "Сделайте выбор";
  else if (!valid) play.textContent = stake() > state.balanceCents ? "Мало монет" : "Проверьте ставку";
  else play.textContent = phase === "idle" ? "Начать" : "Новый раунд";
}

function localAction(action, input) {
  if (action === "start") {
    demo.round = start(demo.round, demo.balance, input, crypto.randomUUID(), () => crypto.getRandomValues(new Uint8Array(1))[0] & 1);
    demo.balance -= demo.round.stakeCents;
  } else if (action !== "state") {
    move(demo.round, action, input);
    if (demo.round.phase !== "playing") demo.balance += view(demo.round, demo.balance).payoutCents;
  }
  try { sessionStorage.setItem(demoKey, JSON.stringify(demo)); } catch {}
  return view(demo.round, demo.balance);
}

async function request(action, input) {
  if (!live) return localAction(action, input);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  try {
    return await accountApi("/api/games/doors/" + action, {
      signal: controller.signal,
      cache: "no-store",
      ...(action === "state" ? {} : { method: "POST", body: JSON.stringify(input) })
    });
  } finally { clearTimeout(timeout); }
}

async function perform(action, side) {
  if (busy) return;
  busy = true;
  errorMessage = "";
  pending = action === "pick" ? side : null;
  render();
  try {
    state = await request(action, { roundId: state.roundId, step: state.step, stakeCents: stake(), mode, side });
    ready = true;
    if (state.mode) mode = state.mode;
    if (action === "pick") {
      pending = null;
      reveal = state.history.at(-1);
      render();
      if (mode === "doors" && active() && !reducedMotion.matches) {
        await new Promise(resolve => setTimeout(resolve, 460));
      }
    }
  } catch (error) {
    errorMessage = error.name === "AbortError" || error instanceof TypeError
      ? "Связь прервалась. Обновляем раунд…" : error.message;
    pending = null;
    if (live && action !== "state") {
      render();
      try {
        state = await request("state");
        if (state.mode) mode = state.mode;
        errorMessage = "Раунд синхронизирован";
      } catch {
        ready = false;
        errorMessage = "Связь недоступна. Нажмите «Обновить»";
      }
    } else if (action === "state") {
      ready = false;
      errorMessage = "Не удалось загрузить баланс. Нажмите «Обновить»";
    }
  } finally {
    pending = reveal = null;
    busy = false;
    render();
  }
}

for (const button of modeButtons) button.onclick = () => {
  mode = button.dataset.mode;
  errorMessage = "";
  render();
};
byId("play").onclick = () => void perform(!ready ? "state" : active() ? "finish" : "start");
byId("stake").oninput = render;
for (const [id, ratio] of [["half", 0.5], ["double", 2]]) {
  byId(id).onclick = () => {
    const adjusted = Math.max(minStake, Math.min(maxStake, Math.round((stake() || minStake) * ratio)));
    byId("stake").value = String(adjusted / 100);
    render();
  };
}
document.addEventListener("visibilitychange", () => document.body.classList.toggle("paused", document.hidden));
void perform("state");
