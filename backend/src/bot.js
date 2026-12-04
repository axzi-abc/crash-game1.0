import { Bot, InlineKeyboard } from "grammy";
import { pool } from "./db.js";

// Telegram allows only ONE getUpdates consumer per BOT_TOKEN. Two layers of protection:
//  1. In-process guard: startBot() is idempotent (a second call never creates a second Bot).
//  2. Cross-process guard: a PostgreSQL advisory lock. Every process that shares DATABASE_URL
//     (API service, bot worker, a local run pointed at the same DB) must hold the lock to poll,
//     so overlapping deploys wait in standby instead of triggering 409.
// A 409 that still happens while holding the lock means a process OUTSIDE this lock domain
// (different database, another host, another project) uses the same BOT_TOKEN.

const LOCK_POLL_MS = 3_000;
const RETRY_MIN_MS = 5_000;
const RETRY_MAX_MS = 300_000;

let current = null; // the single polling controller of this process

function createBot() {
  const bot = new Bot(process.env.BOT_TOKEN);
  bot.command("start", async (ctx) => {
    const keyboard = new InlineKeyboard().webApp("▶ Играть в ARCADE", process.env.MINI_APP_URL);
    await ctx.reply(
      "Добро пожаловать в ARCADE!\n\nCRASH и DICE, персональный виртуальный баланс и история игр. Реальных денег и платежей нет.",
      { reply_markup: keyboard }
    );
  });
  bot.command("help", (ctx) => ctx.reply("Нажми «Играть в ARCADE», чтобы открыть мини-приложение."));
  bot.catch((err) => console.error("Telegram bot update error:", err));
  return bot;
}

// Only the public bot id is used in the lock name; the token itself is never logged or stored.
function lockName() {
  return `arcade-telegram-polling:${String(process.env.BOT_TOKEN).split(":")[0]}`;
}

async function tryAcquireLock() {
  if (!process.env.DATABASE_URL) return { ok: true, client: null }; // local run without a database
  const client = await pool.connect();
  try {
    const { rows } = await client.query("SELECT pg_try_advisory_lock(hashtext($1)) AS ok", [lockName()]);
    if (rows[0].ok) return { ok: true, client };
    client.release();
    return { ok: false, client: null };
  } catch (error) {
    client.release(true);
    throw error;
  }
}

function wait(state, ms) {
  return new Promise((resolve) => {
    state.wake = resolve;
    state.timer = setTimeout(resolve, ms);
  });
}

async function pollingLoop(state) {
  let delay = RETRY_MIN_MS;
  let standbyLogged = false;

  while (!state.stopping) {
    let lock = { ok: false, client: null };
    try {
      lock = await tryAcquireLock();
      if (!lock.ok) {
        if (!standbyLogged) {
          console.log("Telegram polling: another instance holds the polling lock; standing by.");
          standbyLogged = true;
        }
        await wait(state, LOCK_POLL_MS);
        continue;
      }
      standbyLogged = false;
      if (state.stopping) break;

      const bot = createBot();
      state.bot = bot;
      // If the lock connection dies, Postgres frees the lock: stop polling and re-acquire.
      lock.client?.on("error", (error) => {
        console.error("Polling lock connection lost:", error.message);
        bot.stop().catch(() => {});
      });
      // Resolves only after bot.stop(); throws on fatal errors such as 401 or 409.
      await bot.start({
        onStart: () => {
          delay = RETRY_MIN_MS;
          console.log("Telegram bot is running (long polling).");
        }
      });
    } catch (error) {
      if (error?.error_code === 401) {
        console.error("Telegram rejected BOT_TOKEN (401). Polling will not be retried.");
        return;
      }
      if (error?.error_code === 409) {
        console.error(
          "Telegram 409 Conflict: a getUpdates consumer OUTSIDE this process and lock is using the same BOT_TOKEN " +
          `(another host, old deployment, local run or different database). Retrying in ${Math.round(delay / 1000)}s.`
        );
      } else {
        console.error("Telegram polling stopped:", error?.message || error);
      }
    } finally {
      state.bot = null;
      // release(true) destroys the connection, so Postgres frees the advisory lock immediately.
      lock.client?.release(true);
    }

    if (state.stopping) break;
    await wait(state, delay);
    delay = Math.min(delay * 2, RETRY_MAX_MS);
  }
}

export function startBot() {
  if (!process.env.BOT_TOKEN) {
    console.warn("BOT_TOKEN is not set; Telegram bot polling is disabled.");
    return null;
  }
  if (!process.env.MINI_APP_URL) {
    console.warn("MINI_APP_URL is not set; Telegram bot polling is disabled.");
    return null;
  }
  if (current) {
    console.warn("startBot() called again in the same process; ignored, polling is already managed.");
    return current;
  }

  const state = { stopping: false, bot: null, timer: null, wake: null, done: null };
  current = state; // set synchronously, before any await: no race between two startBot() calls
  state.done = pollingLoop(state).catch((error) => console.error("Telegram polling loop crashed:", error));
  return state;
}

// Call on SIGTERM so the old instance releases getUpdates and the lock during redeploys.
export async function stopBot() {
  if (!current) return;
  const state = current;
  state.stopping = true;
  clearTimeout(state.timer);
  state.wake?.();
  try {
    await state.bot?.stop();
  } catch (error) {
    console.error("Error while stopping Telegram bot:", error?.message || error);
  }
  await state.done;
}
