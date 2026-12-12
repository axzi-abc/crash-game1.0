import {accountApi,hasTelegramAccount} from "./game-account.js?v=287";
import {layouts,floors,multiplier,start,move,view} from "../backend/src/towers-rules.mjs?v=6";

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
$("wallet").textContent=live?"Баланс":"Локальный баланс";
$("motion").checked=!matchMedia("(prefers-reduced-motion: reduce)").matches;
$("info").onclick=()=>$("rules").showModal();
function motion(){
  document.body.classList.toggle("motion",$("motion").checked);
  document.body.classList.toggle("paused",document.hidden);
}
motion();
$("motion").onchange=()=>{motion();clearEffects()};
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
  const dots=document.createElement("i");
  dots.className="dots";
  row.append(odds);
  $("board").append(row);
  rows[i]={row,tiles,odds,dots};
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
function draw(picked=-1){
  $("stage").dataset.outcome=state.phase;
  $("balance").textContent=ready?fmt(state.balanceCents):"—";
  $("level").textContent=state.floor+" / "+floors;
  $("prize").textContent=fmt(state.payoutCents);
  for(const b of modes)b.setAttribute("aria-pressed",b.dataset.mode===mode);
  const counts=active()&&state.counts?state.counts:layouts[mode];
  rows.forEach(({row,tiles,odds,dots},i)=>{
    if(picked>=0 && i!==picked && i!==state.floor)return;
    const open=state.history[i],current=active()&&state.floor===i;
    row.classList.toggle("active",current);
    row.classList.toggle("passed",i<state.floor);
    const label=Number(multiplier(counts,i+1).toFixed(2))+"×";
    if(odds.dataset.label!==label || dots.dataset.n!==String(counts[i])){
      odds.dataset.label=label;
      dots.dataset.n=counts[i];
      odds.replaceChildren(label,dots);
      odds.setAttribute("aria-label",label+", безопасных плит "+counts[i]+" из 4");
    }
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
    active()?(auto?"Авто · этаж "+state.floor+" из "+state.target:"Этаж "+(state.floor+1)+" · безопасных плит "+counts[state.floor]+" из 4"):"На старте безопасны "+counts[0]+" из 4 плит");
}
const effects=new Set();
function clearEffects(){for(const a of effects)a.cancel();effects.clear()}
function animate(node,frames,duration,delay=0){
  if(!$("motion").checked||document.hidden||!node.animate)return;
  const a=node.animate(frames,{duration,delay,easing:"cubic-bezier(.2,.72,.24,1)",fill:"backwards"});
  effects.add(a);
  a.onfinish=()=>effects.delete(a);
  return a;
}
function transient(node,frames,duration,delay=0){
  const a=animate(node,frames,duration,delay);
  if(!a){node.remove();return}
  a.onfinish=a.oncancel=()=>{node.remove();effects.delete(a)};
}
function reveal(i){
  const hit=state.history[i];
  if(!hit||!$("motion").checked||document.hidden)return;
  const lost=state.phase==="lost",origin=rows[i].tiles[hit.selected];
  rows[i].tiles.forEach((tile,j)=>{
    const delay=Math.abs(j-hit.selected)*32;
    const alpha=j===hit.selected?1:.42;
    animate(tile.firstChild,[
      {transform:"perspective(120px) rotateY(88deg) scale(.65)",opacity:0},
      {transform:"perspective(120px) rotateY(-12deg) scale(1.1)",opacity:alpha,offset:.7},
      {transform:"none",opacity:alpha}
    ],235,delay);
  });
  const ring=document.createElement("i");
  ring.style.cssText="position:absolute;inset:5% 25%;border-radius:100%;pointer-events:none;border:2px solid "+(lost?"#ff7186":"#75ffdb");
  origin.append(ring);
  transient(ring,[{transform:"scale(.4)",opacity:1},{transform:"scale(5)",opacity:0}],360);
  if(lost){
    animate(origin,[0,-5,4,-3,2,0].map(x=>({transform:"translateX("+x+"px)"})),270);
    for(let k=i+1;k<rows.length;k++){
      animate(rows[k].row,[{transform:"none"},{transform:"translateY(12px)",opacity:.4},{transform:"none",opacity:1}],330,(k-i)*37);
    }
  }else if(active()){
    const next=rows[state.floor];
    animate(next.row,[{transform:"translateY(5px)",opacity:.65},{transform:"none",opacity:1}],180);
    const spark=document.createElement("i");
    spark.className="climb";
    rows[i].row.firstChild.append(spark);
    transient(spark,[{transform:"translateY(0) scale(.5)",opacity:0},
      {transform:"translateY(-42%)",opacity:1,offset:.45},
      {transform:"translateY(-100%)",opacity:0}],300);
    animate(next.odds,[{transform:"scale(.94)"},{transform:"scale(1.08)"},{transform:"none"}],240,80);
  }
}
function celebrate(){
  if(!$("motion").checked||document.hidden)return;
  const i=state.floor-1,origin=rows[i].tiles[state.history[i].selected];
  const a=origin.getBoundingClientRect(),b=$("balance").getBoundingClientRect();
  const x=a.left+a.width/2,y=a.top+a.height/2,dx=b.left+b.width/2-x,dy=b.top+b.height/2-y;
  for(let n=0;n<3;n++){
    const coin=document.createElement("i");
    coin.className="coin-flight";coin.textContent="₵";
    coin.style.left=x-12+"px";coin.style.top=y-12+"px";
    document.body.append(coin);
    transient(coin,[{transform:"scale(.5)",opacity:0},
      {transform:"translate("+ (dx*.4+22*(n-1)) +"px,"+(dy*.5-25)+"px)",opacity:1,offset:.46},
      {transform:"translate("+dx+"px,"+dy+"px) scale(.55)",opacity:0}],450,n*58);
  }
  animate($("balance"),[{transform:"none"},{transform:"scale(1.1)"},{transform:"none"}],250,360);
}
async function request(action,column,target=null){
  const body={version:6,target,roundId:state.roundId,floor:state.floor,column,mode,stakeCents:stake()};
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
  draw(action==="pick"&&active()?body.floor:-1);
  if(action==="pick")reveal(body.floor);
  if(["won","finished"].includes(state.phase)&&action!=="state"){
    celebrate();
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
  tile?.classList.add("checking");
  try{await request(action,column)}
  catch(e){if(action==="state"){ready=false;say(e.message)}else await recover(e)}
  finally{tile?.classList.remove("checking");busy=false;controls()}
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
document.addEventListener("visibilitychange",()=>{motion();if(document.hidden){halt();clearEffects()}});
window.addEventListener("pagehide",halt);
$("run").onclick=async()=>{
  if(auto)return halt();
  if(busy||active()||!ready||document.hidden)return;
  const total=Number($("rounds").value),goal=Number($("target").value);
  auto=true;stop=false;controls();
  try{
    for(let n=1;n<=total&&!stop&&!document.hidden;n++){
      if(stake()>state.balanceCents){say("Автоставка остановлена · мало монет");break}
      await request("start",undefined,goal);
      while(active()&&state.floor<goal){
        if(stop||document.hidden)break;
        await request("pick",Math.floor(Math.random()*4));
        if(active()&&state.floor<goal&&!stop)await wait(260);
      }
      if(active()&&state.floor)await request("finish");
      if(active()&&!state.floor){say("Авто остановлено · выберите первую плиту вручную");break}
      say("Авто "+n+"/"+total+" · "+$("status").textContent);
      if(n<total&&!stop)await wait(600);
    }
  }catch(e){await recover(e)}
  finally{auto=false;stop=false;controls()}
};
draw();manual("state");
if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js?v=287",{updateViaCache:"none"}).catch(()=>{});
