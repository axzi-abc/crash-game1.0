import {accountApi,hasTelegramAccount} from "./game-account.js?v=288";
import {roll,history as addResult} from "../backend/src/limbo-rules.mjs";
const $=id=>document.getElementById(id);
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const money=c=>(c/100).toLocaleString("ru-RU",{maximumFractionDigits:2})+" ₵";
const fmt=n=>(n/100).toFixed(2)+"×";
const live=hasTelegramAccount();
if(live){window.Telegram.WebApp.ready();window.Telegram.WebApp.expand()}
else $("wallet").textContent="Локально";
const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
let lite=reduced||navigator.hardwareConcurrency<=4||navigator.deviceMemory<=3;
document.body.classList.toggle("lite",lite);
let ctx,muted=false;
try{muted=localStorage.getItem("limbo.mute")==="1"}catch{}
function audio(){
  if(muted)return;
  try{
    ctx??=new (window.AudioContext||window.webkitAudioContext)();
    ctx.resume().catch(()=>{});
  }catch{}
}
function tone(hz,end,length,delay=0,volume=.04){
  if(!ctx||muted||document.hidden)return;
  const t=ctx.currentTime+delay,osc=ctx.createOscillator(),gain=ctx.createGain();
  osc.frequency.setValueAtTime(hz,t);
  osc.frequency.exponentialRampToValueAtTime(end,t+length);
  gain.gain.setValueAtTime(.0001,t);
  gain.gain.exponentialRampToValueAtTime(volume,t+.008);
  gain.gain.exponentialRampToValueAtTime(.0001,t+length);
  osc.connect(gain).connect(ctx.destination);osc.start(t);osc.stop(t+length);
}
$("sound").setAttribute("aria-pressed",String(!muted));
$("sound").onclick=()=>{
  muted=!muted;
  if(muted){ctx?.close().catch(()=>{});ctx=null}else{audio();tone(650,900,.15)}
  $("sound").setAttribute("aria-pressed",String(!muted));
  try{localStorage.setItem("limbo.mute",muted?"1":"0")}catch{}
};
let local={version:0,balance:1000000,recent:[]};
async function request(input){
  if(live)return accountApi("/api/games/limbo/"+(input?"play":"state"),
    input?{method:"POST",body:JSON.stringify(input)}:{});
  try{local=JSON.parse(sessionStorage.getItem("limbo.v1"))||local}catch{}
  if(input){
    if(local.version!==input.version||local.due)throw Error();
    const round=roll(input,local.balance,n=>Math.floor(Math.random()*n));
    local={...local,version:local.version+1,balance:local.balance-round.stake,round,due:Date.now()+round.duration};
  }else if(local.due&&local.due<=Date.now()){
    local.balance+=local.round.payout;
    local.recent=addResult(local.recent,local.round);
    local.due=0;
  }
  try{sessionStorage.setItem("limbo.v1",JSON.stringify(local))}catch{}
  return {...local,pending:!!local.due,remaining:Math.max(0,(local.due||0)-Date.now())};
}
let state,busy=false,retry=true,auto=false,stop=false,left=0;
const stake=()=>/^\d+$/.test($("stake").value)?Number($("stake").value)*100:0;
const target=()=>/^\d+([.,]\d{1,2})?$/.test($("target").value)?Math.round(Number($("target").value.replace(",","."))*100):0;
function error(){
  if(target()<110||target()>100000)return "Цель 1,1–1000";
  if(stake()<1000||stake()>1e9)return "Ставка от 10";
  if(stake()>state?.balance)return "Мало монет";
  return "";
}
function update(){
  const n=target(),ok=n>=110&&n<=100000;
  $("balance").textContent=state?money(state.balance):"—";
  $("chance").textContent=ok?(8800/n).toLocaleString("ru-RU",{maximumFractionDigits:4})+"%":"—";
  $("potential").textContent=ok&&stake()?money(stake()/100*n):"—";
  for(const btn of $("presets").children)btn.setAttribute("aria-pressed",String(Number(btn.value)===n));
  for(const el of document.querySelectorAll(".panel input,.panel select,#presets button,.entry button"))el.disabled=busy||retry;
  $("auto").disabled=auto?stop:busy||retry||!!error();
  $("auto").textContent=auto?(stop?"Стоп…":"Стоп · "+left):"Авто";
  $("auto").classList.toggle("stop",auto);
  $("play").disabled=busy||(!retry&&!!error());
  $("play").textContent=busy?"Ожидание…":retry?"Обновить":error()||"Играть";
}
function paintHistory(){
  const list=$("history");
  list.replaceChildren();
  for(const item of state.recent){
    const tag=document.createElement("span");
    tag.textContent=fmt(item.result);
    tag.classList.toggle("hit",item.won);
    list.append(tag);
  }
  if(!state.recent.length)list.innerHTML="<span>Здесь появятся последние 15 результатов</span>";
  list.scrollLeft=0;
}
function display(n){
  $("counter").textContent=fmt(n);
  $("counter").classList.toggle("long",n>=10000);
}
function animate(round,ms){
  $("sky").className="running";
  $("phase").textContent="ЦЕЛЬ "+fmt(round.target);
  $("message").textContent="−"+money(round.stake);
  display(100);
  if(ms>30)tone(160,1050,ms/1000,0,.065);
  const start=performance.now(),log=Math.log(round.result/100);
  let prev=0,lastTick=-1;
  return new Promise(resolve=>{
    function frame(t){
      const elapsed=Math.max(0,t-start);
      if(elapsed>=ms||document.hidden){resolve();return}
      if(elapsed-prev>(lite?49:25)){
        if(prev&&elapsed-prev>90&&!lite){lite=true;document.body.classList.add("lite")}
        prev=elapsed;
        const f=elapsed/ms;
        if(!reduced)display(Math.floor(100*Math.exp(log*f)));
        const tick=Math.floor(f*10);
        if(tick!==lastTick){tone(680+tick*60,400,.045,0,.025);lastTick=tick}
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}
function finish(round){
  display(round.result);
  $("sky").className=round.payout?"win":"loss";
  $("phase").textContent=round.payout?"ВЫИГРЫШ":"НИЖЕ ЦЕЛИ";
  $("message").textContent=round.payout?"+"+money(round.payout):"−"+money(round.stake);
  if(round.payout)[523,659,784,1047].forEach((f,i)=>tone(f,f,.32,i*.065));
  else tone(155,48,.46,0,.09);
}
async function resolveRound(){
  const {round,version,remaining}=state;
  update();
  await animate(round,remaining);
  display(round.result);
  do{
    state=await request();
    if(state.version!==version){stop=true;throw Error()}
    if(state.pending)await wait(Math.max(60,state.remaining));
  }while(state.pending);
  finish(round);
  paintHistory();
  update();
}
async function sync(){
  const previous=state;
  state=await request();
  paintHistory();
  if(state.pending)await resolveRound();
  else if(state.round&&(previous?.pending||previous&&previous.version!==state.version))finish(state.round);
  else{
    $("sky").className="";
    $("phase").textContent=state.round?"ПОСЛЕДНИЙ ИТОГ":"МНОЖИТЕЛЬ";
    display(state.round?.result??100);
    $("message").textContent=live?"Виртуальные монеты":"Локальный баланс";
  }
  retry=false;
}
async function run(count=0){
  if(busy)return;
  busy=true;stop=false;left=count;auto=count>1;update();
  try{
    if(!count){await sync();return}
    while(left&&!stop&&!document.hidden&&!error()){
      state=await request({version:state.version,target:target(),stake:stake(),turbo:$("turbo").checked});
      await resolveRound();
      left--;update();
      if(left&&!stop&&!error())await wait($("turbo").checked?230:520);
    }
  }catch{
    stop=true;
    try{await sync()}
    catch{
      retry=true;
      $("sky").className="";
      $("message").textContent="Нет связи. Обновите раунд.";
    }
  }finally{busy=false;auto=false;update()}
}
for(const x of [2,3,5,10,50,100]){
  const btn=document.createElement("button");
  btn.textContent="×"+x;btn.value=x*100;
  btn.onclick=()=>{$("target").value=x.toFixed(2);update()};
  $("presets").append(btn);
}
$("target").oninput=$("stake").oninput=update;
function setStake(n){
  $("stake").value=Math.max(10,Math.floor(Math.min(1e9,n,state.balance)/100));
  update();
}
$("half").onclick=()=>setStake(stake()/2);
$("double").onclick=()=>setStake(stake()*2);
$("max").onclick=()=>setStake(state.balance);
$("info").onclick=()=>$("rules").showModal();
$("play").onclick=()=>{audio();void run(retry?0:1)};
function halt(){stop=true;update()}
$("auto").onclick=()=>{if(auto)return halt();audio();void run(Number($("count").value))};
document.addEventListener("visibilitychange",()=>{if(document.hidden)halt();else if(!busy)void run()});
window.addEventListener("pagehide",halt);
window.addEventListener("pageshow",e=>{if(e.persisted)void run()});
void run();
