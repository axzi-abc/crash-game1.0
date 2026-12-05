const API_BASE = "https://devoted-embrace-production-fe555d84.up.railway.app";
const telegram = window.Telegram?.WebApp;

export function hasTelegramAccount() {
  return Boolean(telegram?.initData);
}

export async function accountApi(path, options = {}) {
  if (!telegram?.initData) throw new Error("Откройте игру через Telegram-бота.");
  const response = await fetch(API_BASE + path, {
    ...options,
    headers: {
      "X-Telegram-Init-Data": telegram.initData,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {})
    }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Ошибка сервера");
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
export const playDiceOnServer = (stakeCents, chancePercent) =>
  accountApi("/api/games/dice/play", { method: "POST", body: JSON.stringify({ stakeCents, chancePercent }) });
export const placeCrashBetOnServer = (stakeCents, startsInMs) =>
  accountApi("/api/games/crash/bet", { method: "POST", body: JSON.stringify({ stakeCents, startsInMs }) });
export const getCrashStateFromServer = () => accountApi("/api/games/crash/status");
export const cashOutCrashOnServer = () =>
  accountApi("/api/games/crash/cashout", { method: "POST", body: "{}" });

export const playRouletteOnServer = (stakeCents, choice) =>
  accountApi("/api/games/roulette/play", { method: "POST", body: JSON.stringify({ stakeCents, choice }) });
export const playPlinkoOnServer = (stakeCents, risk) =>
  accountApi("/api/games/plinko/play", { method: "POST", body: JSON.stringify({ stakeCents, risk }) });

export const playSlotsOnServer = (stakeCents) =>
  accountApi("/api/games/slots/spin", { method: "POST", body: JSON.stringify({ stakeCents }) });
