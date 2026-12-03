import {crashPoint,multiplierAt,payoutCents,HOUSE_EDGE} from "./math.js";
export const Phase=Object.freeze({COUNTDOWN:"countdown",RUNNING:"running",CRASHED:"crashed"});
export class CrashEngine extends EventTarget{
 constructor({countdownMs=7000,growthRate=.000075,edge=HOUSE_EDGE,random=Math.random}={}){super();this.config={countdownMs,growthRate,edge,random};this.phase=Phase.COUNTDOWN;this.round=0;this.deadline=0;this.startedAt=0;this.crashAt=1;this.multiplier=1;this.balance=this.loadBalance();this.bet=null;this.history=[];this.timer=null;}
 loadBalance(){try{const raw=localStorage.getItem('arcade-balance-cents');if(raw===null)return 100000;const saved=Number(raw);return Number.isSafeInteger(saved)&&saved>=0?saved:100000;}catch{return 100000;}}
 persistBalance(){try{localStorage.setItem('arcade-balance-cents',String(this.balance));}catch{}}
 emit(type,detail={}){this.dispatchEvent(new CustomEvent(type,{detail:{...this.snapshot(),...detail}}));}
 snapshot(){return{phase:this.phase,round:this.round,balance:this.balance,bet:this.bet?{...this.bet}:null,multiplier:this.multiplier,history:[...this.history],deadline:this.deadline,startedAt:this.startedAt};}
 start(){if(this.timer)return;this.beginCountdown();this.timer=setInterval(()=>this.tick(),40);}
 stop(){if(this.timer){clearInterval(this.timer);this.timer=null;}}
 beginCountdown(){this.phase=Phase.COUNTDOWN;this.round++;this.deadline=performance.now()+this.config.countdownMs;this.startedAt=0;this.multiplier=1;this.crashAt=crashPoint(this.config.random,this.config.edge);this.bet=null;this.emit("countdown",{remaining:this.config.countdownMs});}
 placeBet(stakeCents){if(this.phase!==Phase.COUNTDOWN||this.bet||!Number.isInteger(stakeCents)||stakeCents<1000||stakeCents>this.balance)return false;this.balance-=stakeCents;this.persistBalance();this.bet={stake:stakeCents,cashedOut:false,payout:0,at:0};this.emit("bet",{stake:stakeCents});return true;}
 cashOut(){if(this.phase!==Phase.RUNNING||!this.bet||this.bet.cashedOut)return false;this.multiplier=multiplierAt(performance.now()-this.startedAt,this.config.growthRate);if(this.multiplier>=this.crashAt){this.multiplier=this.crashAt;this.endRound();return false;}const payout=payoutCents(this.bet.stake,this.multiplier);this.bet.cashedOut=true;this.bet.payout=payout;this.bet.at=this.multiplier;this.balance+=payout;this.emit("cashout",{payout,multiplier:this.multiplier});return true;}
 tick(){const now=performance.now();if(this.phase===Phase.COUNTDOWN){const remaining=Math.max(0,this.deadline-now);this.emit("tick",{remaining});if(remaining<=0){this.phase=Phase.RUNNING;this.startedAt=now;this.emit("start",{crashAt:this.crashAt});}return;}if(this.phase===Phase.RUNNING){this.multiplier=multiplierAt(now-this.startedAt,this.config.growthRate);if(this.multiplier>=this.crashAt){this.multiplier=this.crashAt;this.endRound();}else this.emit("tick",{elapsed:now-this.startedAt});}}
 endRound(){this.phase=Phase.CRASHED;const result={round:this.round,multiplier:this.crashAt,won:!!this.bet?.cashedOut,stake:this.bet?.stake||0,payout:this.bet?.payout||0};this.history.unshift(result);this.history=this.history.slice(0,12);this.emit("crash",result);setTimeout(()=>this.beginCountdown(),1800);}
 resetBalance(){if(this.phase===Phase.RUNNING)return false;this.balance=100000;this.emit("balance-reset");return true;}
}
