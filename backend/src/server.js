import "dotenv/config";
import express from "express";
import helmet from "helmet";
import { pool, initializeDatabase } from "./db.js";
import { verifyTelegramInitData } from "./telegram-auth.js";
import { startBot, stopBot } from "./bot.js";
import { playDice, placeCrashBet, getCrashState, cashOutCrash, playRoulette, playPlinko } from "./games.js";

const app = express();
const PORT = Number(process.env.PORT || 3000);

// Log request metadata only. Never log Telegram initData, bot tokens, or request bodies.
app.use((req, res, next) => {
  const startedAt = Date.now();
  res.on("finish", () => {
    console.log(`HTTP ${req.method} ${req.path} -> ${res.statusCode} (${Date.now() - startedAt}ms) origin=${req.headers.origin || "none"}`);
  });
  next();
});

// Normalize configured origins so a trailing slash cannot break CORS matching.
const normalizeOrigin = (value) => value.trim().replace(/\/+$/, "");
const allowedOrigins = (process.env.ALLOWED_ORIGINS || process.env.MINI_APP_URL || "")
  .split(",").map(normalizeOrigin).filter(Boolean);

app.use((req, res, next) => {
  const origin = req.headers.origin ? normalizeOrigin(req.headers.origin) : undefined;
  const originAllowed = !origin || allowedOrigins.includes("*") || allowedOrigins.includes(origin);

  if (origin && originAllowed) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Telegram-Init-Data");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  }

  if (req.method === "OPTIONS") {
    if (!originAllowed) {
      console.warn(`CORS blocked preflight: origin=${origin}; allowedOrigins=${allowedOrigins.join(",") || "(empty)"}`);
      return res.status(403).json({ error: "Origin not allowed by CORS" });
    }
    return res.sendStatus(204);
  }

  if (origin && !originAllowed) {
    console.warn(`CORS blocked request: method=${req.method} path=${req.path} origin=${origin}`);
    return res.status(403).json({ error: "Origin not allowed by CORS" });
  }

  next();
});

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(express.json({ limit: "32kb" }));

function telegramUser(req, res, next) {
  const initData = req.get("X-Telegram-Init-Data");
  const user = verifyTelegramInitData(initData, process.env.BOT_TOKEN);

  if (!user) {
    console.warn(
      `Telegram auth rejected: path=${req.path} initDataPresent=${Boolean(initData)} botTokenConfigured=${Boolean(process.env.BOT_TOKEN)} origin=${req.headers.origin || "none"}`
    );
    return res.status(401).json({ error: "Telegram authorization failed" });
  }

  req.telegramUser = user;
  next();
}

async function ensureUser(user) {
  const result = await pool.query(
    `INSERT INTO users (telegram_id, username, first_name)
     VALUES ($1, $2, $3)
     ON CONFLICT (telegram_id) DO UPDATE SET
       username = EXCLUDED.username,
       first_name = EXCLUDED.first_name,
       last_seen_at = NOW()
     RETURNING telegram_id, username, first_name, balance_cents, created_at`,
    [String(user.id), user.username || null, user.first_name || ""]
  );
  return result.rows[0];
}

app.get("/health", (_req, res) => res.json({ ok: true, service: "arcade-api" }));

app.post("/api/auth/telegram", telegramUser, async (req, res, next) => {
  try {
    const user = await ensureUser(req.telegramUser);
    res.json({ user: { id: String(user.telegram_id), username: user.username, firstName: user.first_name, balanceCents: Number(user.balance_cents) } });
  } catch (error) { next(error); }
});

app.get("/api/me", telegramUser, async (req, res, next) => {
  try {
    const user = await ensureUser(req.telegramUser);
    res.json({ id: String(user.telegram_id), username: user.username, firstName: user.first_name, balanceCents: Number(user.balance_cents) });
  } catch (error) { next(error); }
});

app.post("/api/games/dice/play", telegramUser, async (req, res, next) => {
  try {
    const result = await playDice(req.telegramUser.id, req.body || {});
    res.json(result);
  } catch (error) { next(error); }
});

