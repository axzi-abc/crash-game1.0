import {accountApi,hasTelegramAccount} from "./game-account.js";
import {safeCount,floors,multiplier,start,move,view} from "../backend/src/towers-rules.mjs?v=4";

const $=id=>document.getElementById(id);
const live=hasTelegramAccount(), demoKey="towers.sky.4";
const money=new Intl.NumberFormat("ru-RU",{maximumFractionDigits:2});
const fmt=c=>money.format(c/100)+" ₵";
const stake=()=>Math.round(Number($("stake").value.replace(",","."))*100);
const active=()=>state.phase==="playing";
const say=t=>$("status").textContent=t;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let state=view(null,0),mode="normal",busy=false,ready=false,auto=false,stop=false;
let demo={round:null,balance:1000000};
if(!live) try{demo=JSON.parse(sessionStorage.getItem(demoKey))||demo}catch{}
$("mode").textContent=live?"ARCADE":"ДЕМО";
$("motion").checked=!matchMedia("(prefers-reduced-motion: reduce)").matches;
$("info").onclick=()=>$("rules").showModal();
const modes=[...document.querySelectorAll("[data-mode]")];
const rows=[];
for(let i=floors-1;i>=0;i--){
  const row=document.createElement("div");
  row.className="row";
  row.innerHTML="<span>"+(i+1)+"</span>";
  const tiles=Array.from({length:4},(_,j)=>{
    const tile=document.createElement("button");
    tile.innerHTML='<svg viewBox="0 0 48 40" aria-hidden="true"><use href="#seal"/></svg>';
    tile.onclick=()=>manual("pick",j,i);
    row.append(tile);
    return tile;
  });
  const odds=document.createElement("b");
  row.append(odds);
  $("board").append(row);
  rows[i]={row,tiles,odds};
  $("target").add(new Option((floors-i)+" этаж",floors-i));
}
$("target").value="2";
function controls(){
  const lock=busy||auto||active()||!ready;
  const valid=stake()>=1000 && stake()<=Math.min(1e9,state.balanceCents);
  for(const node of [...modes,$("stake"),$("half"),$("twice"),$("target"),$("rounds")])node.disabled=lock;
  $("play").disabled=busy||auto||(ready&&(active()?!state.floor:!valid));
  $("play").classList.toggle("cash",active()&&state.floor>0);
  $("play").textContent=busy?"Подождите…":!ready?"Обновить":active()?(state.floor?"Забрать "+fmt(state.payoutCents):"Выберите плиту"):!valid?(stake()>state.balanceCents?"Мало монет":"Проверьте сумму"):"Сделать ставку";
  $("run").disabled=auto?stop:lock||!valid;
  $("run").textContent=auto?(stop?"Завершаем…":"Стоп"):"Запустить";
  if(active())for(const t of rows[state.floor].tiles)t.disabled=auto||busy||!ready;
}
function draw(){
  $("balance").textContent=ready?fmt(state.balanceCents):"—";
  $("level").textContent=state.floor+" / "+floors;
  $("prize").textContent=fmt(state.payoutCents);
  for(const b of modes)b.setAttribute("aria-pressed",b.dataset.mode===mode);
  rows.forEach(({row,tiles,odds},i)=>{
    const open=state.history[i],current=active()&&state.floor===i;
    row.classList.toggle("active",current);
    const label=Number(multiplier(mode,i+1).toFixed(2))+"×";
    if(odds.textContent!==label)odds.textContent=label;
    tiles.forEach((t,j)=>{
      const symbol=!open?"seal":open.safe.includes(j)?"gem":"void";
      const cls="tile "+symbol+(open?.selected===j?" chosen":"");
      if(t.className!==cls){
        t.className=cls;
        t.firstChild.firstChild.setAttribute("href","#"+symbol);
        t.setAttribute("aria-label","Этаж "+(i+1)+", плита "+(j+1)+", "+({seal:"закрыта",gem:"кристалл",void:"ловушка"})[symbol]);
      }
      t.disabled=!current||busy||auto||!ready;
    });
  });
  controls();
  say(!active()&&state.phase!=="idle"?(state.phase==="lost"?"Ловушка · −"+fmt(state.stakeCents):(state.phase==="won"?"Вершина! ":"Зачислено ")+fmt(state.payoutCents)):
    active()?"Этаж "+(state.floor+1)+" · выберите золотую плиту":"Безопасных плит "+safeCount[mode]+" из 4 · RTP 88%");
}
const effects=new Set();
function clearEffects(){for(const a of effects)a.cancel();effects.clear()}
function animate(node,frames,duration,delay=0){
  if(!$("motion").checked||document.hidden||!node.animate)return;
  const a=node.animate(frames,{duration,delay,easing:"ease-out"});
  effects.add(a);
  a.onfinish=()=>effects.delete(a);
}
function reveal(i){
  const hit=state.history[i];
  if(!hit)return;
  const lost=state.phase==="lost";
  rows[i].tiles.forEach((tile,j)=>{
    animate(tile.firstChild,[{transform:"scale(.15) rotate(-35deg)"},{transform:"scale(1.25)"},{transform:"none"}],360,Math.abs(j-hit.selected)*40);
  });
  const origin=rows[i].tiles[hit.selected];
  const ring=document.createElement("i");
  ring.style.cssText="position:absolute;inset:5% 25%;border-radius:100%;pointer-events:none;z-index:3;border:2px solid "+(lost?"#ff7186":"#75ffdb");
  if($("motion").checked&&!document.hidden&&origin.animate){
    origin.append(ring);
    const a=ring.animate([{transform:"scale(.3)",opacity:1},{transform:"scale(9)",opacity:0}],450);
    effects.add(a);
    a.oncancel=a.onfinish=()=>{ring.remove();effects.delete(a)};
  }
  if(lost)rows.forEach(({row},k)=>animate(row,[
    {transform:"none"},{transform:"translate("+((k%2?1:-1)*12)+"px,14px) rotate("+(k%2?3:-3)+"deg)",opacity:.3},{transform:"none",opacity:1}
  ],470,Math.abs(k-i)*36));
  else if(active())animate(rows[state.floor].row,[{transform:"translateY(9px)",opacity:.5},{transform:"none",opacity:1}],280);
}
async function request(action,column){
  const body={roundId:state.roundId,floor:state.floor,column,mode,stakeCents:stake()};
  let next;
  if(live){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
    try{
      next=await accountApi("/api/games/towers/"+action,{signal:controller.signal,...(action==="state"?{}:{method:"POST",body:JSON.stringify(body)})});
    }finally{clearTimeout(timer)}
  }else{
    if(action==="start"){
      demo.round=start(demo.round,demo.balance,body,crypto.randomUUID(),n=>Math.floor(Math.random()*n));
      demo.balance-=body.stakeCents;
    }else if(action!=="state"){
      move(demo.round,action,body);
      if(demo.round.phase!=="playing")demo.balance+=view(demo.round,0).payoutCents;
    }
    next=view(demo.round,demo.balance);
    try{sessionStorage.setItem(demoKey,JSON.stringify(demo))}catch{}
  }
  if(!Number.isSafeInteger(next.payoutCents)||!Number.isSafeInteger(next.balanceCents)||!Array.isArray(next.history))throw Error("Обновляется сервер Towers");
  clearEffects();
  state=next;
  ready=true;
  if(state.mode)mode=state.mode;
  if(action==="state"&&active())$("stake").value=state.stakeCents/100;
  draw();
  if(action==="pick")reveal(body.floor);
  if(["won","finished"].includes(state.phase)&&action!=="state"){
    rows.forEach(({row},i)=>animate(row,[{transform:"none"},{transform:"translateY(-6px)",opacity:.65},{transform:"none",opacity:1}],340,i*45));
    animate($("prize"),[{transform:"scale(.7)"},{transform:"scale(1.12)"},{transform:"none"}],450);
  }
}
async function recover(error){
  ready=false;
  try{await request("state");say("Сверено с сервером · "+$("status").textContent)}
  catch{draw();say(error.name==="AbortError"?"Нет ответа · обновите состояние":error.message)}
}
async function manual(action,column,i){
  if(auto||busy||(action==="pick"&&(!active()||state.floor!==i)))return;
  busy=true;controls();
  const tile=action==="pick"?rows[i].tiles[column]:null;
  tile?.style.setProperty("opacity",".55");
  try{await request(action,column)}
  catch(e){if(action==="state"){ready=false;say(e.message)}else await recover(e)}
  finally{tile?.style.removeProperty("opacity");busy=false;controls()}
}
$("play").onclick=()=>manual(!ready?"state":active()?"finish":"start");
$("stake").oninput=controls;
for(const [id,factor] of [["half",.5],["twice",2]])$(id).onclick=()=>{
  $("stake").value=Math.min(1e9,Math.max(1000,Math.round((stake()||1000)*factor)))/100;controls();
};
for(const b of modes)b.onclick=()=>{
  clearEffects();mode=b.dataset.mode;state={...view(null,state.balanceCents),roundId:state.roundId};draw();
};
function halt(){if(auto){stop=true;controls()}}
document.addEventListener("visibilitychange",()=>{if(document.hidden){halt();clearEffects()}});
window.addEventListener("pagehide",halt);
$("run").onclick=async()=>{
  if(auto)return halt();
  if(busy||active()||!ready||document.hidden)return;
  const total=Number($("rounds").value),goal=Number($("target").value);
  auto=true;stop=false;controls();
  try{
    for(let n=1;n<=total&&!stop&&!document.hidden;n++){
      if(stake()>state.balanceCents){say("Автоставка остановлена · мало монет");break}
      await request("start");
      while(active()&&state.floor<goal){
        if(stop||document.hidden)break;
        await request("pick",Math.floor(Math.random()*4));
        if(active()&&state.floor<goal&&!stop)await wait(440);
      }
      if(active()&&state.floor)await request("finish");
      say("Авто "+n+"/"+total+" · "+$("status").textContent);
      if(n<total&&!stop)await wait(820);
    }
  }catch(e){await recover(e)}
  finally{auto=false;stop=false;controls()}
};
draw();manual("state");
if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js?v=94",{updateViaCache:"none"}).catch(()=>{});
