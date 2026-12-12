import {crashPoint,multiplierAt,payoutCents,HOUSE_EDGE} from "./math.js";
import {hasTelegramAccount,loadServerBalance,updateCrashTargetOnServer,placeCrashBetOnServer,getCrashStateFromServer,cashOutCrashOnServer} from "./game-account.js?v=288";
export const Phase=Object.freeze({COUNTDOWN:"countdown",RUNNING:"running",CRASHED:"crashed"});
export class CrashEngine extends EventTarget{
 constructor({countdownMs=7000,growthRate=.000075,edge=HOUSE_EDGE,random=Math.random}={}){
  super();this.config={countdownMs,growthRate,edge,random};this.serverMode=hasTelegramAccount();
  this.phase=Phase.COUNTDOWN;this.round=0;this.deadline=0;this.startedAt=0;this.crashAt=1;this.multiplier=1;
  this.balance=this.serverMode?0:this.loadBalance();this.accountReady=!this.serverMode;this.bet=null;this.bets=[];this.history=[];this.timer=null;this.pending=false;
  this.epoch=0;this.roundKey=null;this.syncing=false;this.pauseAuto=()=>{};
  this.lastServerPoll=0;this.polling=false;this.serverCrashActive=false;
 }
 loadBalance(){try{const raw=localStorage.getItem("arcade-balance-cents");if(raw===null)return 100000;const saved=Number(raw);return Number.isSafeInteger(saved)&&saved>=0?saved:100000;}catch{return 100000;}}
 persistBalance(){if(this.serverMode)return;try{localStorage.setItem("arcade-balance-cents",String(this.balance));}catch{}}
 emit(type,detail={}){this.dispatchEvent(new CustomEvent(type,{detail:{...this.snapshot(),...detail}}));}
 snapshot(){return{phase:this.phase,round:this.round,balance:this.balance,bet:this.bets.find(b=>!b.cashedOut)||this.bets[0]||null,bets:this.bets.map(b=>({...b})),multiplier:this.multiplier,history:[...this.history],deadline:this.deadline,startedAt:this.startedAt,pending:this.pending,accountReady:this.accountReady};}
 async start(){
  if(this.timer||this.pending)return;
  if(this.serverMode){
   this.pending=true;this.emit("pending");
   try{await this.restoreServerState();this.accountReady=true;}
   catch(error){
    this.emit("error",{message:"Повторное подключение… "+error.message});
    setTimeout(()=>void this.start(),3000);
    return;
   }
   finally{this.pending=false;this.emit("balance");}
  }
  if(!this.bets.length&&this.phase!==Phase.CRASHED)this.beginCountdown();
  this.timer=setInterval(()=>this.tick(),40);
 }
 stop(){if(this.timer){clearInterval(this.timer);this.timer=null;}}
 beginCountdown(){
  this.roundKey=null;this.epoch++;
  this.phase=Phase.COUNTDOWN;this.round++;this.deadline=performance.now()+this.config.countdownMs;
  this.startedAt=0;this.multiplier=1;this.crashAt=crashPoint(this.config.random,this.config.edge);
  this.bet=null;this.bets=[];this.serverCrashActive=false;this.emit("countdown",{remaining:this.config.countdownMs});
 }
 applyServer(state){
  this.balance=state.balanceCents;
  this.roundKey=state.roundKey||null;
  this.bets=(state.bets||[]).map(b=>({slot:b.slot,stake:b.stakeCents,cashedOut:!!b.cashedOut,
    payout:b.payoutCents,at:b.cashoutMultiplier||0,target:b.target||null}));
  this.bet=this.bets[0]||null;
  const b=state.bet;
  this.serverCrashActive=!!b;
  if(!b){
   if(state.outcome){
    if(state.outcome==="win"&&state.crashAt&&this.phase===Phase.RUNNING){
     this.crashAt=state.crashAt;this.emit("balance");return;
    }
    this.crashAt=state.crashAt||state.multiplier;
    this.multiplier=this.crashAt;
    this.endRound();
   }
   return;
  }
  const old=this.phase;
  this.crashAt=Infinity;
  this.multiplier=b.multiplier;
  if(b.phase==="countdown"){
   this.phase=Phase.COUNTDOWN;
   this.deadline=performance.now()+Math.max(0,b.startsAt-state.serverNow);
  }else{
   this.phase=Phase.RUNNING;
   this.startedAt=performance.now()-b.elapsedMs;
  }
  if(old!==this.phase)this.emit(this.phase===Phase.RUNNING?"start":"countdown");
 }
 async restoreServerState(){
  await loadServerBalance();
  this.applyServer(await getCrashStateFromServer());
 }
 async refreshBalance(){
  if(!this.serverMode)return this.balance;
  try{this.balance=await loadServerBalance();this.accountReady=true;this.emit("balance");return this.balance;}
  catch(error){this.emit("error",{message:error.message});throw error;}
 }
 async resetBalance(){return this.refreshBalance();}
 async placeBet(stakeCents,startsInMs=this.deadline-performance.now(),target=null){
  if(document.hidden||this.phase!==Phase.COUNTDOWN||this.bets.length>=2||this.pending||(this.serverMode&&!this.accountReady)||!Number.isInteger(stakeCents)||stakeCents<1000||stakeCents>this.balance)return false;
  const slot=this.bets.length+1;
  target=this.readTarget?.(slot)??target;
  if(!this.serverMode){this.balance-=stakeCents;this.persistBalance();const item={slot,target,stake:stakeCents,cashedOut:false,payout:0,at:0};this.bets.push(item);this.bet=this.bets[0];this.emit("bet",{stake:stakeCents,slot});return true;}
  this.pending=true;this.epoch++;this.emit("pending");
  try{
   const r=await placeCrashBetOnServer(stakeCents,Math.max(0,Math.min(10000,Math.floor(startsInMs))),slot,this.roundKey,target);
   this.roundKey=r.roundKey;
   this.balance=r.balanceCents;
   this.bets.push({slot,stake:stakeCents,cashedOut:false,payout:0,at:0,target:r.target});
   this.bet=this.bets[0];this.serverCrashActive=true;this.crashAt=Infinity;
   this.deadline=performance.now()+r.startsAt-r.serverNow;
   this.pending=false;this.emit("bet",{stake:stakeCents,slot});return true;
  }catch(error){
   // A timed-out POST may have committed. Never resend it from the auto loop.
   this.pauseAuto();
   await this.reconcile(error);
   return this.bets.some(b=>b.slot===slot);
  }
 }
 async reconcile(error){
  this.syncing=true;this.emit("error",{message:"Сверяем результат…"});
  try{
   const state=await getCrashStateFromServer(this.roundKey);
   if(this.roundKey&&!state.bet&&!state.outcome)throw new Error("Нет подтверждения раунда");
   this.syncing=false;this.pending=false;
   this.applyServer(state);
   if(!state.outcome)this.emit("error",{message:error.message});
   this.emit("balance");
  }catch{
   this.emit("error",{message:"Сверяем результат…"});
   setTimeout(()=>{if(this.syncing)void this.reconcile(error)},2000);
  }
 }
 async setTarget(slot,target){
  const bet=this.bets.find(b=>b.slot===slot);
  if(this.pending)return false;
  if(!bet||bet.cashedOut)return true;
  if(!this.serverMode){
   bet.target=target;
   if(target&&this.phase===Phase.RUNNING&&this.multiplier>=target)await this.cashOut(slot);
   this.emit("balance");return true;
  }
  this.pending=true;this.epoch++;this.emit("pending");
  try{
   const state=await updateCrashTargetOnServer(slot,this.roundKey,target);
   if(!state.bet&&!state.outcome)throw new Error("Сверьте раунд");
   this.pending=false;this.applyServer(state);this.emit("balance");return true;
  }catch(error){await this.reconcile(error);return false;}
 }
 async cashOut(slot=1,targetMultiplier=null){
  const target=this.bets.find(b=>b.slot===slot);
  if(this.phase!==Phase.RUNNING||!target||target.cashedOut||this.pending)return false;
  if(!this.serverMode){
   this.multiplier=multiplierAt(performance.now()-this.startedAt,this.config.growthRate);
   if(targetMultiplier && targetMultiplier<=this.multiplier)this.multiplier=targetMultiplier;
   if(this.multiplier>=this.crashAt){this.multiplier=this.crashAt;this.endRound();return false;}
   const payout=payoutCents(target.stake,this.multiplier);target.cashedOut=true;target.payout=payout;target.at=this.multiplier;
   this.balance+=payout;this.persistBalance();this.emit("cashout",{payout,multiplier:this.multiplier});return true;
  }
  this.pending=true;this.epoch++;this.emit("pending");
  try{
   const result=await cashOutCrashOnServer(slot,this.roundKey);
   this.pending=false;
   this.applyServer(result);
   if(result.outcome==="win")this.emit("cashout",{payout:result.payoutCents,multiplier:result.multiplier});
   return result.outcome==="win";
  }catch(error){
   await this.reconcile(error);
   return !!this.bets.find(b=>b.slot===slot)?.cashedOut;
  }
 }
 async pollServer(){
  if(!this.serverMode||!this.serverCrashActive||this.pending||this.polling||Date.now()-this.lastServerPoll<220)return;
  this.polling=true;this.lastServerPoll=Date.now();
  const epoch=this.epoch, key=this.roundKey;
  try{
   const state=await getCrashStateFromServer(key);
   if(this.pending||this.epoch!==epoch||key!==this.roundKey)return;
   if(!state.bet&&!state.outcome){
    this.pending=true;this.pauseAuto();await this.reconcile(new Error("Обновите раунд"));return;
   }
   const before=this.balance;
   this.applyServer(state);
   if(this.balance!==before)this.emit("balance");
   if(state.bet)this.emit("tick",{elapsed:state.bet.elapsedMs});
  }catch(error){this.emit("error",{message:"Нет связи с сервером: "+error.message});}
  finally{this.polling=false;}
 }
 tick(){
  if(this.pending)return;
  const now=performance.now();
  if(this.phase===Phase.COUNTDOWN){
   const remaining=Math.max(0,this.deadline-now);this.emit("tick",{remaining});
   if(!this.pending&&remaining<=0){this.phase=Phase.RUNNING;this.startedAt=now;this.emit("start");}
   return;
  }
  if(this.phase===Phase.RUNNING){
   this.multiplier=multiplierAt(now-this.startedAt,this.config.growthRate);
   if(this.serverMode&&this.bets.some(b=>!b.cashedOut)){this.emit("tick",{elapsed:now-this.startedAt});void this.pollServer();return;}
   if(!this.serverMode){
    const reached=this.multiplier;
    for(const b of this.bets)if(!b.cashedOut&&b.target&&b.target<this.crashAt&&reached>=b.target)void this.cashOut(b.slot,b.target);
    this.multiplier=reached;
   }
   if(this.phase!==Phase.RUNNING)return;
   if(this.multiplier>=this.crashAt){this.multiplier=this.crashAt;this.endRound();}
   else this.emit("tick",{elapsed:now-this.startedAt});
  }
 }
 endRound(){
  if(this.phase===Phase.CRASHED)return;
  this.phase=Phase.CRASHED;this.serverCrashActive=false;
  const result={round:this.round,multiplier:this.crashAt,won:this.bets.some(b=>b.cashedOut),stake:this.bets.reduce((n,b)=>n+b.stake,0),payout:this.bets.reduce((n,b)=>n+b.payout,0)};
  this.history.unshift(result);this.history=this.history.slice(0,12);this.emit("crash",result);
  setTimeout(()=>this.beginCountdown(),1800);
 }
}
