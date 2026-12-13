import {goldFishRound} from "./gold-fish.js";
import {hiloRound} from "./hilo.js";
import {limboRound,settleLimbos} from "./limbo.js";
import {upgradeRound,settleUpgrades} from "./upgrade.js";
import {perfectStack} from "./perfect-stack.js";
import {groups} from "./catalog.mjs";
import {playFrontier} from "./frontier.js";
import "dotenv/config";
import express from "express";
import helmet from "helmet";
import { pool, initializeDatabase } from "./db.js";
import { doors } from "./doors.js";
import {towerState,towerStart,towerPick,towerFinish} from "./towers.js";
import { verifyTelegramInitData } from "./telegram-auth.js";
import { startBot, stopBot } from "./bot.js";
import { updateCrashTarget, settleDueCrashes, handleMines, playDice, placeCrashBet, getCrashState, cashOutCrash, playRoulette, playPlinko, playSlots, buySlotsBonus, playFruitSlots, buyFruitSlotsBonus, playSakuraSlots, buySakuraSlotsBonus, playSakuraXSlots, buySakuraXBonus, getAltrState, playAltr, playCoinFlip } from "./games.js";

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
    if (/^\/api\/games\/(towers|doors|upgrade|limbo|hilo|gold-fish)\//.test(req.path)) res.setHeader("Access-Control-Max-Age","600");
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
     RETURNING telegram_id, username, first_name, balance_cents, cash_balance_cents, slots_free_spins, fruit_slots_free_spins, sakura_slots_free_spins, sakura_x_free_spins, sakura_x_bonus_total_spins, sakura_x_bonus_x, created_at`,
    [String(user.id), user.username || null, user.first_name || ""]
  );
  return result.rows[0];
}

app.get("/health", (_req, res) => res.json({ ok: true, service: "arcade-api" }));

app.post("/api/auth/telegram", telegramUser, async (req, res, next) => {
  try {
    const user = await ensureUser(req.telegramUser);
    res.json({ user: { id: String(user.telegram_id), username: user.username, firstName: user.first_name, balanceCents: Number(user.balance_cents), cashBalanceCents: Number(user.cash_balance_cents), freeSpins: Number(user.slots_free_spins || 0), fruitFreeSpins: Number(user.fruit_slots_free_spins || 0), sakuraFreeSpins: Number(user.sakura_slots_free_spins || 0), sakuraXFreeSpins: Number(user.sakura_x_free_spins || 0), sakuraXBonusTotal: Number(user.sakura_x_bonus_total_spins || 0), sakuraXXMarkers: Array.isArray(user.sakura_x_bonus_x) ? user.sakura_x_bonus_x : [], isAdmin: await hasAdminAccess(req.telegramUser.id), isOwner: isOwner(req.telegramUser.id) } });
  } catch (error) { next(error); }
});

app.get("/api/me", telegramUser, async (req, res, next) => {
  try {
    const user = await ensureUser(req.telegramUser);
    res.json({ id: String(user.telegram_id), username: user.username, firstName: user.first_name, balanceCents: Number(user.balance_cents), cashBalanceCents: Number(user.cash_balance_cents), freeSpins: Number(user.slots_free_spins || 0), fruitFreeSpins: Number(user.fruit_slots_free_spins || 0), sakuraFreeSpins: Number(user.sakura_slots_free_spins || 0), sakuraXFreeSpins: Number(user.sakura_x_free_spins || 0), sakuraXBonusTotal: Number(user.sakura_x_bonus_total_spins || 0), sakuraXXMarkers: Array.isArray(user.sakura_x_bonus_x) ? user.sakura_x_bonus_x : [], isAdmin: await hasAdminAccess(req.telegramUser.id), isOwner: isOwner(req.telegramUser.id) });
  } catch (error) { next(error); }
});

// Towers is a free arcade: no wager; each correct tile can earn shared virtual coins.
function doorsHandler(action) {
  return async (req, res, next) => {
    try {
      res.set("Cache-Control", "no-store");
      if (action === "state") await ensureUser(req.telegramUser);
      res.json(await doors(req.telegramUser.id, action, req.body ?? {}));
    } catch (error) { next(error); }
  };
}
app.get("/api/games/doors/state", telegramUser, doorsHandler("state"));
for (const action of ["start", "pick", "finish"]) {
  app.post("/api/games/doors/" + action, telegramUser, doorsHandler(action));
}
app.get("/api/games/towers/state",telegramUser,async(req,res,next)=>{try{await ensureUser(req.telegramUser);res.json(await towerState(req.telegramUser.id))}catch(e){next(e)}});
for(const [action,handler] of [["start",towerStart],["pick",towerPick],["finish",towerFinish]]){
  app.post("/api/games/towers/"+action,telegramUser,async(req,res,next)=>{try{res.json(await handler(req.telegramUser.id,req.body||{}))}catch(e){next(e)}});
}
app.post("/api/games/coin-flip/play", telegramUser, async (req, res, next) => {
  try { res.json(await playCoinFlip(req.telegramUser.id, req.body || {})); }
  catch (error) { next(error); }
});

app.get("/api/games/hilo/state",telegramUser,async(req,res,next)=>{
  try {
    await ensureUser(req.telegramUser);
    res.set("Cache-Control","no-store").json(await hiloRound(req.telegramUser.id));
  } catch(e){next(e)}
});
app.post("/api/games/hilo/play",telegramUser,async(req,res,next)=>{
  try {res.json(await hiloRound(req.telegramUser.id,req.body||{}))} catch(e){next(e)}
});

app.get("/api/games/gold-fish/state",telegramUser,async(req,res,next)=>{
  try {
    await ensureUser(req.telegramUser);
    res.set("Cache-Control","no-store").json(await goldFishRound(req.telegramUser.id));
  } catch(e){next(e)}
});
app.post("/api/games/gold-fish/play",telegramUser,async(req,res,next)=>{
  try {res.json(await goldFishRound(req.telegramUser.id,req.body||{}))} catch(e){next(e)}
});

app.get("/api/games/limbo/state",telegramUser,async(req,res,next)=>{
  try {
    await ensureUser(req.telegramUser);
    res.set("Cache-Control","no-store").json(await limboRound(req.telegramUser.id));
  } catch(e){next(e)}
});
app.post("/api/games/limbo/play",telegramUser,async(req,res,next)=>{
  try {res.json(await limboRound(req.telegramUser.id,req.body||{}))} catch(e){next(e)}
});

app.get("/api/games/upgrade/state",telegramUser,async(req,res,next)=>{
  try {
    await ensureUser(req.telegramUser);
    res.set("Cache-Control","no-store").json(await upgradeRound(req.telegramUser.id));
  } catch(e){next(e)}
});
app.post("/api/games/upgrade/play",telegramUser,async(req,res,next)=>{
  try {res.json(await upgradeRound(req.telegramUser.id,req.body||{}))} catch(e){next(e)}
});

app.get("/api/games/perfect-stack/state",telegramUser,async(req,res,next)=>{
  try{await ensureUser(req.telegramUser);res.set("Cache-Control","no-store").json(await perfectStack(req.telegramUser.id,"state"))}catch(e){next(e)}
});
for(const action of ["start","place","cashout"]){
  app.post("/api/games/perfect-stack/"+action,telegramUser,async(req,res,next)=>{
    try{res.json(await perfectStack(req.telegramUser.id,action,req.body||{}))}catch(e){next(e)}
  });
}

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
    const result = await getCrashState(req.telegramUser.id,req.query.roundKey||null);
    res.json(result);
  } catch (error) { next(error); }
});

app.post("/api/games/crash/target", telegramUser, async (req,res,next)=>{
  try{res.json(await updateCrashTarget(req.telegramUser.id,req.body||{}))}
  catch(error){next(error)}
});

app.post("/api/games/crash/cashout", telegramUser, async (req, res, next) => {
  try {
    const result = await cashOutCrash(req.telegramUser.id, req.body || {});
    res.json(result);
  } catch (error) { next(error); }
});

app.post("/api/games/roulette/play", telegramUser, async (req,res,next) => { try { res.json(await playRoulette(req.telegramUser.id, req.body || {})); } catch(error) { next(error); } });
app.get("/api/games/altr/state", telegramUser, async (req,res,next) => { try { res.json(await getAltrState(req.telegramUser.id)); } catch(error) { next(error); } });
app.post("/api/games/altr/play", telegramUser, async (req,res,next) => { try { res.json(await playAltr(req.telegramUser.id, req.body || {})); } catch(error) { next(error); } });
app.get("/api/games/mines/state", telegramUser, async (req, res, next) => {
  try {
    await ensureUser(req.telegramUser);
    res.json(await handleMines(req.telegramUser.id, "state"));
  } catch (error) { next(error); }
});
for (const action of ["start", "pick", "cashout"]) {
  app.post("/api/games/mines/" + action, telegramUser, async (req, res, next) => {
    try { res.json(await handleMines(req.telegramUser.id, action, req.body || {})); }
    catch (error) { next(error); }
  });
}

app.post("/api/games/plinko/play", telegramUser, async (req,res,next) => { try { res.json(await playPlinko(req.telegramUser.id, req.body || {})); } catch(error) { next(error); } });
app.post("/api/games/slots/spin", telegramUser, async (req,res,next) => { try { res.json(await playSlots(req.telegramUser.id, req.body || {})); } catch(error) { next(error); } });
app.post("/api/games/slots/buy-bonus", telegramUser, async (req,res,next) => { try { res.json(await buySlotsBonus(req.telegramUser.id, req.body || {})); } catch(error) { next(error); } });
async function frontierHandler(req,res,next) {
  try {
    const read = req.method === "GET" || req.method === "HEAD";
    if (read) await ensureUser(req.telegramUser);
    res.set("Cache-Control","no-store");
    // Reject stale six-reel clients before any balance or bonus change.
    if (!read && req.body?.cols !== 5) {
      return res.status(409).json({error:"Обновите страницу игры."});
    }
    res.json(await playFrontier(req.telegramUser.id,req.params.theme,read ? null : (req.body ?? {})));
  } catch(error) { next(error); }
}
app.route("/api/games/frontier/:theme").get(telegramUser,frontierHandler).post(telegramUser,frontierHandler);

app.post("/api/games/fruit-slots/spin", telegramUser, async (req,res,next) => { try { res.json(await playFruitSlots(req.telegramUser.id, req.body || {})); } catch(error) { next(error); } });
app.post("/api/games/fruit-slots/buy-bonus", telegramUser, async (req,res,next) => { try { res.json(await buyFruitSlotsBonus(req.telegramUser.id, req.body || {})); } catch(error) { next(error); } });
app.post("/api/games/sakura-slots/spin", telegramUser, async (req,res,next) => { try { res.json(await playSakuraSlots(req.telegramUser.id, req.body || {})); } catch(error) { next(error); } });
app.post("/api/games/sakura-slots/buy-bonus", telegramUser, async (req,res,next) => { try { res.json(await buySakuraSlotsBonus(req.telegramUser.id, req.body || {})); } catch(error) { next(error); } });
app.post("/api/games/classic/spin", telegramUser, async (req,res,next) => { try { res.json(await playSakuraXSlots(req.telegramUser.id, req.body || {})); } catch(error) { next(error); } });
app.post("/api/games/classic/buy-bonus", telegramUser, async (req,res,next) => { try { res.json(await buySakuraXBonus(req.telegramUser.id, req.body || {})); } catch(error) { next(error); } });

app.get("/api/history", telegramUser, async (req, res, next) => {
  try {
    const limit = Math.trunc(Math.min(50, Math.max(1, Number(req.query.limit) || 20)));
    const group=req.query.group||"all", cursor=req.query.cursor||null;
    if((group!=="all"&&!Object.hasOwn(groups,group))||(cursor&&!/^\d{1,19}$/.test(cursor)))
      return res.status(400).json({error:"Проверьте фильтр истории"});
    const result = await pool.query(
      `SELECT id, game, stake_cents, payout_cents, multiplier, outcome, pocket, created_at
       FROM game_history WHERE telegram_id=$1
         AND ($2::text[] IS NULL OR game=ANY($2))
         AND ($3::bigint IS NULL OR (created_at,id)<(SELECT created_at,id FROM game_history WHERE id=$3 AND telegram_id=$1))
       ORDER BY created_at DESC,id DESC LIMIT $4`,
      [String(req.telegramUser.id),group==="all"?null:groups[group],cursor,limit+1]
    );
    const hasMore=result.rows.length>limit;
    res.json({hasMore,nextCursor:hasMore?String(result.rows[limit-1].id):null,items: result.rows.slice(0,limit).map((row) => ({
      id: row.id, game: row.game, stakeCents: Number(row.stake_cents),
      payoutCents: Number(row.payout_cents), multiplier: row.multiplier,
      outcome: row.outcome, pocket: row.pocket === null ? null : Number(row.pocket), createdAt: row.created_at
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


function isOwner(telegramId) {
  return Boolean(process.env.ADMIN_TELEGRAM_ID) && String(telegramId) === String(process.env.ADMIN_TELEGRAM_ID);
}
async function hasAdminAccess(telegramId) {
  if (isOwner(telegramId)) return true;
  const result = await pool.query("SELECT 1 FROM admin_access WHERE telegram_id = $1", [String(telegramId)]);
  return result.rowCount > 0;
}
async function requireAdmin(req, res, next) {
  try {
    if (!(await hasAdminAccess(req.telegramUser.id))) return res.status(403).json({ error: "Admin access required" });
    next();
  } catch (error) { next(error); }
}
function requireOwner(req, res, next) {
  if (!isOwner(req.telegramUser.id)) return res.status(403).json({ error: "Owner access required" });
  next();
}
app.get("/api/admin/access", telegramUser, requireAdmin, requireOwner, async (_req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT a.telegram_id, u.username, u.first_name, a.granted_at
       FROM admin_access a JOIN users u ON u.telegram_id = a.telegram_id
       ORDER BY a.granted_at DESC`
    );
    res.json({ items: result.rows.map(row => ({
      telegramId: String(row.telegram_id), username: row.username, firstName: row.first_name, grantedAt: row.granted_at
    })) });
  } catch (error) { next(error); }
});
app.post("/api/admin/access", telegramUser, requireAdmin, requireOwner, async (req, res, next) => {
  try {
    const telegramId = String(req.body?.telegramId || "").trim();
    if (!/^\d{5,20}$/.test(telegramId)) return res.status(400).json({ error: "Некорректный Telegram ID." });
    if (isOwner(telegramId)) return res.status(400).json({ error: "Владелец уже имеет полный доступ." });
    const result = await pool.query(
      `INSERT INTO admin_access (telegram_id, granted_by)
       SELECT telegram_id, $2 FROM users WHERE telegram_id = $1
       ON CONFLICT (telegram_id) DO NOTHING
       RETURNING telegram_id`,
      [telegramId, String(req.telegramUser.id)]
    );
    if (!result.rowCount) {
      const exists = await pool.query("SELECT 1 FROM users WHERE telegram_id = $1", [telegramId]);
      if (!exists.rowCount) return res.status(404).json({ error: "Пользователь не найден. Он должен хотя бы один раз открыть приложение." });
      return res.status(409).json({ error: "У этого пользователя уже есть доступ администратора." });
    }
    res.json({ ok: true, telegramId });
  } catch (error) { next(error); }
});
app.delete("/api/admin/access/:telegramId", telegramUser, requireAdmin, requireOwner, async (req, res, next) => {
  try {
    const telegramId = String(req.params.telegramId || "").trim();
    if (!/^\d{5,20}$/.test(telegramId)) return res.status(400).json({ error: "Некорректный Telegram ID." });
    const result = await pool.query("DELETE FROM admin_access WHERE telegram_id = $1 RETURNING telegram_id", [telegramId]);
    if (!result.rowCount) return res.status(404).json({ error: "Выданный доступ не найден." });
    res.json({ ok: true, telegramId });
  } catch (error) { next(error); }
});

