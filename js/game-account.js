const API_BASE = "https://devoted-embrace-production-fe555d84.up.railway.app";
const telegram = window.Telegram?.WebApp;

export function hasTelegramAccount() {
  return Boolean(telegram?.initData);
}

export async function accountApi(path, options = {}) {
  if (!telegram?.initData) throw new Error("Не удалось подтвердить игровую сессию.");
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if(options.signal?.aborted)cancel();
  options.signal?.addEventListener("abort",cancel,{once:true});
  const timer = setTimeout(cancel,12000);
  try {
  const response = await fetch(API_BASE + path, {
    ...options, signal:controller.signal, cache:"no-store",
    headers: {
      "X-Telegram-Init-Data": telegram.initData,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {})
    }
  });
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error || `Ошибка сервера (HTTP ${response.status})`);
    error.status = response.status;
    throw error;
  }
  return data;
  } finally {clearTimeout(timer);options.signal?.removeEventListener("abort",cancel);}
}

export async function loadServerBalance() {
  if (!hasTelegramAccount()) return null;
  const data = await accountApi("/api/me");
  const balance = Number(data.balanceCents);
  if (!Number.isSafeInteger(balance) || balance < 0) throw new Error("Сервер вернул некорректный баланс");
  return balance;
}

export const refreshAccount = () => accountApi("/api/me");
export const playDiceOnServer = (stakeCents) =>
  accountApi("/api/games/dice/play", { method: "POST", body: JSON.stringify({ stakeCents }) });
export async function playCoinFlipOnServer(stakeCents, choice) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);
  try {
    return await accountApi("/api/games/coin-flip/play", {
      method: "POST",
      body: JSON.stringify({ stakeCents, choice }),
      signal: controller.signal
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("Сервер не подтвердил результат за 12 секунд. Проверь баланс и историю перед повторной ставкой.");
    }
    if (error instanceof TypeError) {
      throw new Error("Не удалось связаться с игровым сервером. Проверь соединение и баланс перед повторной ставкой.");
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}
export const placeCrashBetOnServer = (stakeCents, startsInMs, slot, roundKey, target) =>
  accountApi("/api/games/crash/bet",{method:"POST",body:JSON.stringify({stakeCents,startsInMs,slot,roundKey,target})});
export const getCrashStateFromServer = key =>
  accountApi("/api/games/crash/status"+(key?"?roundKey="+encodeURIComponent(key):""));
export const cashOutCrashOnServer = (slot,roundKey) =>
  accountApi("/api/games/crash/cashout",{method:"POST",body:JSON.stringify({slot,roundKey})});

export const playRouletteOnServer = (stakeCents, choice) =>
  accountApi("/api/games/roulette/play", { method: "POST", body: JSON.stringify({ stakeCents, choice }) });
export const loadRouletteHistory = (limit = 12) => accountApi("/api/history?limit=" + encodeURIComponent(limit));
export const loadAltrState = () => accountApi("/api/games/altr/state");
export const playAltrOnServer = (stakeCents) =>
  accountApi("/api/games/altr/play", { method: "POST", body: JSON.stringify({ stakeCents }) });
export const playPlinkoOnServer = (stakeCents, risk, ballCount = 1) =>
  accountApi("/api/games/plinko/play", { method: "POST", body: JSON.stringify({ stakeCents, risk, ballCount }) });
export const loadPlinkoHistory = (limit = 8) => accountApi("/api/history?group=plinko&limit=" + encodeURIComponent(limit));

export const playSlotsOnServer = (stakeCents) =>
  accountApi("/api/games/slots/spin", { method: "POST", body: JSON.stringify({ stakeCents }) });

export const updateCrashTargetOnServer = (slot,roundKey,target) =>
  accountApi("/api/games/crash/target",{method:"POST",body:JSON.stringify({slot,roundKey,target})});
