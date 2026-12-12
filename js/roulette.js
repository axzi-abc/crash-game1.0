import {loadServerBalance,playRouletteOnServer} from "./game-account.js?v=288";
const $=id=>document.getElementById(id);
let balance=0,choice="red",busy=false,ready=false,currentRotation=0,autoRunning=false,autoRemaining=0;
// UI history lives only in this page instance. Never read or write it to storage.
const rouletteHistory=[];
const order=[0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26];
const red=new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
const MAX_STAKE=10000000;
const fmt=n=>(n/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
const bet=()=>Math.max(10,Math.min(MAX_STAKE,Math.floor(Number($("betInput").value)||10)));
const rouletteColor=n=>n===0?"green":red.has(n)?"red":"black";
function renderRouletteHistory(){
 const host=$("rouletteHistoryTiles");if(!host)return;
 host.replaceChildren();host.scrollLeft=0;
 if(!rouletteHistory.length){const empty=document.createElement("span");empty.className="roulette-history-empty";empty.textContent="Пока нет результатов";host.append(empty);return;}
 rouletteHistory.slice(0,12).forEach(item=>{const tile=document.createElement("span");tile.className="roulette-history-tile "+rouletteColor(item.pocket);tile.textContent=String(item.pocket);tile.title="Выпало "+item.pocket;host.append(tile);});
}
function addRouletteResult(result){
 rouletteHistory.unshift({pocket:Number(result.pocket),color:result.color});
 rouletteHistory.length=Math.min(rouletteHistory.length,12);
 renderRouletteHistory();
}

function buildWheel(){
 const wheel=$("rouletteWheel"),numbers=wheel.querySelector(".wheel-numbers"),step=360/order.length;
 const stops=order.map((n,i)=>{
  const c=n===0?"#00b888":red.has(n)?"#ec244e":"#131425";
  return c+" "+(i*step)+"deg "+((i+1)*step)+"deg";
 });
 wheel.style.background="conic-gradient(from "+(-step/2)+"deg,"+stops.join(",")+")";
 numbers.replaceChildren();
 let dividers=wheel.querySelector(".wheel-dividers");
 if(!dividers){dividers=document.createElement("div");dividers.className="wheel-dividers";dividers.setAttribute("aria-hidden","true");wheel.append(dividers);}
 let glow=wheel.querySelector(".wheel-winning-sector");
 if(!glow){glow=document.createElement("div");glow.className="wheel-winning-sector";glow.setAttribute("aria-hidden","true");wheel.append(glow);}
 order.forEach((n,i)=>{
  const span=document.createElement("span");span.textContent=n;
  const a=i*step;
  span.style.setProperty("--angle",a+"deg");
  numbers.append(span);
 });
}
let autoSession=0;
function render(){
 for(const button of document.querySelectorAll("#betInput,#minusBet,#plusBet,#maxBet,[data-choice],[data-add],#autoRouletteCount"))button.disabled=busy||autoRunning;
 $("balance").innerHTML=fmt(balance)+' <small>₵</small>';$("betInput").max=Math.min(MAX_STAKE,Math.floor(balance/100));$("spinButton").disabled=!ready||busy||autoRunning||balance<1000||bet()*100>balance;const a=$("autoRoulette");if(a){a.textContent=autoRunning?"Стоп · "+autoRemaining:"Автоставка";a.classList.toggle("active",autoRunning);a.disabled=!autoRunning&&(!ready||bet()*100>balance);}if($("autoRouletteCountValue"))$("autoRouletteCountValue").textContent=$("autoRouletteCount").value;}
async function refresh(){try{const b=await loadServerBalance();if(b===null)throw new Error("Откройте игру через Telegram-бота.");balance=b;ready=true;render();$("rouletteMessage").textContent="Выберите цвет и сумму";}catch(e){$("rouletteMessage").textContent=e.message;}}
async function spin(amount=bet(),selected=choice){
 if(!ready||busy||amount*100>balance)return false;
 busy=true;render();$("rouletteWheel").querySelector(".landed")?.classList.remove("landed");$("rouletteWheel").classList.remove("win-red","win-black","win-green");$("rouletteWheel").classList.add("is-spinning");$("rouletteWheel").querySelector(".wheel-winning-sector")?.classList.remove("visible");$("rouletteResult").classList.remove("win-red","win-black","win-green");$("rouletteResult").textContent="Колесо вращается";$("rouletteMessage").textContent="Определяем результат…";
 try{
  const r=await playRouletteOnServer(amount*100,selected);
  const index=Math.max(0,order.indexOf(Number(r.pocket))),step=360/order.length;
  const target=currentRotation+360*7+((360-(index*step+currentRotation%360))%360);
  const wheel=$("rouletteWheel");
  const duration=8600;
  // Reduced motion must not speed up the autoplay cycle.
  if(matchMedia("(prefers-reduced-motion: reduce)").matches){
   await new Promise(resolve=>setTimeout(resolve,duration));
  }else{
   // Both animations end with the ball over the server-selected pocket.
   const ball=document.querySelector(".ball-orbit").animate([
    {transform:"rotate(0turn)"},
    {transform:"rotate(-5turn)"}
   ],{duration,easing:"cubic-bezier(.15,.43,.32,1)"});
   const animation=wheel.animate([
    {transform:"rotate("+currentRotation+"deg)",offset:0,easing:"cubic-bezier(.42,0,.72,.16)"},
    {transform:"rotate("+(currentRotation+360*1.6)+"deg)",offset:.22,easing:"cubic-bezier(.18,.62,.22,1)"},
    {transform:"rotate("+target+"deg)",offset:1}
   ],{duration,fill:"forwards"});
   await Promise.all([animation.finished,ball.finished]);
   animation.cancel();
  }
  wheel.classList.remove("is-spinning");currentRotation=target;wheel.style.transform="rotate("+currentRotation+"deg)";
  // Publish the result to history only after the wheel has fully stopped.
  addRouletteResult(r);
  wheel.querySelector(".wheel-numbers").children[index].classList.add("landed");
  balance=r.balanceCents;
  const winColor=r.color==="red"?"red":r.color==="black"?"black":"green";
  const glow=wheel.querySelector(".wheel-winning-sector");
  const sectorStart=index*step-step/2;
  const tint=winColor==="red"?"255,49,91":winColor==="black"?"7,9,15":"44,244,158";
  const peak=winColor==="black"?.34:.62;
  glow.style.background="conic-gradient(from "+sectorStart+"deg,rgba("+tint+",0) 0deg,rgba("+tint+","+(peak*.28)+") 2deg,rgba("+tint+","+peak+") "+(step*.34)+"deg,rgba("+tint+","+(peak*.55)+") "+(step*.82)+"deg,rgba("+tint+",0) "+step+"deg)";
  glow.style.mixBlendMode=winColor==="black"?"multiply":"screen";
  glow.classList.toggle("sector-black",winColor==="black");glow.classList.toggle("sector-red",winColor==="red");
  glow.classList.add("visible");wheel.classList.add("win-"+winColor);$("rouletteResult").classList.add("win-"+winColor);
  $("rouletteResult").textContent=r.pocket+" · "+(r.color==="red"?"Красное":r.color==="black"?"Чёрное":"Зеро");
  $("rouletteMessage").textContent=r.win?"Выплата "+fmt(r.payoutCents)+" ₵":"Ставка не сыграла · "+fmt(r.stakeCents)+" ₵";
  return true;
 }catch(e){await refresh();$("rouletteMessage").textContent=e.message;$("rouletteResult").textContent="Проверьте историю";return false;}
 finally{$("rouletteWheel").classList.remove("is-spinning");busy=false;render();}
}
async function runAutoRoulette(){
 if(autoRunning){stopSeries();return;}
 if(!ready||busy||bet()*100>balance)return;
 const session=++autoSession,amount=bet(),selected=choice;
 autoRunning=true;autoRemaining=Number($("autoRouletteCount").value)||10;render();
 while(session===autoSession&&autoRunning&&autoRemaining>0&&!document.hidden){
  if(amount*100>balance){$("rouletteMessage").textContent="Автоставка остановлена: недостаточно монет";break;}
  autoRemaining--;render();
  const ok=await spin(amount,selected);if(session!==autoSession)return;if(!ok)break;
  if(autoRunning&&autoRemaining>0)await new Promise(resolve=>setTimeout(resolve,900));
 }
 if(session===autoSession)stopSeries();
}
document.querySelectorAll("[data-choice]").forEach(b=>b.addEventListener("click",()=>{if(busy)return;choice=b.dataset.choice;document.querySelectorAll("[data-choice]").forEach(x=>{
 x.classList.toggle("selected",x===b);
 x.setAttribute("aria-pressed",String(x===b));
});}));
$("spinButton").addEventListener("click",()=>spin());$("autoRoulette").addEventListener("click",runAutoRoulette);$("autoRouletteCount").addEventListener("input",render);
$("minusBet").addEventListener("click",()=>{$("betInput").value=Math.max(10,bet()-10);render();});
$("plusBet").addEventListener("click",()=>{$("betInput").value=Math.min(MAX_STAKE,Math.floor(balance/100),bet()+10);render();});
document.querySelectorAll("[data-add]").forEach(b=>b.addEventListener("click",()=>{$("betInput").value=Math.max(10,Math.min(MAX_STAKE,Math.floor(balance/100),bet()+Number(b.dataset.add)));render();}));
$("maxBet").addEventListener("click",()=>{$("betInput").value=Math.min(MAX_STAKE,Math.floor(balance/100));render();});$("betInput").addEventListener("change",render);
buildWheel();renderRouletteHistory();render();refresh();

function stopSeries(){
 autoSession++;autoRunning=false;autoRemaining=0;render();
}
window.addEventListener("pagehide",stopSeries);
document.addEventListener("visibilitychange",()=>{if(document.hidden)stopSeries()});
