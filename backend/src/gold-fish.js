import {randomInt} from "node:crypto";
import {pool} from "./db.js";
import {initial,step} from "./gold-fish-rules.mjs";

export async function goldFishRound(id,input=null){
  const client=await pool.connect();
  const query=(sql,args=[id])=>client.query(sql,args);
  try{
    await query("BEGIN",[]);
    const user=(await query("SELECT balance_cents FROM users WHERE telegram_id=$1 FOR UPDATE")).rows[0];
    if(!user)throw Object.assign(new Error("Обновите профиль"),{status:404});
    let balance=Number(user.balance_cents);
    let state=(await query("SELECT state FROM gold_fish_rounds WHERE telegram_id=$1")).rows[0]?.state??initial();
    if(input){
      state=step(state,balance,input,randomInt);
      const delta=state.payout-(input.action==="cast"?state.stake:0);
      if(delta)await query("UPDATE users SET balance_cents=balance_cents+$2 WHERE telegram_id=$1",[id,delta]);
      balance+=delta;
      await query(`INSERT INTO gold_fish_rounds(telegram_id,state) VALUES($1,$2)
        ON CONFLICT(telegram_id) DO UPDATE SET state=EXCLUDED.state`,[id,JSON.stringify(state)]);
      if(!state.active)await query(`INSERT INTO game_history(telegram_id,game,stake_cents,payout_cents,multiplier,outcome)
        VALUES($1,'gold_fish',$2,$3,$4,$5)`,[id,state.stake,state.payout,state.payout/state.stake,state.payout?"win":"loss"]);
    }
    await query("COMMIT",[]);
    return {state,balance};
  }catch(e){
    await client.query("ROLLBACK").catch(()=>{});
    throw e;
  }finally{client.release()}
}
