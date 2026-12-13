import {accountApi,hasTelegramAccount} from "./game-account.js?v=288";
import {initial,step,factors,depths,ladderFor} from "../backend/src/gold-fish-rules.mjs?v=318";
import {audio,animate,restore,setModel} from "./gold-ocean.js";
const $=id=>document.getElementById(id);
const money=c=>(c/100).toLocaleString("ru-RU",{maximumFractionDigits:2})+" ₵";
const x=n=>"×"+(n/100).toFixed(2).replace(".",",");
const live=hasTelegramAccount();
if(live){window.Telegram.WebApp.ready();window.Telegram.WebApp.expand()}
else $("wallet").textContent="Локально";
const stake=() => Number($("stake").value)*100;
let s=initial(),balance=1000000,busy=false,retry=true;
const counts=[0,1,5,10,25,50];
let count=0,series=null,timer;
const school=[document.querySelector(".near"),document.querySelector(".far")];
const track=Array.from({length:5},()=>{
  const el=document.createElement("span");
  el.append(document.createElement("small"),document.createTextNode(""));
  $("track").append(el);
  return el;
});
const targets=depths.map((_,i)=>{
  const option=new Option("",i+1);
  $("auto").add(option);
  return option;
});
async function request(input){
  if(live)return accountApi("/api/games/gold-fish/"+(input?"play":"state"),
    input?{method:"POST",body:JSON.stringify(input)}:{});
  let local={state:s,balance};
  try{local=JSON.parse(sessionStorage.getItem("goldFish.v1"))||local}catch{}
  if(input){
    local.state=step(local.state,local.balance,input,n=>Math.floor(Math.random()*n));
    local.balance+=local.state.payout-(input.action==="cast"?local.state.stake:0);
    try{sessionStorage.setItem("goldFish.v1",JSON.stringify(local))}catch{}
  }
  return local;
}
function status(){
  if(s.active)return s.gold?"Золотая рыба! Улов удвоен":s.goldLevel?"Удвоение действует":"Улов на крючке";
  if(s.payout)return (s.gold?"Золотая рыба! ":"Получено ")+money(s.payout);
  return s.level?"Акула сорвала улов":"Забросьте крючок";
}
function controls(){
  const blocked=busy||retry||s.active||!!series;
  for(const key of ["stake","half","twice","auto"])$(key).disabled=blocked;
  for(const n of counts){
    const button=$("series"+n);
    button.disabled=blocked;
    button.setAttribute("aria-pressed",String(n===count));
  }
  const amount=stake();
  const invalid=!/^\d+$/.test($("stake").value)||amount<1000||amount>1e9;
  const needsDepth=count>0&&!Number($("auto").value);
  $("play").disabled=busy||!!series||(!retry&&!s.active&&(invalid||amount>balance||needsDepth));
  $("take").disabled=!series&&(busy||retry||!s.active);
  $("take").classList.toggle("stop",!!series);
  $("take").firstChild.textContent=series?"Стоп ":"Забрать ";
  $("prize").textContent=series?"Цель "+depths[series.auto-1]+" м":s.active?money(s.stake/100*s.factor):"—";
  $("play").textContent=series?"Авто "+series.current+" / "+series.total:
    retry?"Обновить":s.active?"Глубже":count?"Старт · "+count:"Забросить";
  if(!busy&&!retry)$("status").textContent=s.active?status():invalid?"Ставка от 10 до 10 000 000":
    amount>balance?"Недостаточно монет":needsDepth?"Выберите глубину автовывода":status();
}
function stop(){
  if(!series)return;
  clearTimeout(timer);
  series=null;
  count=0;
  controls();
}
function schedule(batch){
  if(!batch||batch!==series)return;
  if(retry||document.hidden||(!s.active&&(batch.current>=batch.total||balance<batch.stake))||
     (s.active&&(s.auto!==batch.auto||s.stake!==batch.stake||s.level>=batch.auto))){
    stop();return;
  }
  timer=setTimeout(()=>{
    if(batch!==series)return;
    if(document.hidden){stop();return}
    if(!s.active)batch.current++;
    void run(s.active?"dive":"cast");
  },s.active?220:850);
}
function render(){
  const l=s.active?s.level:0;
  const ladder=ladderFor(s);
  targets.forEach((option,i)=>{
    const label=depths[i]+" м · "+x(ladder[i]).replace(/,00$/,"");
    if(option.text!==label)option.text=label;
  });
  $("balance").textContent=money(balance);
  $("depth").textContent=(depths[s.level-1]||0)+" м";
  $("caption").textContent=s.active?"Ваш улов":s.payout?s.gold?"Золотая рыба":"Улов забран":s.level?"Обрыв лески":"Первый улов";
  $("factor").textContent=x(s.level?s.factor:factors[0]);
  $("next").textContent=(s.active?"Глубже":"Заброс")+" · "+depths[l]+" м · "+x(ladder[l]);
  if(s.active){$("stake").value=s.stake/100;$("auto").value=s.auto}
  track.forEach((el,i)=>{
    const n=i+Math.max(0,Math.min(l-2,depths.length-track.length));
    el.className=n===l?"next":n<l?"done":"";
    el.firstChild.textContent=depths[n]+" м";
    el.lastChild.textContent=x(ladder[n]);
  });
  school.forEach((el,i)=>{
    el.hidden=l+i>=depths.length;
    el.querySelector("b").textContent=el.hidden?"":x(ladder[l+i]);
    setModel(el.querySelector(".sprite"),l+i);
  });
}
async function run(action){
  if(busy)return;
  const batch=series;
  busy=true;controls();
  $("status").textContent=action==="take"?"Поднимаем улов…":action?"Погружение…":"Проверяем раунд…";
  let failed=false;
  try{
    let data;
    try{
      data=await request(action?{action,version:s.version,stake:batch?.stake??stake(),auto:batch?.auto??Number($("auto").value)}:null);
    }catch(error){
      stop();
      if(!action)throw error;
      // Never replay an uncertain debit. Reconcile against the server version.
      data=await request();
      failed=data.state.version===s.version;
      action=null;
    }
    const before=data.balance-data.state.payout;
    s=data.state;balance=data.balance;retry=false;
    if(action){
      $("balance").textContent=money(before);
      try{await animate(s,action)}catch{restore(s)}
    }else restore(s);
    render();
  }catch{
    retry=true;$("status").textContent="Нет связи. Обновите раунд";
  }finally{
    busy=false;controls();
    schedule(batch);
    if(failed&&!retry)$("status").textContent="Ход не принят. Проверьте ставку";
  }
}
$("stake").oninput=$("auto").onchange=controls;
for(const n of counts)$("series"+n).onclick=()=>{
  if(!series&&!busy&&!s.active&&!retry){count=n;controls()}
};
for(const [id,k] of [["half",.5],["twice",2]])$(id).onclick=()=>{
  $("stake").value=Math.min(1e7,Math.max(10,Math.floor(stake()/100*k)||10));controls();
};
$("play").onclick=()=>{
  if(busy||series||$("play").disabled||document.hidden)return;
  audio();
  if(count&&!retry&&!s.active){
    series={current:1,total:count,stake:stake(),auto:Number($("auto").value)};
  }
  void run(retry?null:s.active?"dive":"cast");
};
$("take").onclick=()=>{
  if(series){stop();return}
  if(!busy&&!retry&&s.active){audio();void run("take")}
};
$("info").onclick=()=>{stop();$("rules").showModal()};
document.addEventListener("visibilitychange",()=>{if(document.hidden)stop()});
window.addEventListener("pagehide",stop);
window.addEventListener("offline",stop);
window.addEventListener("pageshow",e=>{if(e.persisted)void run()});
window.addEventListener("online",()=>{if(retry)void run()});
void run();
