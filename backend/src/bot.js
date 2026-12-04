import { Bot, InlineKeyboard } from "grammy";

export function startBot() {
  if (!process.env.BOT_TOKEN) {
    console.warn("BOT_TOKEN is not set; Telegram bot polling is disabled.");
    return null;
  }
  if (!process.env.MINI_APP_URL) {
    console.warn("MINI_APP_URL is not set; Telegram bot polling is disabled.");
    return null;
  }

  const bot = new Bot(process.env.BOT_TOKEN);
  bot.command("start", async (ctx) => {
    const keyboard = new InlineKeyboard().webApp("▶ Играть в ARCADE", process.env.MINI_APP_URL);
    await ctx.reply(
      "Добро пожаловать в ARCADE!\\n\\nCRASH и DICE, персональный виртуальный баланс и история игр. Реальных денег и платежей нет.",
      { reply_markup: keyboard }
    );
  });
  bot.command("help", (ctx) => ctx.reply("Нажми «Играть в ARCADE», чтобы открыть мини-приложение."));
  bot.catch((err) => console.error("Telegram bot update error:", err));

  // Polling conflicts (409) must not crash the HTTP API process.
  void bot.start({ onStart: () => console.log("Telegram bot is running (long polling).") })
    .catch((error) => console.error("Telegram polling stopped:", error));

  return bot;
}
