import {randomInt} from "node:crypto";
import {pool} from "./db.js";
import {roll, history} from "./limbo-rules.mjs";

// One versioned receipt per player. Both the worker and client take the user lock first.
export async function limboRound(id, input=null) {
  const client=await pool.connect();
  try {
    await client.query("BEGIN");
    const query=(sql,args=[id])=>client.query(sql,args);
    const user=(await query("SELECT balance_cents FROM users WHERE telegram_id=$1 FOR UPDATE")).rows[0];
    if(!user) throw Object.assign(new Error("Обновите профиль"),{status:404});
    let balance=Number(user.balance_cents);
    const saved=(await query("SELECT * FROM limbo_rounds WHERE telegram_id=$1")).rows[0];
    let version=saved?.version??0, round=saved?.receipt??null;
    let due=saved?.due_at;
    let recent=saved?.recent??[];
    if(input){
      if(input.version!==version || due) throw Object.assign(new Error("Обновите раунд"),{status:409});
      round=roll(input,balance,randomInt);
      balance-=round.stake;
      version++;
      await query("UPDATE users SET balance_cents=balance_cents-$2 WHERE telegram_id=$1",[id,round.stake]);
      due=new Date(Date.now()+round.duration);
      await query(`INSERT INTO limbo_rounds(telegram_id,version,receipt,due_at) VALUES($1,$2,$3,$4)
        ON CONFLICT(telegram_id) DO UPDATE SET version=$2,receipt=$3,due_at=$4`,[id,version,JSON.stringify(round),due]);
    } else if(due && +due<=Date.now()){
      const {stake,payout,target}=round;
      recent=history(recent,round);
      await query("UPDATE users SET balance_cents=balance_cents+$2 WHERE telegram_id=$1",[id,payout]);
      await query(`INSERT INTO game_history(telegram_id,game,stake_cents,payout_cents,multiplier,outcome)
        VALUES($1,'limbo',$2,$3,$4,$5)`,[id,stake,payout,payout?target/100:0,payout?"win":"loss"]);
      await query("UPDATE limbo_rounds SET due_at=NULL,recent=$2 WHERE telegram_id=$1",[id,JSON.stringify(recent)]);
      balance+=payout;
      due=null;
    }
    await client.query("COMMIT");
    return {balance,version,round,recent,pending:!!due,remaining:due?Math.max(0,+due-Date.now()):0};
  } catch(error){
    await client.query("ROLLBACK").catch(()=>{});
    throw error;
  } finally {client.release()}
}

export async function settleLimbos(){
  const {rows}=await pool.query("SELECT telegram_id FROM limbo_rounds WHERE due_at < now()-interval '5 seconds' ORDER BY due_at LIMIT 100");
  for(const row of rows) await limboRound(row.telegram_id);
}
