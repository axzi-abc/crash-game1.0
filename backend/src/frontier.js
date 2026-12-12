import {randomInt} from "node:crypto";
import {pool} from "./db.js";
import {advance, initial, themes, upgrade} from "./frontier-rules.mjs";

export async function playFrontier(id, theme, input) {
  if (!themes.includes(theme)) throw Object.assign(new Error("Игра не найдена"), {status:404});
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const account = await client.query("SELECT balance_cents FROM users WHERE telegram_id=$1 FOR UPDATE",[id]);
    if (!account.rowCount) throw Object.assign(new Error("Аккаунт не найден"), {status:404});
    const balance = Number(account.rows[0].balance_cents);
    const saved = await client.query("SELECT state FROM frontier_slots WHERE telegram_id=$1 AND theme=$2",[id,theme]);
    const state = upgrade(saved.rows[0]?.state ?? initial(theme), theme);
    let result = {state,balance};
    if(input) {
      result = advance(state,balance,input,randomInt,theme);
      await client.query("UPDATE users SET balance_cents=$2 WHERE telegram_id=$1",[id,result.balance]);
      await client.query(`INSERT INTO frontier_slots(telegram_id,theme,state) VALUES($1,$2,$3)
        ON CONFLICT(telegram_id,theme) DO UPDATE SET state=EXCLUDED.state`,[id,theme,JSON.stringify(result.state)]);
      // A purchased series is a single history entry after its final spin.
      if (input.action !== "buy" && (!state.purchase || !result.state.left)) {
        const cost = state.purchase || result.cost;
        const payout = state.purchase ? result.state.earned : result.payout;
        await client.query(`INSERT INTO game_history(telegram_id,game,stake_cents,payout_cents,multiplier,outcome)
          VALUES($1,$2,$3,$4,$5,$6)`,[id,theme,cost,payout,payout/(cost || result.unit),payout ? "win":"loss"]);
      }
    }
    await client.query("COMMIT");
    return result;
  } catch(error) {
    await client.query("ROLLBACK").catch(()=>{});
    throw error;
  } finally { client.release(); }
}
