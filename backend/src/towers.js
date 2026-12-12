import {randomInt,randomUUID} from "node:crypto";
import {pool} from "./db.js";
import {start,move,view,multiplier} from "./towers-rules.mjs";
const uid=String,num=Number;
function fail(code,msg){throw Object.assign(new Error(msg),{status:code})}
async function tx(id,work){const client=await pool.connect();try{await client.query("BEGIN");const r=await client.query("SELECT balance_cents FROM users WHERE telegram_id=$1 FOR UPDATE",[uid(id)]);if(!r.rowCount)fail(404,"Не найден аккаунт ARCADE");const result=await work(client,num(r.rows[0].balance_cents));await client.query("COMMIT");return result}catch(e){await client.query("ROLLBACK").catch(()=>{});throw e}finally{client.release()}}

function handle(id,action,input){
  return tx(id,async(c,balance)=>{
    const user=String(id);
    // Legacy free rounds have already credited every reward.
    const result=await c.query('SELECT id,mode,rows,floor,phase,target_floor AS target,stake_cents AS "stakeCents" FROM towers_rounds WHERE telegram_id=$1 AND stake_cents IS NOT NULL FOR UPDATE',[user]);
    let r=result.rows[0];
    if(r) r.stakeCents=Number(r.stakeCents);
    if(action==="state") return view(r,balance);
    if(action==="start"){
      if(input.version!==6) fail(409,"Обновите Towers для новых коэффициентов");
      r=start(r,balance,input,randomUUID(),randomInt);
      balance-=r.stakeCents;
    }else{
      move(r,action,input);
      if(r.phase!=="playing"){
        const {payoutCents,counts}=view(r,balance);
        balance+=payoutCents;
        await c.query(`INSERT INTO game_history(telegram_id,game,stake_cents,payout_cents,multiplier,outcome)
          VALUES($1,'towers',$2,$3,$4,$5)`,[user,r.stakeCents,payoutCents,payoutCents?multiplier(counts,r.floor):0,payoutCents?"win":"loss"]);
      }
    }
    if(!Number.isSafeInteger(balance)) fail(409,"Превышен лимит баланса");
    if(action==="start" || r.phase==="finished" || r.phase==="won")
      await c.query("UPDATE users SET balance_cents=$2 WHERE telegram_id=$1",[user,balance]);
    await c.query(`INSERT INTO towers_rounds(telegram_id,id,mode,rows,floor,phase,stake_cents,earned_cents,target_floor,updated_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,NOW()) ON CONFLICT(telegram_id) DO UPDATE SET
      id=EXCLUDED.id,mode=EXCLUDED.mode,rows=EXCLUDED.rows,floor=EXCLUDED.floor,phase=EXCLUDED.phase,
      stake_cents=EXCLUDED.stake_cents,target_floor=EXCLUDED.target_floor,earned_cents=EXCLUDED.earned_cents,updated_at=NOW()`,
      [user,r.id,r.mode,JSON.stringify(r.rows),r.floor,r.phase,r.stakeCents,r.phase==="playing"?0:view(r,balance).payoutCents,r.target]);
    return view(r,balance);
  });
}
export const towerState=id=>handle(id,"state");
export const towerStart=(id,input)=>handle(id,"start",input);
export const towerPick=(id,input)=>handle(id,"pick",input);
export const towerFinish=(id,input)=>handle(id,"finish",input);
