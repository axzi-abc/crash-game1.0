import { randomInt, randomUUID } from "node:crypto";
import { pool } from "./db.js";
import { start, move, view, multiplier } from "./doors-rules.mjs";

export async function doors(id, action, input = {}) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const account = await client.query("SELECT balance_cents FROM users WHERE telegram_id=$1 FOR UPDATE", [id]);
    if (!account.rowCount) throw Object.assign(new Error("Аккаунт не найден"), { status: 404 });
    let balance = Number(account.rows[0].balance_cents);
    const latest = await client.query("SELECT round FROM doors_rounds WHERE telegram_id=$1", [id]);
    let round = latest.rows[0]?.round;
    if (action === "start") {
      round = start(round, balance, input, randomUUID(), randomInt);
      balance -= round.stakeCents;
    } else if (action !== "state") {
      move(round, action, input);
      if (round.phase !== "playing") {
        const { payoutCents } = view(round, balance);
        balance += payoutCents;
        await client.query(
          "INSERT INTO game_history(telegram_id,game,stake_cents,payout_cents,multiplier,outcome) VALUES($1,'doors',$2,$3,$4,$5)",
          [id, round.stakeCents, payoutCents, payoutCents ? multiplier(round.step) : 0, payoutCents ? "win" : "loss"]
        );
      }
    }
    if (action !== "state") {
      if (!Number.isSafeInteger(balance)) throw Object.assign(new Error("Превышен лимит баланса"), { status: 409 });
      if (balance !== Number(account.rows[0].balance_cents)) {
        await client.query("UPDATE users SET balance_cents=$2 WHERE telegram_id=$1", [id, balance]);
      }
      await client.query(
        "INSERT INTO doors_rounds(telegram_id,round) VALUES($1,$2) ON CONFLICT(telegram_id) DO UPDATE SET round=EXCLUDED.round",
        [id, JSON.stringify(round)]
      );
    }
    await client.query("COMMIT");
    return view(round, balance);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
