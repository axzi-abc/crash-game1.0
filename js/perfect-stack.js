import {accountApi,hasTelegramAccount} from "./game-account.js?v=288";
const $=id=>document.getElementById(id);
const app=document.querySelector(".ps-app"), stack=$("stack"), moving=$("moving");
const money=n=>(Number(n||0)/100).toLocaleString("ru-RU",{maximumFractionDigits:2})+" ₵";
const MIN_STAKE=1000,MAX_STAKE=1000000000,MAX_LEVEL=12;
const tg=window.Telegram?.WebApp,live=hasTelegramAccount();
if(live){tg.ready();tg.expand()}else $("balance").textContent="Локальный баланс";
let state=null,busy=false,clockOffset=0,localBalance=1000000,terminal=null;
try{localBalance=Number(localStorage.getItem("perfect-stack.balance"))||localBalance}catch{}
const localKey="perfect-stack.round";
const mult=level=>Math.round((1+level*.22)*100)/100;
const position=(s)=>{
 const elapsed=Math.max(0,(Date.now()+clockOffset-s.startedAt)/1000);
 const p=((elapsed*s.speed+s.phase)%2+2)%2;
 return (p<=1?p:2-p)*100;
};
function render(){
 $("balance").textContent=money(state?.balanceCents??localBalance);
 const r=state?.round;
 app.classList.toggle("is-playing",!!r);
 $("height").innerHTML=(r?.level||0)+' <small>/ 12</small>';
 $("multiplier").textContent="×"+mult(r?.level||0).toFixed(2);
 $("progress").firstElementChild.style.width=((r?.level||0)/MAX_LEVEL*100)+"%";
 $("potential").textContent=r&&r.level?money(Math.floor(r.stakeCents*mult(r.level))):"—";
 $("stake").disabled=!!r||busy;
 for(const id of ["half","double","max"])$(id).disabled=!!r||busy;
 $("main-action").disabled=busy||(!r&&!validStake());
 $("main-action").textContent=busy?"ОБРАБАТЫВАЕМ…":r?"ОПУСТИТЬ БЛОК":validStake()?"НАЧАТЬ БАШНЮ":"ПРОВЕРЬ СТАВКУ";
 $("cashout").hidden=!(r&&r.level>0);
 $("cashout").disabled=busy||!r||!r.level;
 $("cashout").textContent="ЗАБРАТЬ "+(r&&r.level?"×"+mult(r.level).toFixed(2):"");
 $("result-label").textContent=r?"ТВОЙ ТЕКУЩИЙ УРОВЕНЬ": "ГОТОВ К СТАРТУ";
 $("result-value").textContent=r?(r.level+" / 12 ЭТАЖЕЙ"):"12 ЭТАЖЕЙ";
 $("stage-status").textContent=r?"Лови момент и опускай блок":"Собери идеальную башню";
 $("hint").textContent=r?(r.level?"Продолжай строить или забери текущую выплату.":"Останови движущийся блок над основанием."):"Останови блок точно над предыдущим. Каждый этаж повышает множитель.";
 if(!r&&terminal){$("result-label").textContent=terminal.label;$("result-value").textContent=terminal.value;$("stage-status").textContent=terminal.status;app.classList.toggle("is-win",terminal.type==="win");app.classList.toggle("is-loss",terminal.type==="loss")}
 renderTower(r);
}
function validStake(){const n=Math.round(Number($("stake").value)*100);return Number.isSafeInteger(n)&&n>=MIN_STAKE&&n<=MAX_STAKE&&n<=(state?.balanceCents??localBalance)}
function renderTower(r){
 stack.querySelectorAll(".ps-block").forEach(el=>el.remove());
 if(!r){moving.style.display="none";return}
 moving.style.display="block";
 const blocks=r.blocks||[];
 blocks.forEach((b,i)=>{
   const el=document.createElement("div");el.className="ps-block";
   el.style.width=b.width+"%";el.style.left=b.center+"%";el.style.bottom=(13+i*15)+"px";
   stack.append(el);
 });
 moving.style.width=r.width+"%";
 moving.style.left=position(r)+"%";
 moving.style.bottom=(22+r.level*15)+"px";
}
function tick(){
 if(state?.round&&!busy){moving.style.left=position(state.round)+"%"}
 requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
function localLoad(){try{const x=JSON.parse(localStorage.getItem(localKey));if(x)localRound=x}catch{}}
let localRound=null;
async function request(action,payload={}){
 if(live)return accountApi("/api/games/perfect-stack/"+action,{method:action==="state"?"GET":"POST",...(action==="state"?{}:{body:JSON.stringify(payload)})});
 if(action==="state"){localLoad();return {balanceCents:localBalance,round:localRound,serverNow:Date.now()}}
 if(action==="start"){
   const stakeCents=payload.stakeCents;if(!Number.isSafeInteger(stakeCents)||stakeCents<MIN_STAKE||stakeCents>localBalance)throw new Error("Проверь ставку и баланс");
   if(localRound)throw new Error("У тебя уже есть активная башня");
   localBalance-=stakeCents;localRound={stakeCents,level:0,width:100,center:50,blocks:[],startedAt:Date.now(),speed:.58+Math.random()*.2,phase:Math.random()};
 }else if(action==="place"){
   if(!localRound)throw new Error("Раунд не найден");
   const r=localRound,x=position(r),left=Math.max(r.center-r.width/2,x-r.width/2),right=Math.min(r.center+r.width/2,x+r.width/2),overlap=Math.max(0,right-left);
   if(overlap<9){localRound=null;try{localStorage.removeItem(localKey)}catch{};try{localStorage.setItem("perfect-stack.balance",String(localBalance))}catch{};return {success:false,balanceCents:localBalance,serverNow:Date.now()}}
   r.center=(left+right)/2;r.width=overlap;r.level++;r.blocks.push({center:r.center,width:r.width});const placed={center:r.center,width:r.width,level:r.level};r.startedAt=Date.now();r.speed=.58+Math.random()*.2;r.phase=Math.random();
   if(r.level>=MAX_LEVEL){const payout=Math.floor(r.stakeCents*mult(r.level));localBalance+=payout;localRound=null;try{localStorage.setItem("perfect-stack.balance",String(localBalance));localStorage.removeItem(localKey)}catch{};return {success:true,complete:true,payoutCents:payout,balanceCents:localBalance,round:null,placed}}
 }
 if(action==="cashout"){
   if(!localRound||!localRound.level)throw new Error("Сначала построй хотя бы один этаж");
   const payout=Math.floor(localRound.stakeCents*mult(localRound.level));localBalance+=payout;localRound=null;
   try{localStorage.setItem("perfect-stack.balance",String(localBalance));localStorage.removeItem(localKey)}catch{}
   return {success:true,payoutCents:payout,balanceCents:localBalance,round:null}
 }
 try{if(localRound)localStorage.setItem(localKey,JSON.stringify(localRound));localStorage.setItem("perfect-stack.balance",String(localBalance))}catch{}
 return {success:true,balanceCents:localBalance,round:localRound,serverNow:Date.now()};
}
async function sync(){
 try{const data=await request("state");state=data;clockOffset=(data.serverNow||Date.now())-Date.now();render()}
 catch(e){$("stage-status").textContent=e.message;$("main-action").disabled=true}
}
function setStake(v){const bal=state?.balanceCents??localBalance;$("stake").value=Math.min(bal,Math.max(MIN_STAKE,Math.round(v)||MIN_STAKE))/100;render()}
$("stake").addEventListener("input",render);
$("half").onclick=()=>setStake(Math.round(Number($("stake").value)*50));
$("double").onclick=()=>setStake(Math.round(Number($("stake").value)*200));
$("max").onclick=()=>setStake(state?.balanceCents??localBalance);
$("info").onclick=()=>$("rules").showModal();
async function action(name){
 if(busy)return;if(name==="start")terminal=null;busy=true;render();
 try{
   const payload=name==="start"?{stakeCents:Math.round(Number($("stake").value)*100)}:{};
   const before=state?.round;
   const data=await request(name,payload);
   clockOffset=(data.serverNow||Date.now())-Date.now();
   if(name==="place"&&data.success){
     const placed=data.placed;
     if(placed){moving.style.transition="left .34s cubic-bezier(.2,.8,.2,1),width .34s,bottom .34s";moving.style.left=placed.center+"%";moving.style.width=placed.width+"%";moving.style.bottom=(13+(placed.level-1)*15)+"px";await new Promise(r=>setTimeout(r,360));moving.style.transition=""}
   }
   if(name==="place"&&!data.success){
     terminal={label:"БАШНЯ ОБРУШИЛАСЬ",value:"×0",status:"Блок не попал на башню",type:"loss"};
     state={balanceCents:data.balanceCents,round:null};render();return;
   }
   state={...data,round:data.round??null};
   render();
   if(data.complete||name==="cashout"){
     app.classList.add("is-win");$("result-label").textContent="ВЫИГРЫШ ЗАЧИСЛЕН";$("result-value").textContent="+"+money(data.payoutCents);$("stage-status").textContent="Отличная башня!";
   }
 }catch(e){$("stage-status").textContent=e.message||"Не удалось выполнить действие";if(name==="start")await sync()}
 finally{busy=false;render()}
}
$("main-action").onclick=()=>action(state?.round?"place":"start");
$("cashout").onclick=()=>action("cashout");
window.addEventListener("pageshow",e=>{if(e.persisted)void sync()});
void sync();