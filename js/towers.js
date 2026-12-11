import { accountApi, hasTelegramAccount } from "./game-account.js";

const $ = id => document.getElementById(id);
const FLOORS = 9, COLUMNS = 4;
const REWARD = { easy: 400, normal: 1100, hard: 3300 };
const SAFE_COUNT = { easy: 3, normal: 2, hard: 1 };
const fmt = cents => (Number(cents || 0) / 100).toLocaleString("ru-RU", {minimumFractionDigits:2,maximumFractionDigits:2})+" ₵";
const bestKey = "arcade.towers.best-floor.v2";
const board=$("board"),stage=$("stage"),wave=$("wave"),shock=$("shockRing"),debris=$("debris");
const live = hasTelegramAccount();
let best=0;
try { best=Math.max(0,Math.min(FLOORS,Number(localStorage.getItem(bestKey))||0)) } catch {}
let state={phase:"idle",mode:"normal",floor:0,roundId:null,history:[],earnedCents:0,balanceCents:null,dailyEarnedCents:0,dailyLimitCents:150000};
let pending=false, demo=false, practice=false, demoRows=[], autoTimer=0, version=0;

function icon(symbol){
 const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
 svg.setAttribute("viewBox",symbol==="brickArt"?"0 0 124 86":"0 0 108 98");
 svg.setAttribute("aria-hidden","true");
 const use=document.createElementNS("http://www.w3.org/2000/svg","use");
 use.setAttribute("href","#"+symbol);
 svg.append(use);
 return svg;
}
function status(text){$("status").textContent=text}
function saveBest(floor){
 if(floor<=best)return;
 best=floor;
 try { localStorage.setItem(bestKey,String(best)) } catch {}
}
function randomInt(n){
 if(globalThis.crypto?.getRandomValues){const a=new Uint32Array(1);crypto.getRandomValues(a);return a[0]%n}
 return Math.floor(Math.random()*n);
}
function makeDemoRows(mode){
 return Array.from({length:FLOORS},()=>{
  const cols=[0,1,2,3],count=SAFE_COUNT[mode];
  for(let i=0;i<count;i++){const j=i+randomInt(COLUMNS-i);[cols[i],cols[j]]=[cols[j],cols[i]]}
  return {safe:cols.slice(0,count)};
 });
}
function stopAuto(){clearTimeout(autoTimer);autoTimer=0;version++}
function resetEffects(){
 stage.classList.remove("collapse","complete","success-impact");
 wave.classList.remove("play");shock.classList.remove("play");debris.replaceChildren();
}
function updateControls(){
 const active=state.phase==="playing",lock=pending;
 $("balance").textContent=state.balanceCents===null?"— ₵":fmt(state.balanceCents);
 $("score").textContent=fmt(state.earnedCents);
 $("best").textContent=best+" / "+FLOORS;
 const remain=Math.max(0,(state.dailyLimitCents??150000)-(state.dailyEarnedCents||0));
 $("daily").textContent=state.balanceCents===null?"— ₵":fmt(remain);
 $("reward").textContent="+"+fmt(REWARD[state.mode]);
 $("floorLabel").textContent="ЭТАЖ "+state.floor+" / "+FLOORS;
 $("progressLabel").textContent=Math.round(100*state.floor/FLOORS)+"%";
 $("progressBar").style.width=(100*state.floor/FLOORS)+"%";
 $("modeTag").textContent=demo?"АВТОДЕМО · БЕЗ НАГРАД":practice?"ТРЕНИРОВКА · БЕЗ НАГРАД":active?"РАУНД АКТИВЕН":"TOWERS · INFERNO";
 $("difficulty").disabled=active||lock;
 $("start").disabled=active||lock;
 $("start").querySelector(".primary-label").textContent=state.phase==="idle"?"Начать раунд":"Новый раунд";
 $("finish").disabled=!active||lock;
 $("demo").disabled=lock||(active&&!demo);
 $("demo").textContent=demo&&active?"■ Остановить демонстрацию":"▶ Авто-демонстрация без наград";
}
function render(){
 board.replaceChildren();
 const history=new Map((state.history||[]).map(h=>[h.floor,h]));
 for(let i=FLOORS-1;i>=0;i--){
  const seen=history.get(i),current=state.phase==="playing"&&state.floor===i;
  const row=document.createElement("div");row.className="row";
  row.dataset.floor=String(i);
  row.style.setProperty("--delay",(8-i)*28+"ms");
  row.style.setProperty("--swing",(15+i*2)+"deg");
  row.style.setProperty("--fall",(36+i*11)+"px");
  row.classList.toggle("active",current);
  row.classList.toggle("done",Boolean(seen?.success));
  row.classList.toggle("failed",seen?.success===false);
  const number=document.createElement("span");number.className="row-num";number.textContent=String(i+1).padStart(2,"0");row.append(number);
  for(let j=0;j<COLUMNS;j++){
   const btn=document.createElement("button");btn.type="button";btn.className="cell";
   btn.disabled=!current||pending;
   btn.setAttribute("aria-label","Этаж "+(i+1)+", клетка "+(j+1));
   if(seen){
    const safe=seen.safeColumns.includes(j),chosen=seen.selected===j;
    btn.classList.add(safe?"revealed-safe":"revealed-bomb");
    if(chosen)btn.classList.add(safe?"safe-chosen":"bad-chosen");
    btn.append(icon(safe?"brickArt":"bombArt"));
    btn.setAttribute("aria-label","Этаж "+(i+1)+", клетка "+(j+1)+": "+(safe?"кирпич":"бомба"));
   }else{
    const cover=document.createElement("span");cover.className="closed";cover.textContent="✦";cover.setAttribute("aria-hidden","true");btn.append(cover);
   }
   if(current&&!pending)btn.addEventListener("click",()=>choose(i,j));
   row.append(btn);
  }
  board.append(row);
 }
 updateControls();
}
function pulse(floor){
 const row=board.querySelector('[data-floor="'+floor+'"]');
 if(!row)return;
 const rr=row.getBoundingClientRect(),ar=stage.getBoundingClientRect();
 const center=rr.top-ar.top+rr.height/2;
 wave.style.top=center+"px";shock.style.top=center+"px";
 stage.classList.remove("success-impact");
 wave.classList.remove("play");shock.classList.remove("play");
 void wave.offsetWidth;
 wave.classList.add("play");shock.classList.add("play");stage.classList.add("success-impact");
}
function collapse(floor){
 const row=board.querySelector('[data-floor="'+floor+'"]'),r=row?.getBoundingClientRect(),s=stage.getBoundingClientRect();
 const cx=r?r.left-s.left+r.width/2:s.width/2,cy=r?r.top-s.top+r.height/2:s.height/2;
 debris.replaceChildren();
 for(let i=0;i<42;i++){
  const shard=document.createElement("i");shard.className="shard";
  shard.style.left=(cx+randomInt(190)-95)+"px";
  shard.style.top=(cy+randomInt(90)-45)+"px";
  shard.style.setProperty("--w",(5+randomInt(15))+"px");
  shard.style.setProperty("--h",(4+randomInt(13))+"px");
  shard.style.setProperty("--dx",(randomInt(410)-200)+"px");
  shard.style.setProperty("--dy",(85+randomInt(195))+"px");
  shard.style.setProperty("--spin",(randomInt(900)-450)+"deg");
  shard.style.setProperty("--delay",(randomInt(120))+"ms");
  debris.append(shard);
 }
 stage.classList.add("collapse");
}
function apply(next){
 if(!next||typeof next.phase!=="string"||!Array.isArray(next.history))throw new Error("Сервер вернул неполное состояние Towers");
 state=next;
 if(!demo)saveBest(state.floor);
 render();
}
async function recover(message){
 if(demo||practice)return;
 try {const actual=await accountApi("/api/games/towers/state");apply(actual);status(message+" Состояние синхронизировано с сервером.")}catch{status(message+" Попробуй обновить страницу.")}
}
async function begin(demonstration=false){
 if(pending||state.phase==="playing")return;
 pending=true;stopAuto();resetEffects();demo=demonstration;practice=!live;const mode=$("difficulty").value;
 try{
  if(demo||practice){
   demoRows=makeDemoRows(mode);
   state={phase:"playing",mode,floor:0,roundId:null,history:[],earnedCents:0,balanceCents:state.balanceCents,dailyEarnedCents:state.dailyEarnedCents,dailyLimitCents:150000};
   status(live?"Авто-демонстрация. Общий баланс не меняется.":"Демо вне Telegram. Для общего баланса открой ARCADE через бота.");
  }else{
   const next=await accountApi("/api/games/towers/start",{method:"POST",body:JSON.stringify({mode})});
   apply(next);status("Выбери любую закрытую клетку на первом этаже. Подсказок нет.");
  }
 }catch(e){status("Не удалось начать: "+(e.message||"ошибка сервера"))}
 finally{pending=false;render();if(demo&&state.phase==="playing")scheduleAuto()}
}
async function choose(floor,column){
 if(pending||state.phase!=="playing"||floor!==state.floor)return;
 pending=true;const snapshot=version;
 render();
 const activeRow=board.querySelector('[data-floor="'+floor+'"]');
 activeRow?.children[column+1]?.classList.add("checking");
 try{
  let next;
  if(demo||practice){
   const safe=demoRows[floor].safe;
   const success=safe.includes(column);
   next={...state,history:[...state.history,{floor,selected:column,safeColumns:safe,success}],
    floor:success?floor+1:floor,phase:!success?"lost":floor===FLOORS-1?"won":"playing"};
  }else{
   next=await accountApi("/api/games/towers/pick",{method:"POST",
    body:JSON.stringify({roundId:state.roundId,floor,column})});
  }
  if(snapshot!==version)return;
  const outcome=next.history.find(h=>h.floor===floor);
  apply(next);
  if(outcome?.success){
   pulse(floor);
   const credit=Number(next.lastPayoutCents||0);
   if(next.phase==="won"){stage.classList.add("complete");status(demo?"Демонстрация: вершина достигнута!":"Вершина! Ты покорил все девять этажей. Награда: "+fmt(next.earnedCents));}
   else status(demo?"Кирпич! Следующий этаж.":credit>0?"Кирпич! +"+fmt(credit)+" к общему балансу.": "Кирпич! Дневной лимит наград достигнут.");
  }else if(outcome?.success===false){
   collapse(floor);
   status(demo?"Бомба! Демонстрация закончена.":"Бомба! Башня рухнула. Начисленные "+fmt(next.earnedCents)+" остаются на общем балансе.");
  }else{status("Состояние раунда обновлено.");}
 }catch(e){await recover(e.message||"Не удалось подтвердить выбор.")}
 finally{pending=false;render();if(demo&&state.phase==="playing")scheduleAuto()}
}
function scheduleAuto(){
 const v=version;
 autoTimer=setTimeout(()=>{if(v===version&&demo&&state.phase==="playing"&&!pending)choose(state.floor,randomInt(COLUMNS))},800);
}
async function finish(){
 if(pending||state.phase!=="playing")return;
 pending=true;stopAuto();
 try{
  if(demo||practice)state.phase="finished";
  else apply(await accountApi("/api/games/towers/finish",{method:"POST",body:JSON.stringify({roundId:state.roundId})}));
  status(demo?"Демонстрация остановлена.":"Раунд завершён. Начисленные очки сохранены в общем балансе.");
 }catch(e){await recover(e.message||"Не удалось завершить.")}
 finally{pending=false;render()}
}
$("start").addEventListener("click",()=>begin(false));
$("demo").addEventListener("click",()=>{if(demo&&state.phase==="playing")finish();else begin(true)});
$("finish").addEventListener("click",finish);
$("difficulty").addEventListener("change",()=>{state.mode=$("difficulty").value;updateControls()});
async function init(){
 render();status("Подключаем общий баланс ARCADE…");
 if(!live){status("В браузере доступна тренировка без начислений. Общий баланс работает внутри Telegram Mini App.");return}
 pending=true;render();
 try{apply(await accountApi("/api/games/towers/state"));status(state.phase==="playing"?"Раунд восстановлен. Угадай безопасную клетку.":"Выбирай сложность и начинай. Никаких подсказок перед ходом.");}
 catch(e){status("Общий баланс недоступен: "+(e.message||"сервер ещё не обновлён")+". Для теста используй авто-демонстрацию.");}
 finally{pending=false;render()}
}
init();
if("serviceWorker"in navigator){navigator.serviceWorker.register("./sw.js?v=93",{updateViaCache:"none"}).catch(()=>{})}
