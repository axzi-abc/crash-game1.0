import {accountApi,hasTelegramAccount} from "./game-account.js?v=288";
import {chances,duration,maxStake,roll} from "../backend/src/upgrade-rules.mjs";

const $=id=>document.getElementById(id);
const money=n=>(n/100).toLocaleString("ru-RU",{maximumFractionDigits:2})+" ₵";
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const tg=window.Telegram?.WebApp;
const live=hasTelegramAccount();
if(live){tg.ready();tg.expand()}
else $("wallet").textContent="Локальный баланс";
let x=2, angle=180, state, busy=false, retry=false, context, muted=false;
try {muted=localStorage.getItem("upgrade.muted")==="1"} catch {}
function audio(){
  if(muted)return;
  try{
    context??=new (window.AudioContext||window.webkitAudioContext)();
    if(context.state==="suspended")context.resume().catch(()=>{});
  }catch{}
}
function note(freq,seconds,delay=0,volume=.05){
  if(muted||!context||context.state!=="running"||document.hidden)return;
  const osc=context.createOscillator(),gain=context.createGain(),t=context.currentTime+delay;
  osc.frequency.value=freq;
  gain.gain.setValueAtTime(.0001,t);
  gain.gain.exponentialRampToValueAtTime(volume,t+.006);
  gain.gain.exponentialRampToValueAtTime(.0001,t+seconds);
  osc.connect(gain).connect(context.destination);
  osc.start(t);osc.stop(t+seconds);
}
$("sound").setAttribute("aria-pressed",String(!muted));
$("sound").onclick=()=>{
  muted=!muted;
  if(muted){context?.close().catch(()=>{});context=null}else{audio();note(740,.12)}
  $("sound").setAttribute("aria-pressed",String(!muted));
  try{localStorage.setItem("upgrade.muted",muted?"1":"0")}catch{}
};
$("info").onclick=()=>$("rules").showModal();

const stake=()=>Math.round($("stake").valueAsNumber*100);
const limit=()=>Math.min(maxStake,state?.balance??0);
const valid=()=>Number.isSafeInteger(stake())&&stake()>=1000&&stake()<=limit();
function controls(){
  for(const el of document.querySelectorAll(".panel button,.panel input"))el.disabled=busy||retry;
  $("play").disabled=busy||(!retry&&!valid());
  $("play").textContent=busy?"Идёт раунд…":retry?"Обновить раунд":limit()<1000?"Недостаточно монет":!valid()?"Проверьте ставку":"Крутить";
  $("potential").textContent=valid()?money(stake()*x):"—";
  $("balance").textContent=state?money(state.balance):"—";
}
function select(n){
  x=n;
  document.body.className="";
  for(const btn of $("choices").children)btn.setAttribute("aria-pressed",String(Number(btn.value)===x));
  const span=360/x;
  $("arc").setAttribute("transform","rotate("+(-90-span/2)+" 160 160)");
  $("arc").setAttribute("stroke-dasharray",span+" "+(360-span));
  $("sector").textContent="Сектор "+Math.round(100/x)+"%";
  $("caption").textContent="Шанс успеха";
  $("value").textContent=chances[x]+"%";
  $("factor").textContent="×"+x;
  $("status").textContent="Попадите в мятный сектор";
  controls();
}
for(const key of Object.keys(chances)){
  const btn=document.createElement("button");
  btn.textContent="×"+key;btn.value=key;
  btn.onclick=()=>select(Number(key));
  $("choices").append(btn);
}
$("odds").textContent=Object.entries(chances).map(([m,p])=>"×"+m+" — "+p+"%").join("  ·  ");
$("stake").oninput=()=>select(x);
function setStake(n){
  $("stake").value=Math.min(limit(),Math.max(1000,Math.round(n)||1000))/100;
  select(x);
}
$("half").onclick=()=>setStake(stake()/2);
$("double").onclick=()=>setStake(stake()*2);
$("max").onclick=()=>setStake(limit());

