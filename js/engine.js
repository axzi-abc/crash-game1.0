import {crashPoint,multiplierAt,payoutCents,HOUSE_EDGE} from "./math.js";
import {hasTelegramAccount,loadServerBalance,placeCrashBetOnServer,getCrashStateFromServer,cashOutCrashOnServer} from "./game-account.js?v=3";
export const Phase=Object.freeze({COUNTDOWN:"countdown",RUNNING:"running",CRASHED:"crashed"});
export class CrashEngine extends EventTarget{
 constructor({countdownMs=7000,growthRate=.000075,edge=HOUSE_EDGE,random=Math.random}={}){
  super();this.config={countdownMs,growthRate,edge,random};this.serverMode=hasTelegramAccount();
  this.phase=Phase.COUNTDOWN;this.round=0;this.deadline=0;this.startedAt=0;this.crashAt=1;this.multiplier=1;
  this.balance=this.serverMode?0:this.loadBalance();this.accountReady=!this.serverMode;this.bet=null;this.bets=[];this.history=[];this.timer=null;this.pending=false;
  this.lastServerPoll=0;this.polling=false;this.serverCrashActive=false;
 }
 loadBalance(){try{const raw=localStorage.getItem("arcade-balance-cents");if(raw===null)return 100000;const saved=Number(raw);return Number.isSafeInteger(saved)&&saved>=0?saved:100000;}catch{return 100000;}}
 persistBalance(){if(this.serverMode)return;try{localStorage.setItem("arcade-balance-cents",String(this.balance));}catch{}}
 emit(type,detail={}){this.dispatchEvent(new CustomEvent(type,{detail:{...this.snapshot(),...detail}}));}
 snapshot(){return{phase:this.phase,round:this.round,balance:this.balance,bet:this.bets.find(b=>!b.cashedOut)||this.bets[0]||null,bets:this.bets.map(b=>({...b})),multiplier:this.multiplier,history:[...this.history],deadline:this.deadline,startedAt:this.startedAt,pending:this.pending,accountReady:this.accountReady};}
 async start(){
  if(this.timer)return;
  if(this.serverMode){
   this.pending=true;this.emit("pending");
   try{await this.restoreServerState();this.accountReady=true;}
   catch(error){this.emit("error",{message:"Не удалось подключиться к игровому серверу: "+error.message});}
   finally{this.pending=false;this.emit("balance");}
  }
  if(!this.bets.length)this.beginCountdown();
  this.timer=setInterval(()=>this.tick(),40);
 }
 stop(){if(this.timer){clearInterval(this.timer);this.timer=null;}}
 beginCountdown(){
  this.phase=Phase.COUNTDOWN;this.round++;this.deadline=performance.now()+this.config.countdownMs;
  this.startedAt=0;this.multiplier=1;this.crashAt=crashPoint(this.config.random,this.config.edge);
  this.bet=null;this.bets=[];this.serverCrashActive=false;this.emit("countdown",{remaining:this.config.countdownMs});
 }
 async restoreServerState(){
  this.balance=await loadServerBalance();
  const state=await getCrashStateFromServer();this.balance=state.balanceCents;
  if(!state.bet){this.persistBalance();if(state.outcome==="loss"){this.history.unshift({round:this.round,multiplier:state.multiplier,won:false,stake:0,payout:0});this.history=this.history.slice(0,12);}return;}
  const restored=state.bets?.length?state.bets:[state.bet];this.bets=restored.map(b=>({slot:b.slot||1,stake:b.stakeCents,cashedOut:!!b.cashedOut,payout:b.payoutCents||0,at:b.cashoutMultiplier||0}));this.bet=this.bets[0]||null;const b=state.bet;this.serverCrashActive=true;this.crashAt=Infinity;
  this.multiplier=b.multiplier;
  if(b.phase==="countdown"){this.phase=Phase.COUNTDOWN;this.deadline=performance.now()+Math.max(0,b.startsAt-Date.now());this.startedAt=0;}
  else{this.phase=Phase.RUNNING;this.startedAt=performance.now()-b.elapsedMs;this.deadline=0;}
  this.emit("balance");this.emit(this.phase==="running"?"start":"countdown");
 }
 async refreshBalance(){
  if(!this.serverMode)return this.balance;
  try{this.balance=await loadServerBalance();this.accountReady=true;this.emit("balance");return this.balance;}
  catch(error){this.emit("error",{message:error.message});throw error;}
 }
 async resetBalance(){return this.refreshBalance();}
 async placeBet(stakeCents,startsInMs=this.deadline-performance.now()){
  if(this.phase!==Phase.COUNTDOWN||this.bets.length>=2||this.pending||(this.serverMode&&!this.accountReady)||!Number.isInteger(stakeCents)||stakeCents<1000||stakeCents>this.balance)return false;
  const slot=this.bets.length+1;
  if(!this.serverMode){this.balance-=stakeCents;this.persistBalance();const item={slot,stake:stakeCents,cashedOut:false,payout:0,at:0};this.bets.push(item);this.bet=this.bets[0];this.emit("bet",{stake:stakeCents,slot});return true;}
  this.pending=true;this.emit("pending");
  try{
   const result=await placeCrashBetOnServer(stakeCents,Math.max(0,Math.min(10000,Math.floor(startsInMs))));
   this.balance=result.balanceCents;const item={slot:result.slot||slot,stake:stakeCents,cashedOut:false,payout:0,at:0};this.bets.push(item);this.bet=this.bets[0];
   this.serverCrashActive=true;this.crashAt=Infinity;
   const remaining=result.startsAt-Date.now();
   if(remaining<=0){this.phase=Phase.RUNNING;this.startedAt=performance.now()-Math.max(0,-remaining);}
   else{this.phase=Phase.COUNTDOWN;this.deadline=performance.now()+remaining;}
   this.pending=false;this.emit("bet",{stake:stakeCents,slot:item.slot});return true;
  }catch(error){
   try{
    const state=await getCrashStateFromServer();this.balance=state.balanceCents;
    if(state.bet){const b=state.bet,serverBets=state.bets||[b];this.bets=serverBets.map(x=>({slot:x.slot||1,stake:x.stakeCents,cashedOut:!!x.cashedOut,payout:x.payoutCents||0,at:x.cashoutMultiplier||0}));this.bet=this.bets[0]||null;this.crashAt=Infinity;this.serverCrashActive=true;if(b.phase==="running"){this.phase=Phase.RUNNING;this.startedAt=performance.now()-b.elapsedMs;}else{this.phase=Phase.COUNTDOWN;this.deadline=performance.now()+Math.max(0,b.startsAt-Date.now());}this.pending=false;if(serverBets.some(x=>Number(x.slot||1)===slot)){this.emit("bet",{stake:stakeCents,slot});return true;}this.emit("balance");}
    if(state.outcome==="loss"){this.multiplier=state.multiplier;this.crashAt=state.multiplier;this.pending=false;this.endRound();return false;}
   }catch{}
   this.pending=false;this.emit("error",{message:error.message});this.emit("pending");return false;
  }
 }
 async cashOut(slot=1,targetMultiplier=null){
  const target=this.bets.find(b=>b.slot===slot);
  if(this.phase!==Phase.RUNNING||!target||target.cashedOut||this.pending)return false;
  if(!this.serverMode){
   this.multiplier=multiplierAt(performance.now()-this.startedAt,this.config.growthRate);
   if(this.multiplier>=this.crashAt){this.multiplier=this.crashAt;this.endRound();return false;}
   const payout=payoutCents(target.stake,this.multiplier);target.cashedOut=true;target.payout=payout;target.at=this.multiplier;
   this.balance+=payout;this.persistBalance();this.emit("cashout",{payout,multiplier:this.multiplier});return true;
  }
  this.pending=true;this.emit("pending");
  try{
   const result=await cashOutCrashOnServer(slot,targetMultiplier);this.balance=result.balanceCents;this.crashAt=result.crashAt||result.multiplier;
   this.pending=false;
   if(result.outcome==="loss"){this.multiplier=result.multiplier;this.endRound();return false;}
   target.cashedOut=true;target.payout=result.payoutCents;target.at=result.multiplier;
   this.multiplier=result.multiplier;this.serverCrashActive=false;this.emit("cashout",{payout:result.payoutCents,multiplier:result.multiplier});return true;
  }catch(error){
   this.pending=false;
   try{
    const previousBalance=this.balance;
    const state=await getCrashStateFromServer();
    this.balance=state.balanceCents;
    if(state.bet){
     const serverBets=state.bets||[state.bet];
     this.bets=serverBets.map(b=>({slot:b.slot||1,stake:b.stakeCents,cashedOut:!!b.cashedOut,payout:b.payoutCents||0,at:b.cashoutMultiplier||0}));
     this.bet=this.bets[0]||null;
     const confirmed=this.bets.find(b=>b.slot===slot);
     this.serverCrashActive=this.bets.some(b=>!b.cashedOut);
     if(confirmed?.cashedOut){
      this.multiplier=confirmed.at||state.bet.multiplier||this.multiplier;
      this.emit("cashout",{payout:confirmed.payout,multiplier:this.multiplier,reconciled:true});
      return true;
     }
     this.emit("balance");
    }else if(state.outcome==="loss"){
     this.multiplier=state.multiplier||this.multiplier;this.crashAt=state.multiplier||this.multiplier;this.endRound();
    }else{
     const payout=Math.max(0,this.balance-previousBalance);
     target.cashedOut=true;target.payout=payout;target.at=this.multiplier;
     this.serverCrashActive=false;
     this.emit("cashout",{payout,multiplier:this.multiplier,reconciled:true});
     return true;
    }
   }catch(syncError){
    this.emit("error",{message:"Не удалось подтвердить результат вывода: "+syncError.message});
   }
   this.emit("error",{message:error.message});this.emit("pending");return false;
  }
 }
 async pollServer(){
  if(!this.serverMode||!this.bets.some(b=>!b.cashedOut)||this.pending||this.polling||Date.now()-this.lastServerPoll<220)return;
  this.polling=true;this.lastServerPoll=Date.now();
  try{
   const state=await getCrashStateFromServer();
   if(this.pending)return;
   this.balance=state.balanceCents;
   if(!state.bet){
    if(this.bets.some(b=>!b.cashedOut)){
     if(state.outcome==="loss"){this.multiplier=state.multiplier||this.multiplier;this.crashAt=state.multiplier||this.multiplier;this.endRound();}
     else{this.serverCrashActive=false;this.emit("balance");}
    }
    return;
   }
   const b=state.bet;this.bets=(state.bets||[b]).map(x=>({slot:x.slot||1,stake:x.stakeCents,cashedOut:!!x.cashedOut,payout:x.payoutCents||0,at:x.cashoutMultiplier||0}));this.bet=this.bets[0]||null;this.multiplier=b.multiplier;if(b.phase==="running")this.startedAt=performance.now()-b.elapsedMs;
   if(b.phase==="running"&&this.phase!==Phase.RUNNING){this.phase=Phase.RUNNING;this.startedAt=performance.now()-b.elapsedMs;this.emit("start");}
   else if(b.phase==="countdown"&&this.phase!==Phase.COUNTDOWN){this.phase=Phase.COUNTDOWN;this.deadline=performance.now()+Math.max(0,b.startsAt-Date.now());this.emit("countdown");}
   this.emit("tick",{elapsed:b.elapsedMs});
  }catch(error){this.emit("error",{message:"Потеряна связь с сервером: "+error.message});}
  finally{this.polling=false;}
 }
 tick(){
  const now=performance.now();
  if(this.phase===Phase.COUNTDOWN){
   const remaining=Math.max(0,this.deadline-now);this.emit("tick",{remaining});
   if(remaining<=0){this.phase=Phase.RUNNING;this.startedAt=now;this.emit("start");}
   return;
  }
  if(this.phase===Phase.RUNNING){
   this.multiplier=multiplierAt(now-this.startedAt,this.config.growthRate);
   if(this.serverMode&&this.bets.some(b=>!b.cashedOut)){this.emit("tick",{elapsed:now-this.startedAt});void this.pollServer();return;}
   if(this.multiplier>=this.crashAt){this.multiplier=this.crashAt;this.endRound();}
   else this.emit("tick",{elapsed:now-this.startedAt});
  }
 }
 endRound(){
  this.phase=Phase.CRASHED;this.serverCrashActive=false;
  const result={round:this.round,multiplier:this.crashAt,won:this.bets.some(b=>b.cashedOut),stake:this.bets.reduce((n,b)=>n+b.stake,0),payout:this.bets.reduce((n,b)=>n+b.payout,0)};
  this.history.unshift(result);this.history=this.history.slice(0,12);this.emit("crash",result);
  setTimeout(()=>this.beginCountdown(),1800);
 }
}
