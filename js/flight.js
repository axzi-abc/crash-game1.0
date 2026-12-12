import {scenery} from "./scenery.js?v=5";
import {CrashEngine,Phase} from "./engine.js?v=5";
import {formatCoins,payoutCents} from "./math.js";
const $=id=>document.getElementById(id);
const options=[["orbit","Orbit Rush","Полет к кольцам Сатурна","СВЯЗЬ ПОТЕРЯНА","ВЫХОД НА ОРБИТУ","#bd98ff"],["deep","Deep Blue","Погружение в бездну","КРИТИЧЕСКАЯ ГЛУБИНА","ПОГРУЖЕНИЕ","#4aeedf"],["sun","Sunset Ride","Полёт над каньоном","ПОРЫВ ВЕТРА","НАБОР ВЫСОТЫ","#ffbd60"],["drift","Neon Drift","Ночная трасса в Токио","ЗАНОС","РАЗГОН","#ff9254"],["wave","Wave Rider","Гонка на тихоокеанской волне","НАКРЫЛО ВОЛНОЙ","НА ГЛИССЕРЕ","#47e6ff"],["alpine","Alpine Air","Вираж среди вершин","ШТОПОР","ВЫСОТА РАСТЁТ","#ff796b"]];
const [mode,name,,loss,liveLabel,accent]=options.find(([key])=>key===new URLSearchParams(location.search).get("mode"))||options[0];
document.body.dataset.mode=mode;
document.body.style.setProperty("--accent",accent);
$("gameName").textContent=name;
document.title=name+" · CRASH";
const updateScene=scenery($("scene"),mode);
const arena=document.querySelector(".flight-arena");
let audio;
function tone(start,end){
 if(!audio||!$("soundToggle").classList.contains("active"))return;
 const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;
 o.frequency.value=start;o.frequency.exponentialRampToValueAtTime(end,t+.32);
 g.gain.value=.045;g.gain.exponentialRampToValueAtTime(.001,t+.35);
 o.connect(g);g.connect(audio.destination);o.start();o.stop(t+.36);
}
const engine=new CrashEngine({countdownMs:7000,growthRate:.000075,edge:.12,random:()=>crypto.getRandomValues(new Uint32Array(1))[0]/4294967296});
let autoPlaced={1:-1,2:-1},autoCashout={1:false,2:false},lastRound=0,autoBetProcessing=false,autoBetRetryAt=0;
const inputFor=s=>$ (s===1?"betInput":"betInput2");
const toggleFor=s=>$ (s===1?"autoBetToggle":"autoBetToggle2");
const betValue=s=>Math.max(10,Math.min(10000000,Math.floor(Number(inputFor(s).value)||10),Math.floor(engine.balance/100)));
function change(s,delta){inputFor(s).value=Math.max(10,Math.min(10000000,(Number(inputFor(s).value)||10)+delta,Math.floor(engine.balance/100)));render("input",engine.snapshot());}
["minusBet","plusBet","minusBet2","plusBet2","maxBet","maxBet2"].forEach(id=>$(id).addEventListener("click",()=>{const s=id.endsWith("2")?2:1;if(id.startsWith("minus"))change(s,-10);else if(id.startsWith("plus"))change(s,10);else{inputFor(s).value=Math.max(10,Math.min(10000000,Math.floor(engine.balance/100)));render("input",engine.snapshot());}}));
document.querySelectorAll("[data-add]").forEach(b=>b.addEventListener("click",()=>change(Number(b.dataset.slot||1),Number(b.dataset.add))));
[1,2].forEach(s=>{inputFor(s).addEventListener("change",()=>{inputFor(s).value=betValue(s);render("input",engine.snapshot());});$(s===1?"playButton":"playButton2").addEventListener("click",()=>action(s));toggleFor(s).addEventListener("change",()=>{autoPlaced[s]=-1;if(toggleFor(s).checked&&engine.phase===Phase.COUNTDOWN)void processAutoBets();});$("autoCashoutToggle"+s).addEventListener("change",()=>autoCashout[s]=false);});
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
function checkAuto(s){if(s.phase!==Phase.RUNNING||s.pending)return;for(const slot of [1,2]){const bet=(s.bets||[]).find(b=>b.slot===slot),toggle=$("autoCashoutToggle"+slot);if(!toggle.checked||!bet||bet.cashedOut||autoCashout[slot])continue;const target=Math.max(1.01,Math.min(10000,Number($("autoCashoutMultiplier"+slot).value)||2));if(s.multiplier>=target){autoCashout[slot]=true;void engine.cashOut(slot,target).then(ok=>{if(!ok&&engine.round===s.round)autoCashout[slot]=false});break;}}}
function setText(node,value){
 if(node.textContent!==value)node.textContent=value;
}
function render(type,s){
 updateScene(s.phase,s.startedAt);
 if(s.round!==lastRound){lastRound=s.round;autoCashout={1:false,2:false};autoPlaced={1:-1,2:-1};}
 const running=s.phase===Phase.RUNNING,crashed=s.phase===Phase.CRASHED;
 if(type!=="tick"){
  $("balance").textContent=formatCoins(s.balance)+" ₵";
  $("roundId").textContent="РАУНД #"+String(s.round).padStart(3,"0");
  arena.classList.toggle("is-running",running);
  arena.classList.toggle("is-crashed",crashed);
  $("statusPill").textContent=running?liveLabel:crashed?"КРАШ":"НА СТАРТЕ";
  $("arenaMessage").textContent=crashed?loss:running?"Заберите выигрыш до краша":"Приём ставок";
  if(type==="crash")tone(220,36);
  if(type==="cashout")tone(460,990);
 }
 const value=Number(s.multiplier||1).toFixed(2);
 const digits=$("multiplier").firstChild;
 if(digits.nodeValue!==value)digits.nodeValue=value;
 const remaining=Math.max(0,s.deadline-performance.now());setText($("countdownText"),running?"Заберите выигрыш до срыва":crashed?"Следующий раунд скоро":"Новый раунд через "+(remaining/1000).toFixed(1)+" сек");
setText($("countdownValue"),running?"LIVE":crashed?"—":(remaining/1000).toFixed(1));
$("countdownBar").style.width=running?"100%":(crashed?0:100*(1-remaining/7000))+"%";$("countdownBar").parentElement.classList.toggle("active",running);
const bets=s.bets||[];for(const slot of [1,2]){const bet=bets.find(b=>b.slot===slot),button=$(slot===1?"playButton":"playButton2"),title=$(slot===1?"playButtonTitle":"playButtonTitle2"),sub=$(slot===1?"playButtonSub":"playButtonSub2"),cash=$("cashoutAmount"+(slot===1?"":"2")),$hint=$("cashoutHint"+(slot===1?"":"2"));const canBet=s.phase===Phase.COUNTDOWN&&!s.pending&&s.accountReady&&!bet&&(slot===1||(bets.some(b=>b.slot===1)&&!bets.some(b=>b.slot===2)));const canCash=running&&!s.pending&&bet&&!bet.cashedOut;if(button.disabled===!!(canBet||canCash))button.disabled=!(canBet||canCash);button.classList.toggle("cashout",!!canCash);setText(title,canCash?"ЗАБРАТЬ "+slot:"СТАВКА "+slot);
setText(sub,canCash?"ВЫПЛАТА "+formatCoins(payoutCents(bet.stake,s.multiplier||1))+" ₵":canBet?"Войти в раунд":bet?.cashedOut?"Выплата получена":s.pending?"ОБРАБОТКА":"ОЖИДАНИЕ");
setText(cash,bet?.cashedOut?formatCoins(bet.payout)+" ₵":canCash?formatCoins(payoutCents(bet.stake,s.multiplier))+" ₵":"—");
setText($hint,bet?.cashedOut?"Забрано на "+bet.at.toFixed(2)+"x":bet?"Ставка "+formatCoins(bet.stake)+" ₵": "Сделайте ставку до старта");
}
const active=bets.filter(b=>!b.cashedOut);setText($("betSummary"),formatCoins(active.reduce((a,b)=>a+b.stake,0))+" ₵");
setText($("potentialWin"),formatCoins(active.reduce((a,b)=>a+payoutCents(b.stake,s.multiplier||1),0))+" ₵");

if(type==="crash"||type==="init")$("history").innerHTML=s.history.length?s.history.map(h=>'<span class="history-chip '+(h.multiplier<2?"low":"")+'">'+Number(h.multiplier).toFixed(2)+'x</span>').join(""):'<span class="history-empty">Пока нет завершённых раундов</span>';
if(s.phase===Phase.COUNTDOWN&&(type==="countdown"||type==="bet"||type==="tick"))void processAutoBets();checkAuto(s);
}
engine.addEventListener("error",e=>{$("playButtonSub").textContent=e.detail.message;});
["countdown","tick","start","crash","bet","cashout","balance","pending"].forEach(t=>engine.addEventListener(t,e=>render(t,e.detail)));
$("soundToggle").addEventListener("click",()=>{if($("soundToggle").classList.toggle("active")){audio ||= new (window.AudioContext||window.webkitAudioContext)();audio.resume();tone(400,700)}});
render("init",engine.snapshot());engine.start();
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js?v=105").catch(()=>{}));