app.post("/api/games/crash/bet", telegramUser, async (req, res, next) => {
  try {
    const result = await placeCrashBet(req.telegramUser.id, req.body || {});
    res.json(result);
  } catch (error) { next(error); }
});

app.get("/api/games/crash/status", telegramUser, async (req, res, next) => {
  try {
    const result = await getCrashState(req.telegramUser.id);
    res.json(result);
  } catch (error) { next(error); }
});

app.post("/api/games/crash/cashout", telegramUser, async (req, res, next) => {
  try {
    const result = await cashOutCrash(req.telegramUser.id);
    res.json(result);
  } catch (error) { next(error); }
});

app.post("/api/games/roulette/play", telegramUser, async (req,res,next) => { try { res.json(await playRoulette(req.telegramUser.id, req.body || {})); } catch(error) { next(error); } });
app.post("/api/games/plinko/play", telegramUser, async (req,res,next) => { try { res.json(await playPlinko(req.telegramUser.id, req.body || {})); } catch(error) { next(error); } });

app.get("/api/history", telegramUser, async (req, res, next) => {
  try {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const result = await pool.query(
      `SELECT id, game, stake_cents, payout_cents, multiplier, outcome, created_at
       FROM game_history WHERE telegram_id = $1
       ORDER BY created_at DESC LIMIT $2`,
      [String(req.telegramUser.id), limit]
    );
    res.json({ items: result.rows.map((row) => ({
      id: row.id, game: row.game, stakeCents: Number(row.stake_cents),
      payoutCents: Number(row.payout_cents), multiplier: row.multiplier,
      outcome: row.outcome, createdAt: row.created_at
    })) });
  } catch (error) { next(error); }
});

app.get("/api/leaderboard", async (_req, res, next) => {
  try {
    const result = await pool.query(
`SELECT username, first_name, balance_cents
       FROM users ORDER BY balance_cents DESC, created_at ASC LIMIT 50`
    );
    res.json({ items: result.rows.map((row, index) => ({
      rank: index + 1, username: row.username,
      displayName: row.username ? "@" + row.username : row.first_name || "Игрок",
      balanceCents: Number(row.balance_cents)
    })) });
  } catch (error) { next(error); }
});

app.get("/api/admin/overview", telegramUser, async (req, res, next) => {
  if (!process.env.ADMIN_TELEGRAM_ID || String(req.telegramUser.id) !== String(process.env.ADMIN_TELEGRAM_ID)) {
    return res.status(403).json({ error: "Admin access required" });
  }
  try {
    const [users, games] = await Promise.all([
      pool.query("SELECT COUNT(*)::int AS total FROM users"),
      pool.query("SELECT COUNT(*)::int AS total FROM game_history")
    ]);
    res.json({ users: users.rows[0].total, games: games.rows[0].total });
  } catch (error) { next(error); }
});

app.use((error, req, res, _next) => {
  console.error(`API error: method=${req.method} path=${req.path}`, error);
  res.status(error.status || 500).json({ error: error.status ? error.message : "Internal server error" });
});

await initializeDatabase();

// RUN_BOT_IN_API=false: the API serves HTTP only and a separate bot worker
// (npm run start:bot) owns Telegram long polling. Default (unset/true) keeps the old behaviour.
if (process.env.RUN_BOT_IN_API === "false") {
  console.log("RUN_BOT_IN_API=false: Telegram polling is handled by the separate bot worker.");
} else {
  startBot();
}

const server = app.listen(PORT, () => console.log(`ARCADE API listening on ${PORT}`));

async function shutdown(signal) {
  console.log(`${signal} received, shutting down.`);
  const force = setTimeout(() => process.exit(1), 10_000);
  force.unref();
  server.close();
  await stopBot();
  await pool.end().catch(() => {});
  process.exit(0);
}
process.once("SIGTERM", () => void shutdown("SIGTERM"));
process.once("SIGINT", () => void shutdown("SIGINT"));
