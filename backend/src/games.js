import { randomInt } from "node:crypto";
import { pool } from "./db.js";

const EDGE = 0.03;
const GROWTH_RATE = 0.000075;
const MAX_MULTIPLIER = 10000;
const MIN_STAKE = 1000;
const MAX_STAKE = 100000000;

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function crashPoint() {
  const random = randomInt(0, 0x100000000) / 0x100000000;
  const raw = (1 - EDGE) / (1 - random);
  return Math.min(MAX_MULTIPLIER, Math.max(1, Math.floor(raw * 100) / 100));
}

async function transaction(telegramId, work) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      "SELECT telegram_id, balance_cents FROM users WHERE telegram_id = $1 FOR UPDATE",
      [String(telegramId)]
    );
    if (!result.rowCount) fail(404, "Аккаунт не найден. Перезапустите Mini App.");
    const value = await work(client, result.rows[0]);
    await client.query("COMMIT");
    return value;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

function validateStake(value) {
  const stake = Number(value);
  if (!Number.isSafeInteger(stake) || stake < MIN_STAKE || stake > MAX_STAKE) {
    fail(400, "Ставка должна быть от 10 до 1 000 000 виртуальных монет.");
  }
  return stake;
}

async function settleCrashLoss(client, telegramId, game) {
  await client.query("DELETE FROM active_crash_games WHERE telegram_id = $1", [String(telegramId)]);
  await client.query(
    `INSERT INTO game_history (telegram_id, game, stake_cents, payout_cents, multiplier, outcome)
     VALUES ($1, 'crash', $2, 0, $3, 'loss')`,
    [String(telegramId), game.stake_cents, game.crash_at]
  );
}

export async function playDice(telegramId, input) {
  const stake = validateStake(input.stakeCents);
  const chance = Number(input.chancePercent);
  if (!Number.isInteger(chance) || chance < 10 || chance > 90) fail(400, "Вероятность должна быть от 10 до 90%.");
  return transaction(telegramId, async (client, user) => {
    const currentBalance = Number(user.balance_cents);
    if (stake > currentBalance) fail(409, "Недостаточно средств.");
    const roll = randomInt(1, 101);
    const win = roll <= chance;
    const multiplier = (1 - EDGE) / (chance / 100);
    const payout = win ? Math.floor(stake * Math.floor(multiplier * 100) / 100) : 0;
    const updated = await client.query(
      "UPDATE users SET balance_cents = balance_cents - $2 + $3 WHERE telegram_id = $1 RETURNING balance_cents",
      [String(telegramId), stake, payout]
    );
    await client.query(
      `INSERT INTO game_history (telegram_id, game, stake_cents, payout_cents, multiplier, outcome)
       VALUES ($1, 'dice', $2, $3, $4, $5)`,
      [String(telegramId), stake, payout, win ? multiplier : 0, win ? "win" : "loss"]
    );
    return {
      roll, win, stakeCents: stake, payoutCents: payout,
      multiplier: win ? multiplier : 0,
      balanceCents: Number(updated.rows[0].balance_cents)
    };
  });
}

export async function placeCrashBet(telegramId, input) {
  const stake = validateStake(input.stakeCents);
  const startsInMs = Number(input.startsInMs);
  if (!Number.isInteger(startsInMs) || startsInMs < 0 || startsInMs > 10000) {
    fail(400, "Некорректное время начала раунда.");
  }
  return transaction(telegramId, async (client, user) => {
    const active = await client.query(
      "SELECT * FROM active_crash_games WHERE telegram_id = $1 FOR UPDATE",
      [String(telegramId)]
    );
    if (active.rowCount) {
      const existing = active.rows[0];
      const crashAtMs = new Date(existing.starts_at).getTime() + Math.log(Number(existing.crash_at)) / GROWTH_RATE;
      if (Date.now() >= crashAtMs) {
        await settleCrashLoss(client, telegramId, existing);
      } else {
        fail(409, "У вас уже есть активная ставка в CRASH.");
      }
    }
    const balance = Number(user.balance_cents);
    if (stake > balance) fail(409, "Недостаточно средств.");
    const crashAt = crashPoint();
    const inserted = await client.query(
      `INSERT INTO active_crash_games (telegram_id, stake_cents, crash_at, starts_at)
       VALUES ($1, $2, $3, NOW() + ($4 * INTERVAL '1 millisecond'))
       RETURNING starts_at`,
      [String(telegramId), stake, crashAt, startsInMs]
    );
    const updated = await client.query(
      "UPDATE users SET balance_cents = balance_cents - $2 WHERE telegram_id = $1 RETURNING balance_cents",
      [String(telegramId), stake]
    );
    return {
      stakeCents: stake,
      startsAt: new Date(inserted.rows[0].starts_at).getTime(),
      serverNow: Date.now(),
      balanceCents: Number(updated.rows[0].balance_cents)
    };
  });
}

