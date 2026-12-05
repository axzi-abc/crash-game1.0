import {Phase} from "./engine.js";
import {formatCoins,payoutCents} from "./math.js";
const el=id=>document.getElementById(id);
export class GameUI{
 constructor(engine){
  this.engine=engine;this.betInput=el("betInput");
  ["countdown","tick","start","crash","bet","cashout","balance-reset","balance","pending"].forEach(t=>engine.addEventListener(t,e=>this.render(t,e.detail)));
  engine.addEventListener("error",e=>{el("playButtonSub").textContent=e.detail.message;});
  this.bind();this.render("init",engine.snapshot());
 }
 bind(){
  el("minusBet").addEventListener("click",()=>this.changeBet(-1000));
  el("plusBet").addEventListener("click",()=>this.changeBet(1000));
  el("maxBet").addEventListener("click",()=>{this.betInput.value=Math.floor(this.engine.balance/100);this.render("input",this.engine.snapshot());});
  document.querySelectorAll("[data-add]").forEach(b=>b.addEventListener("click",()=>this.changeBet(Number(b.dataset.add)*100)));
  this.betInput.addEventListener("change",()=>{this.betInput.value=this.normalizedBet();this.render("input",this.engine.snapshot());});
  el("playButton").addEventListener("click",()=>{
   if(this.engine.phase===Phase.RUNNING)this.engine.cashOut();
   else this.engine.placeBet(this.normalizedBet()*100,Math.max(0,this.engine.deadline-performance.now()));
  });
  el("resetBalance").addEventListener("click",()=>this.engine.refreshBalance().catch(()=>{}));
  el("soundToggle").addEventListener("click",()=>el("soundToggle").classList.toggle("active"));
 }
 normalizedBet(){const n=Math.floor(Number(this.betInput.value)||10);return Math.max(10,Math.min(n,Math.floor(this.engine.balance/100)));}
 changeBet(delta){const current=Math.max(10,Number(this.betInput.value)||10);this.betInput.value=Math.max(10,Math.min(current+delta/100,Math.floor(this.engine.balance/100)));this.render("input",this.engine.snapshot());}
 render(type,s){
  el("balance").innerHTML=formatCoins(s.balance)+' <small>₵</small>';
  el("roundId").textContent="РАУНД #"+String(s.round).padStart(3,"0");
  const running=s.phase===Phase.RUNNING,crashed=s.phase===Phase.CRASHED,bet=s.bet,pill=el("statusPill");
  el("rideVehicle")?.closest(".arena")?.classList.toggle("is-crashed",crashed);
  pill.className="status-pill"+(running?" running":crashed?" crashed":"");
  pill.innerHTML='<i></i> '+(running?"РАУНД ИДЁТ":crashed?"КРАШ":"ПОДГОТОВКА");
  el("multiplier").innerHTML=(s.multiplier||1).toFixed(2)+'<span>x</span>';
  el("multiplier").classList.toggle("busted",crashed);
  const button=el("playButton"),title=el("playButtonTitle"),sub=el("playButtonSub");
  if(running){
   if(bet&&!bet.cashedOut){
    button.disabled=!!s.pending;button.classList.add("cashout");
    title.textContent=s.pending?"ОБРАБОТКА…":"ЗАБРАТЬ "+formatCoins(payoutCents(bet.stake,s.multiplier))+" ₵";
    sub.textContent="Нажмите, чтобы зафиксировать выигрыш";
   }else{
    button.disabled=true;button.classList.remove("cashout");
    title.textContent=bet?.cashedOut?"ВЫИГРЫШ ЗАФИКСИРОВАН":"РАУНД УЖЕ ИДЁТ";
    sub.textContent=bet?.cashedOut?"Ожидайте следующий раунд":"Войти можно только до старта";
   }
   el("cashoutAmount").textContent=bet&&!bet.cashedOut?formatCoins(payoutCents(bet.stake,s.multiplier))+" ₵":bet?.cashedOut?formatCoins(bet.payout)+" ₵":"—";
   el("cashoutHint").textContent=bet?.cashedOut?"Выплата зачислена на баланс":bet?"Сумма растёт вместе с множителем":"Ставки в этом раунде нет";
   el("arenaMessage").textContent="РАУНД В ПРОЦЕССЕ · ЗАБЕРИТЕ ВЫИГРЫШ ВОВРЕМЯ";
   el("countdownText").textContent="Множитель растёт";el("countdownValue").textContent="LIVE";
   el("countdownBar").style.width="100%";el("countdownBar").parentElement.classList.add("active");
   this.drawCurve(s.multiplier,false);
  }else if(crashed){
   button.disabled=true;button.classList.remove("cashout");title.textContent="РАУНД ЗАВЕРШЁН";sub.textContent="Следующий раунд скоро";
   el("cashoutAmount").textContent=bet?.cashedOut?formatCoins(bet.payout)+" ₵":"0.00 ₵";
   el("cashoutHint").textContent=bet?.cashedOut?"Выплата зачислена на баланс":"Ставка потеряна";
   el("arenaMessage").textContent=bet&&!bet.cashedOut?"ВАША СТАВКА СГОРЕЛА":"КРАШ";
   el("countdownText").textContent="Подготовка следующего раунда";el("countdownValue").textContent="—";
   el("countdownBar").style.width="0%";el("countdownBar").parentElement.classList.remove("active");
   this.drawCurve(s.multiplier,true);
  }else{
   button.disabled=!!bet||!!s.pending||!s.accountReady||s.balance<1000;button.classList.remove("cashout");
   title.textContent=s.pending?"ОБРАБОТКА…":!s.accountReady?"ПОДКЛЮЧЕНИЕ…":bet?"ВЫ УЖЕ В РАУНДЕ":s.balance<1000?"НЕДОСТАТОЧНО МОНЕТ":"УЧАСТВОВАТЬ";
   sub.textContent=bet?"Ставка принята · ждём старт":"Сделайте ставку до начала раунда";
   el("cashoutAmount").textContent=bet?formatCoins(bet.stake)+" ₵":"—";
   el("cashoutHint").textContent=bet?"Ставка принята":"Войдите в раунд, чтобы играть";
   el("arenaMessage").textContent=bet?"СТАВКА ПРИНЯТА · ПРИГОТОВЬТЕСЬ":"СЛЕДУЮЩИЙ РАУНД СКОРО";
   const left=Math.max(0,s.deadline-performance.now()),pct=Math.max(0,Math.min(100,(1-left/7000)*100));
   el("countdownText").textContent="Новый раунд через "+(left/1000).toFixed(1)+" сек";
   el("countdownValue").textContent=(left/1000).toFixed(1);el("countdownBar").style.width=pct+"%";
   el("countdownBar").parentElement.classList.add("active");this.drawCurve(1,false);
  }
  el("betSummary").textContent=formatCoins((Number(this.betInput.value)||10)*100)+" ₵";
  el("potentialWin").textContent=running&&bet&&!bet.cashedOut?formatCoins(payoutCents(bet.stake,s.multiplier))+" ₵":formatCoins((Number(this.betInput.value)||10)*100)+" ₵";
  this.betInput.max=Math.floor(s.balance/100);
  if(type==="crash"||type==="init"||type==="balance-reset")this.renderHistory(s.history||[]);
 }
 drawCurve(multiplier,busted){
  const t=Math.min(1,Math.log(Math.max(1,multiplier))/Math.log(20)),x=80+t*680,y=300-Math.min(250,t*250);
  const curve="M0 300 Q"+(x*.45)+" "+(300-(300-y)*.18)+" "+x+" "+y;
  el("chartPath").setAttribute("d",curve);el("chartArea").setAttribute("d",curve+" L"+x+" 330 L0 330Z");
  el("chartDot").setAttribute("cx",x);el("chartDot").setAttribute("cy",y);
  el("chartPath").style.stroke=busted?"#ff5d78":"";el("chartDot").style.stroke=busted?"#ff5d78":"";
  el("chartArea").style.opacity=busted?".08":"1";
  const ride=el("rideVehicle");
  const rideY=300-(300-y)*.48;if(ride){const controlX=x*.45,controlY=300-(300-y)*.18;const angle=Math.atan2(2*(y-controlY),2*(x-controlX))*180/Math.PI;ride.setAttribute("transform",`translate(${x} ${rideY}) rotate(${angle*.12}) scale(1.05)`);}const buried=el("buriedRider");if(buried)buried.setAttribute("transform",`translate(${x-620} 0)`);
 }
 renderHistory(history){
  const host=el("history");host.innerHTML="";
  if(!history.length){host.innerHTML='<span class="history-empty">Пока нет завершённых раундов</span>';return;}
  history.forEach(item=>{const chip=document.createElement("span");chip.className="history-chip"+(item.multiplier<2?" low":"");chip.textContent=item.multiplier.toFixed(2)+"x";chip.title="Раунд #"+item.round;host.append(chip);});
 }
}
