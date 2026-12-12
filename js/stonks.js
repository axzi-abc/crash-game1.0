import {bindTargets} from "./crash-controls.js?v=288";
import {market} from "./market.js?v=307";
import {CrashEngine,Phase} from "./engine.js?v=288";
import {payoutCents} from "./math.js";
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
   if(document.hidden||engine.phase!==Phase.COUNTDOWN||engine.pending||performance.now()>=engine.deadline)break;
   if(!toggleFor(slot).checked||autoPlaced[slot]===engine.round)continue;
   const bets=engine.bets||[];
   if(bets.some(b=>b.slot===slot)){autoPlaced[slot]=engine.round;continue;}
   if(slot===2&&!bets.some(b=>b.slot===1))continue;
   const amount=Math.floor(Number(inputFor(slot).value)),stakeCents=amount*100;
   if(!Number.isSafeInteger(amount)||amount<10||amount>10000000||stakeCents>engine.balance){toggleFor(slot).checked=false;continue;}

   const accepted=await engine.placeBet(stakeCents,Math.max(0,engine.deadline-performance.now()));
   if(accepted){autoPlaced[slot]=engine.round;autoBetRetryAt=0;}
   else{autoBetRetryAt=performance.now()+500;break;}
  }
 }finally{autoBetProcessing=false;}
}
bindTargets(engine);
window.addEventListener("pagehide",engine.pauseAuto);
function setText(node,value){
 if(node.textContent!==value)node.textContent=value;
}
const chart=market($("chart"));
const arena=$("arena");
let audio,enabled=true,beat=-1,saleTime=0,saleTotal=0;
try{enabled=localStorage.getItem("stonks.sound")!=="off"}catch{}
function unlock(){
 if(!enabled)return;
 try{audio??=new (window.AudioContext||window.webkitAudioContext)();audio.resume().catch(()=>{})}catch{}
}
function tone(f,end,duration,volume=.04,delay=0){
 if(!audio||!enabled||document.hidden||audio.state!=="running")return;
 const osc=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime+delay;
 osc.frequency.setValueAtTime(f,t);osc.frequency.exponentialRampToValueAtTime(end,t+duration);
 gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(volume,t+.008);
 gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
 osc.connect(gain).connect(audio.destination);osc.start(t);osc.stop(t+duration);
}
$("sound").setAttribute("aria-pressed",String(enabled));
document.addEventListener("pointerdown",unlock,{passive:true});
$("sound").onclick=()=>{
 enabled=!enabled;
 $("sound").setAttribute("aria-pressed",String(enabled));
 if(enabled){unlock();tone(520,740,.15)}else{audio?.close().catch(()=>{});audio=null}
 try{localStorage.setItem("stonks.sound",enabled?"on":"off")}catch{}
};
function sale(b){
 const now=performance.now();
 saleTotal=(now-saleTime<150?saleTotal:0)+b.payout;saleTime=now;
 tone(620,935,.26);tone(1250,1550,.38,.035,.1);
 const el=$("sale");
 el.getAnimations().forEach(a=>a.cancel());
 el.animate([{opacity:0},{opacity:1,offset:.12},{opacity:1,offset:.84},{opacity:0}],1450);
}
const formatter=new Intl.NumberFormat("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
const coins=n=>formatter.format(n/100)+" ₵";
let warning="",until=0;
function render(type,s){
 const now=performance.now(),running=s.phase===Phase.RUNNING,crashed=s.phase===Phase.CRASHED;
 const waiting=s.phase===Phase.COUNTDOWN,remaining=Math.max(0,s.deadline-now);
 if(s.round!==lastRound){lastRound=s.round;autoPlaced={1:-1,2:-1};beat=-1;saleTotal=0}
 chart(s,sale);
 if(type!=="tick"){
  setText($("balance"),coins(s.balance));
  setText($("round"),"№ "+String(s.round).padStart(3,"0"));
  arena.classList.toggle("broken",crashed);
  if(type==="bet")tone(330,690,.19);
  if(type==="crash"){
   setText($("final"),s.multiplier.toFixed(2)+"×");
   tone(205,32,.58,.13,.12);tone(1120,61,.19,.04,.42);
  }
  if(type==="crash"||type==="init"){
   $("history").innerHTML=s.history.map(h=>'<b class="'+(h.multiplier<2?"low":"")+'">'+h.multiplier.toFixed(2)+'×</b>').join("")||"История торгов";
   $("history").scrollLeft=0;
  }
 }
 if(running){
  const step=Math.floor((now-s.startedAt)/340);
  if(beat!==step){
   beat=step;tone(790,480,.045,.02);
   if(step%6===0)tone(95,Math.min(460,155+s.multiplier*24),1.85,.013);
  }
 }
 const m=s.multiplier||1;
 setText($("multiplier"),m.toFixed(2));
 const accent=m>=10?"#ffcf70":m>=5?"#fff1c1":m>=2?"#7affd8":"#55e8b3";
 if(arena.style.getPropertyValue("--accent")!==accent)arena.style.setProperty("--accent",accent);
 setText($("clock"),waiting?(remaining/1000).toFixed(1)+" с":crashed?"CLOSED":"LIVE");
 setText($("status"),now<until?warning:!s.accountReady?"Подключение…":waiting?"Открытие торгов":crashed?"Обвал рынка":"Торги открыты");
 let cost=0,value=0;
 for(const slot of [1,2]){
  const bet=s.bets.find(b=>b.slot===slot),id=slot===1?"":"2";
  const buy=waiting&&!bet&&s.accountReady&&(slot===1||s.bets.some(b=>b.slot===1));
  const sell=running&&bet&&!bet.cashedOut;
  const btn=$("playButton"+id),title=$("playButtonTitle"+id),sub=$("playButtonSub"+id);
  const allow=!s.pending&&(sell||buy&&s.balance>=1000);
  if(btn.disabled===!!allow)btn.disabled=!allow;
  btn.classList.toggle("cashout",!!sell);
  const gross=bet?payoutCents(bet.stake,m):0;
  if(bet&&!bet.cashedOut){cost+=bet.stake;value+=gross}
  setText(title,(bet?.cashedOut?"ПРОДАНО":sell?"ПРОДАТЬ":bet?"ПОЗИЦИЯ":"КУПИТЬ")+" "+slot);
  setText(sub,bet?.cashedOut?coins(bet.payout)+" · "+bet.at.toFixed(2)+"×":s.pending?"Обработка…":sell?coins(gross):crashed?"Торги закрыты":bet?coins(bet.stake):buy?(s.balance>=1000?coins(betValue(slot)*100):"Мало монет"):waiting?"После первой":"Следующий раунд");
 }
 if(saleTotal&&now-saleTime<1500)setText($("sale"),"ПОЗИЦИЯ ЗАКРЫТА  +"+coins(Math.floor(saleTotal*Math.min(1,(now-saleTime)/440))));
 setText($("position"),cost&&!crashed?coins(value)+"   /   +"+coins(value-cost):s.bets.length?"Позиции закрыты":"ARC CAPITAL");
 if(waiting&&(toggleFor(1).checked||toggleFor(2).checked))void processAutoBets();
}
engine.addEventListener("error",e=>{warning=e.detail.message;until=performance.now()+3500;setText($("status"),warning)});
for(const type of ["countdown","tick","start","crash","bet","cashout","balance","pending"])engine.addEventListener(type,e=>render(type,e.detail));
render("init",engine.snapshot());
engine.start();