app.get("/api/admin/overview", telegramUser, requireAdmin, async (_req, res, next) => {
  try {
    const [users, games, ledger] = await Promise.all([
      pool.query("SELECT COUNT(*)::int AS total FROM users"),
      pool.query("SELECT COUNT(*)::int AS total FROM game_history"),
      pool.query("SELECT COUNT(*)::int AS total FROM balance_ledger")
    ]);
    res.json({ users: users.rows[0].total, games: games.rows[0].total, ledgerEntries: ledger.rows[0].total });
  } catch (error) { next(error); }
});
app.get("/api/admin/users", telegramUser, requireAdmin, async (req, res, next) => {
  try {
    const query = String(req.query.q || "").trim().slice(0, 80);
    const result = await pool.query(
      `SELECT telegram_id, username, first_name, balance_cents, cash_balance_cents, slots_free_spins, created_at, last_seen_at
       FROM users
       WHERE ($1 = '' OR telegram_id::text = $1 OR COALESCE(username,'') ILIKE '%' || $1 || '%' OR first_name ILIKE '%' || $1 || '%')
       ORDER BY last_seen_at DESC LIMIT 50`,
      [query]
    );
    res.json({ items: result.rows.map(row => ({
      telegramId: String(row.telegram_id), username: row.username, firstName: row.first_name,
      virtualBalanceCents: Number(row.balance_cents), cashBalanceCents: Number(row.cash_balance_cents),
      freeSpins: Number(row.slots_free_spins || 0), createdAt: row.created_at, lastSeenAt: row.last_seen_at
    })) });
  } catch (error) { next(error); }
});
app.post("/api/admin/balances/adjust", telegramUser, requireAdmin, async (req, res, next) => {
  const telegramId = String(req.body?.telegramId || "").trim();
  const wallet = String(req.body?.wallet || "");
  const amountCents = Number(req.body?.amountCents);
  const reason = String(req.body?.reason || "").trim().slice(0, 240);
  if (!/^\d{5,20}$/.test(telegramId) || !["virtual","cash"].includes(wallet) ||
      !Number.isSafeInteger(amountCents) || amountCents === 0 || Math.abs(amountCents) > 100000000000 ||
      !reason) return res.status(400).json({ error: "Проверьте ID, тип баланса, сумму и причину операции." });
  const column = wallet === "virtual" ? "balance_cents" : "cash_balance_cents";
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const locked = await client.query(`SELECT ${column} FROM users WHERE telegram_id = $1 FOR UPDATE`, [telegramId]);
    if (!locked.rowCount) { const error = new Error("Пользователь не найден."); error.status = 404; throw error; }
    const operationId=req.body.operationId;
    if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(operationId||"")){
      throw Object.assign(new Error("Обновите страницу перед операцией."),{status:400});
    }
    const prior=await client.query("SELECT * FROM balance_ledger WHERE admin_telegram_id=$1 AND operation_id=$2",[String(req.telegramUser.id),operationId]);
    if(prior.rowCount){
      const prev=prior.rows[0];
      if(String(prev.telegram_id)!==telegramId || prev.wallet!==wallet || Number(prev.amount_cents)!==amountCents || prev.reason!==reason)
        throw Object.assign(new Error("Номер операции уже использован."),{status:409});
      await client.query("COMMIT");
      return res.json({ok:true,telegramId,wallet,balanceCents:Number(prev.balance_after_cents),amountCents});
    }
    const before = Number(locked.rows[0][column]);
    const after = before + amountCents;
    if (!Number.isSafeInteger(after) || after < 0) { const error = new Error("Недостаточно средств для списания."); error.status = 409; throw error; }
    const updated = await client.query(`UPDATE users SET ${column} = $2 WHERE telegram_id = $1 RETURNING ${column}`, [telegramId, after]);
    await client.query(
      "INSERT INTO balance_ledger (telegram_id, admin_telegram_id, wallet, amount_cents, balance_after_cents, reason, operation_id) VALUES ($1,$2,$3,$4,$5,$6,$7)",
      [telegramId, String(req.telegramUser.id), wallet, amountCents, after, reason, operationId]
    );
    await client.query("COMMIT");
    res.json({ ok: true, telegramId, wallet, balanceCents: Number(updated.rows[0][column]), amountCents });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    next(error);
  } finally { client.release(); }
});
app.get("/api/admin/ledger", telegramUser, requireAdmin, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, telegram_id, wallet, amount_cents, balance_after_cents, reason, created_at
       FROM balance_ledger ORDER BY created_at DESC LIMIT 100`
    );
    res.json({ items: result.rows.map(row => ({
      id: row.id, telegramId: String(row.telegram_id), wallet: row.wallet,
      amountCents: Number(row.amount_cents), balanceAfterCents: Number(row.balance_after_cents),
      reason: row.reason, createdAt: row.created_at
    })) });
  } catch (error) { next(error); }
});

app.use((error, req, res, _next) => {
  console.error(`API error: method=${req.method} path=${req.path}`, error);
  res.status(error.status || 500).json({ error: error.status ? error.message : "Internal server error" });
});

await initializeDatabase();
let settling=false;
const crashTimer=setInterval(async()=>{
  if(settling)return;
  settling=true;
  try {await settleDueCrashes()} catch(error){console.error("Crash settlement",error.message)}
  finally{settling=false}
},1000);
crashTimer.unref();
let processingLimbos=false;
const limboTimer=setInterval(async()=>{
  if(processingLimbos) return;
  processingLimbos=true;
  try {await settleLimbos()} catch(e){console.error("Limbo settlement",e.message)}
  finally {processingLimbos=false}
},5000);
limboTimer.unref();

let processingUpgrades=false;
const upgradeTimer=setInterval(async()=>{
  if(processingUpgrades) return;
  processingUpgrades=true;
  try {await settleUpgrades()} catch(e){console.error("Upgrade settlement",e.message)}
  finally {processingUpgrades=false}
},5000);
upgradeTimer.unref();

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
  clearInterval(crashTimer);
  clearInterval(limboTimer);
  clearInterval(upgradeTimer);
  server.close();
  await stopBot();
  await pool.end().catch(() => {});
  process.exit(0);
}
process.once("SIGTERM", () => void shutdown("SIGTERM"));
process.once("SIGINT", () => void shutdown("SIGINT"));
