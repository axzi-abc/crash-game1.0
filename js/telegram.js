const API_BASE = "https://devoted-embrace-production-fe555d84.up.railway.app";
const tg = window.Telegram?.WebApp;
const root = document.querySelector(".hub-main");
const money = cents => (Number(cents || 0) / 100).toLocaleString("ru-RU", {minimumFractionDigits:2, maximumFractionDigits:2});
const node = (tag, cls, value) => { const el = document.createElement(tag); if (cls) el.className = cls; if (value !== undefined) el.textContent = value; return el; };

async function start() {
  const panel = node("section", "account-panel");
  const heading = node("div", "account-heading", "TELEGRAM / ЛИЧНЫЙ КАБИНЕТ");
  const status = node("p", "account-status", "Проверяем подключение…");
  panel.append(heading, status);
  root?.prepend(panel);

  if (!tg?.initData) {
    status.textContent = "Откройте ARCADE через Telegram-бота, чтобы войти в личный аккаунт.";
    return;
  }

  tg.ready();
  tg.expand();
  try {
    const response = await fetch(API_BASE + "/api/auth/telegram", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Telegram-Init-Data": tg.initData }
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Не удалось авторизоваться");
    const user = data.user;
    status.textContent = (user.firstName || user.username || "Игрок") + " · аккаунт подключён";
    const balance = node("div", "account-balance");
    balance.append(node("span", "", "Ваш отдельный баланс"), node("strong", "", money(user.balanceCents) + " ₵"));
    panel.append(balance);

    const actions = node("div", "account-actions");
    const historyButton = node("button", "", "История игр");
    const ratingButton = node("button", "", "Рейтинг");
    actions.append(historyButton, ratingButton);
    panel.append(actions);

    const details = node("div", "account-details");
    panel.append(details);
    historyButton.addEventListener("click", async () => {
      details.replaceChildren(node("h3", "", "Последние игры"));
      try {
        const result = await api("/api/history");
        if (!result.items.length) details.append(node("p", "", "Пока нет завершённых игр."));
        result.items.forEach(item => details.append(node("p", "account-row", item.game.toUpperCase() + " · " + item.outcome + " · ставка " + money(item.stakeCents) + " ₵")));
      } catch (e) { details.append(node("p", "", e.message)); }
    });
    ratingButton.addEventListener("click", async () => {
      details.replaceChildren(node("h3", "", "Топ игроков"));
      try {
        const result = await api("/api/leaderboard");
        result.items.forEach(item => details.append(node("p", "account-row", item.rank + ". " + item.displayName + " — " + money(item.balanceCents) + " ₵")));
      } catch (e) { details.append(node("p", "", e.message)); }
    });

    try {
      const admin = await api("/api/admin/overview");
      const adminBox = node("div", "admin-summary");
      adminBox.append(node("strong", "", "АДМИН-ПАНЕЛЬ"), node("p", "", "Игроков: " + admin.users + " · завершённых игр: " + admin.games));
      panel.append(adminBox);
    } catch { /* Non-admin accounts correctly receive 403. */ }
  } catch (error) {
    status.textContent = "Ошибка подключения к серверу: " + error.message;
    panel.classList.add("account-error");
  }
}

async function api(path) {
  const response = await fetch(API_BASE + path, { headers: { "X-Telegram-Init-Data": tg.initData } });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Ошибка API");
  return data;
}

start();
