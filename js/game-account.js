const API_BASE = "https://devoted-embrace-production-fe555d84.up.railway.app";
const telegram = window.Telegram?.WebApp;

export function hasTelegramAccount() {
  return Boolean(telegram?.initData);
}

export async function accountApi(path, options = {}) {
  if (!telegram?.initData) throw new Error("Не удалось подтвердить игровую сессию.");
  const response = await fetch(API_BASE + path, {
    ...options,
    headers: {
      "X-Telegram-Init-Data": telegram.initData,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {})
    }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `Ошибка сервера (HTTP ${response.status})`);
    error.status = response.status;
    throw error;
  }
  return data;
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
export const placeCrashBetOnServer = (stakeCents, startsInMs) =>
  accountApi("/api/games/crash/bet", { method: "POST", body: JSON.stringify({ stakeCents, startsInMs }), signal: AbortSignal.timeout(12000) });
export const getCrashStateFromServer = () => accountApi("/api/games/crash/status");
export const cashOutCrashOnServer = (slot = 1, targetMultiplier = null) =>
  accountApi("/api/games/crash/cashout", { method: "POST", body: JSON.stringify({ slot, targetMultiplier }) });

export const playRouletteOnServer = (stakeCents, choice) =>
  accountApi("/api/games/roulette/play", { method: "POST", body: JSON.stringify({ stakeCents, choice }) });
export const loadRouletteHistory = (limit = 12) => accountApi("/api/history?limit=" + encodeURIComponent(limit));
export const loadAltrState = () => accountApi("/api/games/altr/state");
export const playAltrOnServer = (stakeCents) =>
  accountApi("/api/games/altr/play", { method: "POST", body: JSON.stringify({ stakeCents }) });
export const playPlinkoOnServer = (stakeCents, risk, ballCount = 1) =>
  accountApi("/api/games/plinko/play", { method: "POST", body: JSON.stringify({ stakeCents, risk, ballCount }) });
export const loadPlinkoHistory = (limit = 8) =>
  accountApi("/api/history?limit=" + encodeURIComponent(limit));

export const playSlotsOnServer = (stakeCents) =>
  accountApi("/api/games/slots/spin", { method: "POST", body: JSON.stringify({ stakeCents }) });
