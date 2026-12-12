import {bikeAudio} from "./bike-audio.js?v=310";
import {bindTargets} from "./crash-controls.js?v=288";
import {CrashEngine,Phase} from "./engine.js?v=288";
import {formatCoins,payoutCents} from "./math.js";
const $=id=>document.getElementById(id);
const engine=new CrashEngine({countdownMs:7000,growthRate:.000075,edge:.12,random:()=>crypto.getRandomValues(new Uint32Array(1))[0]/4294967296});
let autoPlaced={1:-1,2:-1},lastRound=0,autoBetProcessing=false,autoBetRetryAt=0;
const inputFor=s=>$ (s===1?"betInput":"betInput2");
const toggleFor=s=>$ (s===1?"autoBetToggle":"autoBetToggle2");
const betValue=s=>Math.max(10,Math.min(10000000,Math.floor(Number(inputFor(s).value)||10),Math.floor(engine.balance/100)));
function change(s,delta){inputFor(s).value=Math.max(10,Math.min(10000000,(Number(inputFor(s).value)||10)+delta,Math.floor(engine.balance/100)));render("input",engine.snapshot());}
["minusBet","plusBet","minusBet2","plusBet2","maxBet","maxBet2"].forEach(id=>$(id).addEventListener("click",()=>{const s=id.endsWith("2")?2:1;if(id.startsWith("minus"))change(s,-10);else if(id.startsWith("plus"))change(s,10);else{inputFor(s).value=Math.max(10,Math.min(10000000,Math.floor(engine.balance/100)));render("input",engine.snapshot());}}));
document.querySelectorAll("[data-add]").forEach(b=>b.addEventListener("click",()=>change(Number(b.dataset.slot||1),Number(b.dataset.add))));
[1,2].forEach(s=>{inputFor(s).addEventListener("change",()=>{inputFor(s).value=betValue(s);render("input",engine.snapshot());});$(s===1?"playButton":"playButton2").addEventListener("click",()=>action(s));toggleFor(s).addEventListener("change",()=>{autoPlaced[s]=-1;if(toggleFor(s).checked&&engine.phase===Phase.COUNTDOWN)void processAutoBets();});});
async function action(s){
 if(engine.pending)return;
 if(engine.phase===Phase.RUNNING){await engine.cashOut(s);return;}
 // The server numbers bets in placement order: slot 2 must never silently become slot 1.
 if(s===2&&!(engine.bets||[]).some(b=>b.slot===1))return;
 if((engine.bets||[]).some(b=>b.slot===s))return;
 await engine.placeBet(betValue(s)*100,Math.max(0,engine.deadline-performance.now()));
}
async function processAutoBets(){
 if(document.hidden||autoBetProcessing||engine.pending||engine.phase!==Phase.COUNTDOWN||!engine.accountReady||performance.now()<autoBetRetryAt)return;
 autoBetProcessing=true;
 try{
  for(const slot of [1,2]){
   if(engine.phase!==Phase.COUNTDOWN||engine.pending)break;
   if(!toggleFor(slot).checked||autoPlaced[slot]===engine.round)continue;
   const bets=engine.bets||[];
   if(bets.some(b=>b.slot===slot)){autoPlaced[slot]=engine.round;continue;}
   if(slot===2&&!bets.some(b=>b.slot===1))continue;
   const amount=betValue(slot),stakeCents=amount*100;
   if(stakeCents>engine.balance)break;
   const accepted=await engine.placeBet(stakeCents,Math.max(0,engine.deadline-performance.now()));
   if(accepted){autoPlaced[slot]=engine.round;autoBetRetryAt=0;}
   else{autoBetRetryAt=performance.now()+500;break;}
  }
 }finally{autoBetProcessing=false;}
}
bindTargets(engine);
window.addEventListener("pagehide",engine.pauseAuto);
const playSound=bikeAudio($("soundToggle"));
function render(type,s){
 if(s.round!==lastRound){lastRound=s.round;autoPlaced={1:-1,2:-1};}
 if(type==="tick"&&document.hidden)return;
 playSound(type,s);
 const running=s.phase===Phase.RUNNING,crashed=s.phase===Phase.CRASHED;
 if(type!=="tick"){
  $("balance").textContent=formatCoins(s.balance)+" ₵";
  $("roundId").textContent="ЗАЕЗД #"+String(s.round).padStart(3,"0");
  const arena=document.querySelector(".bike-arena");
  arena.classList.toggle("is-running",running);
  arena.classList.toggle("is-crashed",crashed);
  $("bikeScene").classList.toggle("is-caught",crashed);
  $("bikeCaughtOverlay").hidden=!crashed;
  $("statusPill").className="status-pill"+(running?" running":crashed?" crashed":"");
  $("statusPill").innerHTML="<i></i> "+(running?"УХОД ОТ ПОГОНИ":crashed?"ЗАЕЗД СОРВАН":"НА СТАРТЕ");
  $("arenaMessage").textContent=running?"ПОЛИЦИЯ ПОЗАДИ · ЗАБИРАЙ ВЫИГРЫШ":crashed?"ПОГОНЯ ОКОНЧЕНА":"ПРИГОТОВЬСЯ К ЗАЕЗДУ";
 }
 const digits=$("multiplier").firstChild,value=Number(s.multiplier||1).toFixed(2);
 if(digits.nodeValue!==value)digits.nodeValue=value;
 const remaining=Math.max(0,s.deadline-performance.now());$("countdownText").textContent=running?"Заберите выигрыш до срыва":crashed?"Следующий заезд скоро":"Новый заезд через "+(remaining/1000).toFixed(1)+" сек";$("countdownValue").textContent=running?"LIVE":crashed?"—":(remaining/1000).toFixed(1);$("countdownBar").style.width=running?"100%":(crashed?0:100*(1-remaining/7000))+"%";$("countdownBar").parentElement.classList.toggle("active",running);
const bets=s.bets||[];for(const slot of [1,2]){const bet=bets.find(b=>b.slot===slot),button=$(slot===1?"playButton":"playButton2"),title=$(slot===1?"playButtonTitle":"playButtonTitle2"),sub=$(slot===1?"playButtonSub":"playButtonSub2"),cash=$("cashoutAmount"+(slot===1?"":"2")),$hint=$("cashoutHint"+(slot===1?"":"2"));const canBet=s.phase===Phase.COUNTDOWN&&!s.pending&&s.accountReady&&!bet&&(slot===1||(bets.some(b=>b.slot===1)&&!bets.some(b=>b.slot===2)));const canCash=running&&!s.pending&&bet&&!bet.cashedOut;button.disabled=!(canBet||canCash);button.classList.toggle("cashout",!!canCash);title.textContent=canCash?"ЗАБРАТЬ "+slot:"СТАВКА "+slot;sub.textContent=canCash?"ВЫПЛАТА "+formatCoins(payoutCents(bet.stake,s.multiplier||1))+" ₵":canBet?"Войти в заезд":bet?.cashedOut?"Выплата получена":s.pending?"ОБРАБОТКА":"ОЖИДАНИЕ";cash.textContent=bet?.cashedOut?formatCoins(bet.payout)+" ₵":canCash?formatCoins(payoutCents(bet.stake,s.multiplier))+" ₵":"—";$hint.textContent=bet?.cashedOut?"Забрано на "+bet.at.toFixed(2)+"x":bet?"Ставка "+formatCoins(bet.stake)+" ₵": "Сделайте ставку до старта";}
const active=bets.filter(b=>!b.cashedOut);$("betSummary").textContent=formatCoins(active.reduce((a,b)=>a+b.stake,0))+" ₵";$("potentialWin").textContent=formatCoins(active.reduce((a,b)=>a+payoutCents(b.stake,s.multiplier||1),0))+" ₵";
if(type==="crash"||type==="init")$("history").innerHTML=s.history.length?s.history.map(h=>'<span class="history-chip '+(h.multiplier<2?"low":"")+'">'+Number(h.multiplier).toFixed(2)+'x</span>').join(""):'<span class="history-empty">Пока нет завершённых заездов</span>';
if(s.phase===Phase.COUNTDOWN&&(type==="countdown"||type==="bet"||type==="tick"))void processAutoBets();
}
engine.addEventListener("error",e=>{$("playButtonSub").textContent=e.detail.message;});
["countdown","tick","start","crash","bet","cashout","balance","pending"].forEach(t=>engine.addEventListener(t,e=>render(t,e.detail)));

render("init",engine.snapshot());engine.start();
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js?v=287").catch(()=>{}));