export async function getCrashState(telegramId) {
  return transaction(telegramId, async (client, user) => {
    const result = await client.query(
      "SELECT stake_cents, crash_at, starts_at FROM active_crash_games WHERE telegram_id = $1 FOR UPDATE",
      [String(telegramId)]
    );
    const balanceCents = Number(user.balance_cents);
    if (!result.rowCount) return { bet: null, balanceCents };
    const game = result.rows[0];
    const startsAt = new Date(game.starts_at).getTime();
    const serverNow = Date.now();
    const elapsedMs = Math.max(0, serverNow - startsAt);
    const crashAt = Number(game.crash_at);
    if (serverNow >= startsAt + Math.log(crashAt) / GROWTH_RATE) {
      await settleCrashLoss(client, telegramId, game);
      return { bet: null, balanceCents, outcome: "loss", multiplier: crashAt };
    }
    return {
      bet: {
        stakeCents: Number(game.stake_cents),
        startsAt,
        phase: serverNow < startsAt ? "countdown" : "running",
        elapsedMs,
        multiplier: Math.min(crashAt, Math.exp(elapsedMs * GROWTH_RATE))
      },
      balanceCents,
      serverNow
    };
  });
}

export async function cashOutCrash(telegramId) {
  return transaction(telegramId, async (client, user) => {
    const result = await client.query(
      "SELECT stake_cents, crash_at, starts_at FROM active_crash_games WHERE telegram_id = $1 FOR UPDATE",
      [String(telegramId)]
    );
    if (!result.rowCount) fail(409, "Активная ставка не найдена.");
    const game = result.rows[0];
    const startsAt = new Date(game.starts_at).getTime();
    const now = Date.now();
    if (now < startsAt) fail(409, "Раунд ещё не начался.");
    const elapsedMs = now - startsAt;
    const multiplier = Math.exp(elapsedMs * GROWTH_RATE);
    const crashAt = Number(game.crash_at);
    if (multiplier >= crashAt) {
      await settleCrashLoss(client, telegramId, game);
      return { outcome: "loss", multiplier: crashAt, crashAt, payoutCents: 0, balanceCents: Number(user.balance_cents) };
    }
    const finalMultiplier = Math.floor(multiplier * 100) / 100;
    const stake = Number(game.stake_cents);
    const payout = Math.floor(stake * finalMultiplier);
    const updated = await client.query(
      "UPDATE users SET balance_cents = balance_cents + $2 WHERE telegram_id = $1 RETURNING balance_cents",
      [String(telegramId), payout]
    );
    await client.query("DELETE FROM active_crash_games WHERE telegram_id = $1", [String(telegramId)]);
    await client.query(
      `INSERT INTO game_history (telegram_id, game, stake_cents, payout_cents, multiplier, outcome)
       VALUES ($1, 'crash', $2, $3, $4, 'win')`,
      [String(telegramId), stake, payout, finalMultiplier]
    );
    return {
      outcome: "win", multiplier: finalMultiplier, crashAt, payoutCents: payout,
      balanceCents: Number(updated.rows[0].balance_cents)
    };
  });
}
