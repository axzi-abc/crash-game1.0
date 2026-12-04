import "dotenv/config";
import { startBot, stopBot } from "./bot.js";
import { pool } from "./db.js";

// Dedicated Telegram bot worker: long polling only, no HTTP server.
// Run it as its own Railway service with start command `npm run start:bot`,
// and set RUN_BOT_IN_API=false on the API service.
console.log("ARCADE Telegram bot worker starting.");

if (!startBot()) {
  console.error("Bot worker cannot start: BOT_TOKEN and MINI_APP_URL must be set.");
  process.exit(1);
}

async function shutdown(signal) {
  console.log(`${signal} received, stopping Telegram bot.`);
  const force = setTimeout(() => process.exit(1), 10_000);
  force.unref();
  await stopBot();
  await pool.end().catch(() => {});
  process.exit(0);
}
process.once("SIGTERM", () => void shutdown("SIGTERM"));
process.once("SIGINT", () => void shutdown("SIGINT"));
