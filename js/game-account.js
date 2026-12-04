const API_BASE = "https://devoted-embrace-production-fe555d84.up.railway.app";
const telegram = window.Telegram?.WebApp;

// Reads the authenticated account balance. Outside Telegram, the game keeps its local demo balance.
export async function loadServerBalance() {
  if (!telegram?.initData) return null;
  telegram.ready();
  const response = await fetch(API_BASE + "/api/me", {
    method: "GET",
    headers: { "X-Telegram-Init-Data": telegram.initData }
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Не удалось загрузить баланс аккаунта");
  const balance = Number(data.balanceCents);
  if (!Number.isSafeInteger(balance) || balance < 0) throw new Error("Сервер вернул некорректный баланс");
  return balance;
}
