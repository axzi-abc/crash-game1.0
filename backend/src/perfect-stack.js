import {randomInt} from "node:crypto";
import {pool} from "./db.js";

const MIN_STAKE=1000,MAX_STAKE=1000000000,MAX_LEVEL=12;
const multiplier=level=>Math.round((1+level*.22)*100)/100;
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
const triangle=(elapsed,speed,phase)=>{const p=((Math.max(0,elapsed)*speed+phase)%2+2)%2;return (p<=1?p:2-p)*100};
function view(round){return round?{...round,position:triangle((Date.now()-round.startedAt)/1000,round.speed,round.phase)}:null}
async function tx(id,work){
 const c=await pool.connect();
 try{await c.query("BEGIN");const q=await c.query("SELECT * FROM users WHERE telegram_id=$1 FOR UPDATE",[String(id)]);if(!q.rowCount)fail(404,"Аккаунт не найден. Перезапустите Mini App.");const result=await work(c,q.rows[0]);await c.query("COMMIT");return result}
 catch(e){await c.query("ROLLBACK").catch(()=>{});throw e}finally{c.release()}
}
export async function perfectStack(id,action,input={}){
 return tx(id,async(c,user)=>{
  const key=String(id),balance=Number(user.balance_cents);
  const saved=(await c.query("SELECT state FROM perfect_stack_rounds WHERE telegram_id=$1 FOR UPDATE",[key])).rows[0];
  let round=saved?.state||null;
  if(action==="state")return {balanceCents:balance,round:view(round),serverNow:Date.now()};
  if(action==="start"){
   const stakeCents=Number(input.stakeCents);
   if(!Number.isSafeInteger(stakeCents)||stakeCents<MIN_STAKE||stakeCents>MAX_STAKE)fail(400,"Ставка должна быть от 10 до 10 000 000 виртуальных монет.");
   if(round)fail(409,"У тебя уже есть активная башня.");
   if(stakeCents>balance)fail(409,"Недостаточно виртуальных монет.");
   round={stakeCents,level:0,width:100,center:50,blocks:[],startedAt:Date.now(),speed:.58+randomInt(0,200)/1000,phase:randomInt(0,10000)/10000};
   await c.query("UPDATE users SET balance_cents=balance_cents-$2 WHERE telegram_id=$1",[key,stakeCents]);
   await c.query("INSERT INTO perfect_stack_rounds(telegram_id,state) VALUES($1,$2) ON CONFLICT(telegram_id) DO UPDATE SET state=$2",[key,JSON.stringify(round)]);
   return {balanceCents:balance-stakeCents,round,serverNow:Date.now()};
  }
  if(!round)fail(409,"Активная башня не найдена.");
  if(action==="place"){
   const x=triangle((Date.now()-round.startedAt)/1000,round.speed,round.phase);
   const left=Math.max(round.center-round.width/2,x-round.width/2);
   const right=Math.min(round.center+round.width/2,x+round.width/2);
   const overlap=Math.max(0,right-left);
   if(overlap<9){
    await c.query("INSERT INTO game_history(telegram_id,game,stake_cents,payout_cents,multiplier,outcome) VALUES($1,'perfect_stack',$2,0,0,'loss')",[key,round.stakeCents]);
    await c.query("DELETE FROM perfect_stack_rounds WHERE telegram_id=$1",[key]);
    return {success:false,balanceCents:balance,round:null,serverNow:Date.now()};
   }
   round.center=(left+right)/2;round.width=overlap;round.level++;
   round.blocks.push({center:round.center,width:round.width});
   const placed={center:round.center,width:round.width,level:round.level};
   if(round.level>=MAX_LEVEL){
    const payout=Math.floor(round.stakeCents*multiplier(round.level));
    await c.query("UPDATE users SET balance_cents=balance_cents+$2 WHERE telegram_id=$1",[key,payout]);
    await c.query("INSERT INTO game_history(telegram_id,game,stake_cents,payout_cents,multiplier,outcome) VALUES($1,'perfect_stack',$2,$3,$4,'win')",[key,round.stakeCents,payout,multiplier(round.level)]);
    await c.query("DELETE FROM perfect_stack_rounds WHERE telegram_id=$1",[key]);
    return {success:true,complete:true,placed,payoutCents:payout,balanceCents:balance+ payout,round:null,serverNow:Date.now()};
   }
   round.startedAt=Date.now();round.speed=.58+randomInt(0,200)/1000;round.phase=randomInt(0,10000)/10000;
   await c.query("UPDATE perfect_stack_rounds SET state=$2 WHERE telegram_id=$1",[key,JSON.stringify(round)]);
   return {success:true,placed,balanceCents:balance,round,serverNow:Date.now()};
  }
  if(action==="cashout"){
   if(round.level<1)fail(409,"Сначала построй хотя бы один этаж.");
   const payout=Math.floor(round.stakeCents*multiplier(round.level));
   await c.query("UPDATE users SET balance_cents=balance_cents+$2 WHERE telegram_id=$1",[key,payout]);
   await c.query("INSERT INTO game_history(telegram_id,game,stake_cents,payout_cents,multiplier,outcome) VALUES($1,'perfect_stack',$2,$3,$4,'win')",[key,round.stakeCents,payout,multiplier(round.level)]);
   await c.query("DELETE FROM perfect_stack_rounds WHERE telegram_id=$1",[key]);
   return {success:true,payoutCents:payout,balanceCents:balance+payout,round:null,serverNow:Date.now()};
  }
  fail(404,"Неизвестное действие.");
 });
}