let local={version:0,balance:1000000};
async function request(input){
  if(live)return accountApi("/api/games/upgrade/"+(input?"play":"state"),
    input?{method:"POST",body:JSON.stringify(input)}:{});
  try{local=JSON.parse(sessionStorage.getItem("upgrade.v1"))||local}catch{}
  if(input){
    if(local.version!==input.version||local.due)throw new Error("Обновите раунд");
    const round=roll(input,local.balance,n=>Math.floor(Math.random()*n));
    local={version:local.version+1,balance:local.balance-round.stake,round,due:Date.now()+duration};
  }else if(local.due&&local.due<=Date.now()){
    local.balance+=local.round.payout;
    local.due=0;
  }
  try{sessionStorage.setItem("upgrade.v1",JSON.stringify(local))}catch{}
  return {...local,pending:!!local.due,remaining:Math.max(0,(local.due||0)-Date.now())};
}
async function animate(round,ms){
  const needle=$("needle");
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const end=angle+360*Math.ceil(4*ms/duration)+(round.angle-angle+360)%360;
  const rotate=n=>"rotate("+n+"deg)";
  const anim=!reduced&&ms>150&&needle.animate?.(
    [{transform:rotate(angle)},{transform:rotate(end)}],
    {duration:ms,easing:"cubic-bezier(.14,.55,.18,1)"});
  let tick;
  const start=performance.now();
  function click(){
    const t=(performance.now()-start)/ms;
    if(t>=1)return;
    note(1100-430*t,.045,0,.027);
    tick=setTimeout(click,55+260*t*t);
  }
  if(ms>0)click();
  try{if(anim)await anim.finished;else await wait(ms)}
  finally{clearTimeout(tick);angle=round.angle;needle.style.transform=rotate(angle)}
}
function result(round){
  const won=round.payout>0;
  document.body.className=won?"win":"loss";
  $("status").textContent=won?"Выигрыш  +"+money(round.payout):"Промах  −"+money(round.stake);
  $("caption").textContent=won?"Попадание":"Мимо сектора";
  $("value").textContent=won?"×"+round.x:"×0";
  $("factor").textContent="Шанс "+chances[round.x]+"%";
  (won?[523,659,784,1047]:[247,165,123]).forEach((f,i)=>note(f,.32,i*.09));
}
async function run(play=false){
  if(busy)return;
  busy=true;
  const version=state?.version;
  const input=play?{version,x,stake:stake()}:null;
  const recovering=retry&&state?.pending;
  retry=false;
  select(x);
  $("status").textContent=play?"Принимаем ставку…":"Обновляем баланс…";
  try{
    try{state=await request(input)}
    catch(e){
      if(!play)throw e;
      state=await request();
      if(state.version===version){
        $("status").textContent=e.status===400?e.message:"Ставка не подтверждена. Проверьте баланс.";
        return;
      }
    }
    const {round,pending}=state;
    if(pending){
      $("stake").value=round.stake/100;
      select(round.x);
      $("status").textContent="Ставка  −"+money(round.stake);
      await animate(round,state.remaining);
      $("status").textContent="Проверяем результат…";
      do{
        state=await request();
        if(state.pending)await wait(Math.max(80,state.remaining));
      }while(state.pending);
      result(round);
    }else if(round&&(recovering||play||version!=null&&state.version!==version)){
      select(round.x);
      angle=round.angle;
      $("needle").style.transform="rotate("+angle+"deg)";
      result(round);
    }else $("status").textContent="Попадите в мятный сектор";
  }catch{
    retry=true;
    $("status").textContent="Нет связи. Обновите без новой ставки.";
  }finally{busy=false;controls()}
}
$("play").onclick=()=>{audio();void run(!retry)};
window.addEventListener("pageshow",e=>{if(e.persisted)void run()});
void run();
