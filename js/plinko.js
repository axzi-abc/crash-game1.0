import {loadServerBalance,playPlinkoOnServer,loadPlinkoHistory} from "./game-account.js";

const $=id=>document.getElementById(id);
let balance=0,risk="medium",busy=false,ready=false,lastBoardWidth=0;
let ballCount=1,autoRunning=false,autoStopRequested=false,autoRoundsLeft=0;
const tables={
 low:[3.7,1.5,1.1,.9,.8,.9,1.1,1.5,3.7],
 medium:[10,2.7,1.35,.68,.38,.68,1.35,2.7,10],
 high:[18,4,1.4,.35,.15,.35,1.4,4,18]
};
const riskNames={low:"НИЗКИЙ",medium:"СРЕДНИЙ",high:"ВЫСОКИЙ"};
const fmt=n=>(n/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
const rawBet=()=>Math.max(1,Math.floor(Number($("betInput").value)||1));
const minTotal=()=>ballCount*10;
const bet=()=>Math.max(minTotal(),Math.floor(rawBet()/ballCount)*ballCount);
const ballPose=(x,y,angle,scale=1)=>"translate3d("+x+"px,"+y+"px,0) translate(-50%,-50%) rotate("+angle+"deg) scale("+scale+")";

function setStatus(message){
 const node=$("plinkoStatusText")||$("plinkoStatus");
 if(node)node.textContent=message;
}
function render(){
 $("balance").innerHTML=fmt(balance)+' <small>₽</small>';
 $("betInput").min=String(minTotal());
 $("betInput").max=String(Math.min(1000000,Math.floor(balance/100)));
 $("dropButton").disabled=!ready||busy||autoRunning||balance<bet()*100||bet()*100>balance;
 document.querySelectorAll("[data-bet]").forEach(button=>button.classList.toggle("active",Number(button.dataset.bet)===bet()));
 $("perBallNote").textContent=ballCount+" "+(ballCount===1?"шарик":ballCount<5?"шарика":"шариков")+" · "+fmt((bet()*100)/ballCount)+" ₽ на каждый";
 document.querySelectorAll("[data-balls]").forEach(button=>{
  const selected=Number(button.dataset.balls)===ballCount;
  button.classList.toggle("selected",selected);
  button.setAttribute("aria-pressed",String(selected));
 });
 const locked=busy||autoRunning;
 ["betInput","minusBet","plusBet","autoRounds"].forEach(id=>$(id).disabled=locked);
 document.querySelectorAll("[data-bet],[data-balls],[data-risk]").forEach(button=>button.disabled=locked);
 $("autoToggle").disabled=!ready||busy||autoRunning;
 $("autoStop").disabled=!autoRunning;
 $("autoState").textContent=autoRunning?"АКТИВНА · "+autoRoundsLeft+" РАУНДОВ":"ВЫКЛЮЧЕНА";
 $("autoToggle").textContent=autoRunning?"АВТО ИДЁТ":"ЗАПУСТИТЬ АВТО";
 $("autoHint").textContent=autoRunning?"Можно остановить после текущего раунда":"Используются текущие ставка, риск и количество шариков";
}
function buildBoard(){
 const board=$("plinkoBoard"),pegs=$("plinkoPegs");
 pegs.replaceChildren();
 const pegPitch=board.clientWidth*.09;
 for(let row=0;row<8;row++){
  const line=document.createElement("div");
  line.className="peg-row";line.dataset.row=String(row);
  for(let n=0;n<row+2;n++)line.append(document.createElement("i"));
  pegs.append(line);
  const pegSize=line.firstElementChild?.getBoundingClientRect().width||8;
  line.style.gap=Math.max(0,pegPitch-pegSize)+"px";
 }
 $("plinkoSlots").replaceChildren();
 tables[risk].forEach(value=>{
  const slot=document.createElement("span");slot.textContent=value+"x";$("plinkoSlots").append(slot);
 });
 lastBoardWidth=board.clientWidth;
}
function updateRisk(){
 document.documentElement.dataset.risk=risk;
 $("riskPreview").textContent=tables[risk].map(value=>value+"x").join(" · ");
 $("riskLabel").textContent=riskNames[risk];
 document.querySelectorAll("[data-risk]").forEach(button=>{
  const selected=button.dataset.risk===risk;
  button.classList.toggle("selected",selected);button.setAttribute("aria-pressed",String(selected));
 });
 $("plinkoSlots").querySelectorAll("span").forEach((slot,index)=>slot.textContent=tables[risk][index]+"x");
}
async function refresh(){
 try{
  const serverBalance=await loadServerBalance();
  if(serverBalance===null)throw new Error("Откройте игру через Telegram-бота.");
  balance=serverBalance;ready=true;render();setStatus("ГОТОВ К ЗАПУСКУ");
  if(!$("plinkoResult").textContent.includes("ВЫПЛАТА"))$("plinkoResult").textContent="БАЛАНС СИНХРОНИЗИРОВАН";
 }catch(error){
  $("plinkoResult").textContent=error.message;setStatus("ОЖИДАНИЕ СЕССИИ");
 }
}
async function animatePath(path,ball,launchDelay=0){
 const board=$("plinkoBoard"),pegs=$("plinkoPegs");
 const width=board.clientWidth,height=board.clientHeight,step=width/9,center=width/2;
 const boardRect=board.getBoundingClientRect();
 ball.getAnimations().forEach(animation=>animation.cancel());
 ball.style.opacity="1";
 let x=center,y=height*.035,rights=0,rotation=0;
 ball.style.left="0px";ball.style.top="0px";ball.style.transform=ballPose(x,y,rotation,1);
 for(let index=0;index<path.length;index++){
  const move=Number(path[index])===1?1:0;rights+=move;
  const row=pegs.children[index],pin=row?.children[rights];
  const rowRect=row?.getBoundingClientRect(),pinRect=pin?.getBoundingClientRect();
  const pinCenter=pinRect?pinRect.left-boardRect.left+pinRect.width/2:center+(rights-(index+1)/2)*step;
  const side=move?1:-1,neighbor=row?.children[rights+side],neighborRect=neighbor?.getBoundingClientRect();
  const neighborCenter=neighborRect?neighborRect.left-boardRect.left+neighborRect.width/2:null;
  const targetX=neighborCenter===null?pinCenter+side*step/2:(pinCenter+neighborCenter)/2;
  const targetY=rowRect?rowRect.top-boardRect.top+rowRect.height/2:height*.095+index*(height*.73/7);
  const middleX=(x+targetX)/2,middleY=(y+targetY)/2-Math.min(10,step*.16);
  const spin=rotation+(move?155:-155),duration=Math.max(270,520-index*29);
  const motion=ball.animate([
   {transform:ballPose(x,y,rotation,1)},
   {transform:ballPose(middleX,middleY,(rotation+spin)/2,1.08),offset:.72},
   {transform:ballPose(targetX,targetY,spin,.94)}
  ],{duration,delay:index===0?launchDelay:0,easing:"cubic-bezier(.38,.02,.75,.9)",fill:"forwards"});
  await motion.finished.catch(()=>{});
  x=targetX;y=targetY;rotation=spin;
  ball.style.transform=ballPose(x,y,rotation,.94);motion.cancel();
  [pin,neighbor].filter(Boolean).forEach(passedPin=>{
   passedPin.classList.remove("is-near");void passedPin.offsetWidth;passedPin.classList.add("is-near");
   passedPin.addEventListener("animationend",()=>passedPin.classList.remove("is-near"),{once:true});
  });
 }
 const landedSlot=$("plinkoSlots").children[rights],landedRect=landedSlot?.getBoundingClientRect();
 const slotX=landedRect?landedRect.left-boardRect.left+landedRect.width/2:center+(rights-4)*step;
 const finishY=landedRect?landedRect.top-boardRect.top+landedRect.height/2:height-34;
 const finish=ball.animate([
  {transform:ballPose(x,y,rotation,.94)},
  {transform:ballPose(slotX,y+(finishY-y)*.72,rotation+240,1.02),offset:.72},
  {transform:ballPose(slotX,finishY,rotation+320,.9)}
 ],{duration:380,easing:"cubic-bezier(.22,.7,.25,1)",fill:"forwards"});
 await finish.finished.catch(()=>{});
 ball.style.transform=ballPose(slotX,finishY,rotation+320,.9);finish.cancel();ball.style.opacity="0";
 return rights;
}
async function animateRound(balls){
 const board=$("plinkoBoard"),nodes=balls.map((item,index)=>{
  const ball=document.createElement("div");ball.className="plinko-ball plinko-round-ball";
  ball.style.zIndex=String(6+index);board.append(ball);return ball;
 });
 try{
  const results=await Promise.all(balls.map((item,index)=>animatePath(item.path,nodes[index],index*140)));
  const landedSlots=new Set(results);
  [...$("plinkoSlots").children].forEach((slot,index)=>slot.classList.toggle("hit",landedSlots.has(index)));
 }finally{nodes.forEach(node=>node.remove());}
}
async function loadHistory(){
 try{
  const data=await loadPlinkoHistory(30);
  const items=(data.items||[]).filter(item=>item.game==="plinko").slice(0,8);
  const list=$("plinkoHistory");list.replaceChildren();
  if(!items.length){list.innerHTML='<div class="history-empty">Пока нет завершённых раундов</div>';return;}
  items.forEach(item=>{
   const row=document.createElement("div");row.className="history-row "+(item.outcome==="win"?"is-win":"is-loss");
   const date=new Date(item.createdAt);
   const stamp=Number.isNaN(date.getTime())?"":date.toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"});
   const left=document.createElement("div");left.className="history-main";
   const title=document.createElement("strong");title.textContent="Plinko · "+stamp;
   const detail=document.createElement("span");detail.textContent="Ставка "+fmt(item.stakeCents)+" ₽";
   left.append(title,detail);
   const right=document.createElement("div");right.className="history-result";
   const payout=document.createElement("strong");payout.textContent=(item.outcome==="win"?"+":"")+fmt(item.payoutCents)+" ₽";
   const multiplier=document.createElement("span");multiplier.textContent=Number(item.multiplier||0).toFixed(2)+"x";
   right.append(payout,multiplier);row.append(left,right);list.append(row);
  });
 }catch(error){$("plinkoHistory").innerHTML='<div class="history-empty">Не удалось загрузить историю</div>';}
}
let winPopupResolver=null,winPopupTimer=null;
function closeWinPopup(){
 const overlay=$("plinkoWinOverlay");
 if(overlay.hidden)return;
 overlay.hidden=true;overlay.setAttribute("aria-hidden","true");
 document.body.style.overflow="";
 if(winPopupTimer)clearTimeout(winPopupTimer);
 winPopupTimer=null;
 const resolve=winPopupResolver;winPopupResolver=null;
 if(resolve)resolve();
}
function showWinPopup(result){
 if(Number(result.payoutCents)<=Number(result.stakeCents))return Promise.resolve();
 const overlay=$("plinkoWinOverlay"),card=$("plinkoWinCard");
 const multiplier=Number(result.multiplier)||0;
 const tier=multiplier>=10?"jackpot":multiplier>=5?"mega":multiplier>=2?"big":"win";
 const captions={
  jackpot:["ДЖЕКПОТ!","НЕВЕРОЯТНЫЙ ЗАНОС!","СОРВАЛ ДЖЕКПОТ!"],
  mega:["МЕГА ВЫИГРЫШ!","ВОТ ЭТО ЗАНОС!","МОЩНЫЙ ВЫИГРЫШ!"],
  big:["КРУПНЫЙ ВЫИГРЫШ!","ОТЛИЧНЫЙ ЗАХОД!","СИЛЬНО!"],
  win:["ЕСТЬ ВЫИГРЫШ!","ХОРОШИЙ ЗАХОД!","В ПЛЮСЕ!"]
 };
 const choices=captions[tier],caption=choices[Math.floor(Math.random()*choices.length)];
 overlay.className="plinko-win-overlay is-"+tier;
 $("plinkoWinEyebrow").textContent=tier==="jackpot"?"ГРАНДИОЗНЫЙ РЕЗУЛЬТАТ":"РАУНД ЗАВЕРШЁН";
 $("plinkoWinTitle").textContent=caption;
 $("plinkoWinAmount").textContent="+"+fmt(result.payoutCents)+" ₽";
 $("plinkoWinMultiplier").textContent="МНОЖИТЕЛЬ "+multiplier.toFixed(2)+"x";
 $("plinkoWinProfit").textContent="Чистый плюс +"+fmt(result.payoutCents-result.stakeCents)+" ₽";
 overlay.hidden=false;overlay.setAttribute("aria-hidden","false");
 document.body.style.overflow="hidden";
 $("plinkoWinContinue").focus({preventScroll:true});
 return new Promise(resolve=>{
  winPopupResolver=resolve;
  winPopupTimer=setTimeout(closeWinPopup,3200);
 });
}
$("plinkoWinContinue").addEventListener("click",closeWinPopup);
$("plinkoWinOverlay").addEventListener("click",event=>{
 if(event.target===$("plinkoWinOverlay"))closeWinPopup();
});
document.addEventListener("keydown",event=>{
 if(event.key==="Escape"&&!$("plinkoWinOverlay").hidden)closeWinPopup();
});

async function playRound(stakeRubles,count){
 const stakeCents=stakeRubles*100;
 if(!ready||busy||stakeCents>balance)throw new Error("Недостаточно средств для следующего раунда.");
 busy=true;render();setStatus("СЕРВЕР СТРОИТ МАРШРУТ");
 $("plinkoResult").textContent=count>1?"ЗАПУСК "+count+" ШАРИКОВ…":"ШАРИК ПАДАЕТ…";
 $("plinkoSlots").querySelectorAll("span").forEach(slot=>slot.classList.remove("hit"));
 try{
  const result=await playPlinkoOnServer(stakeCents,risk,count);
  balance=result.balanceCents;
  await animateRound(result.balls);
  $("plinkoResult").textContent=count+" ШАР. · "+Number(result.multiplier).toFixed(2)+"x · ВЫПЛАТА "+fmt(result.payoutCents)+" ₽";
  setStatus("РАУНД ЗАВЕРШЁН");
  await showWinPopup(result);
  await loadHistory();
  return result;
 }catch(error){
  await refresh();
  throw error;
 }finally{busy=false;render();}
}
async function drop(){
 if(!ready||busy||autoRunning)return;
 const stake=bet();
 try{await playRound(stake,ballCount);}
 catch(error){$("plinkoResult").textContent=error.message;setStatus("РАУНД ОСТАНОВЛЕН");}
}
async function startAuto(){
 if(!ready||busy||autoRunning)return;
 const rounds=Math.max(1,Math.min(500,Math.floor(Number($("autoRounds").value)||1)));
 const stake=bet(),count=ballCount;
 if(stake*100>balance){$("autoHint").textContent="Недостаточно средств для первого раунда";return;}
 autoRunning=true;autoStopRequested=false;autoRoundsLeft=rounds;render();
 for(let index=0;index<rounds;index++){
  if(autoStopRequested)break;
  if(stake*100>balance){$("autoHint").textContent="Автоставка остановлена: недостаточно средств";break;}
  autoRoundsLeft=rounds-index;render();
  try{await playRound(stake,count);}
  catch(error){
   autoStopRequested=true;$("autoHint").textContent="Автоставка остановлена: "+error.message;
   $("plinkoResult").textContent=error.message;break;
  }
  if(index<rounds-1&&!autoStopRequested)await new Promise(resolve=>setTimeout(resolve,350));
 }
 autoRunning=false;autoStopRequested=false;autoRoundsLeft=0;render();
 if(!$("autoHint").textContent.startsWith("Автоставка остановлена"))$("autoHint").textContent="Автоставка завершена";
}
function stopAuto(){
 if(!autoRunning)return;
 autoStopRequested=true;
 $("autoState").textContent="ОСТАНОВКА…";
 $("autoHint").textContent="Текущий раунд завершится, новые не запустятся";
 $("autoStop").disabled=true;
}

document.querySelectorAll("[data-risk]").forEach(button=>button.addEventListener("click",()=>{
 if(busy||autoRunning)return;risk=button.dataset.risk;updateRisk();
}));
document.querySelectorAll("[data-balls]").forEach(button=>button.addEventListener("click",()=>{
 if(busy||autoRunning)return;ballCount=Number(button.dataset.balls);
 $("betInput").value=String(Math.max(ballCount*10,Math.floor(rawBet()/ballCount)*ballCount));render();
}));
document.querySelectorAll("[data-bet]").forEach(button=>button.addEventListener("click",()=>{
 if(busy||autoRunning)return;
 const selected=Math.max(minTotal(),Math.floor(Number(button.dataset.bet)/ballCount)*ballCount);
 $("betInput").value=String(selected);render();
}));
$("dropButton").addEventListener("click",drop);
$("minusBet").addEventListener("click",()=>{
 if(busy||autoRunning)return;$("betInput").value=String(Math.max(minTotal(),bet()-ballCount));render();
});
$("plusBet").addEventListener("click",()=>{
 if(busy||autoRunning)return;
 const maximum=Math.min(1000000,Math.floor(balance/100));
 $("betInput").value=String(Math.min(Math.floor(maximum/ballCount)*ballCount,bet()+ballCount));render();
});
$("betInput").addEventListener("input",render);
$("betInput").addEventListener("change",()=>{$("betInput").value=String(bet());render();});
$("autoToggle").addEventListener("click",startAuto);
$("autoStop").addEventListener("click",stopAuto);
$("historyRefresh").addEventListener("click",loadHistory);
$("plinkoInfoToggle").addEventListener("click",()=>{
 const button=$("plinkoInfoToggle"),panel=$("plinkoInfoPanel"),expanded=button.getAttribute("aria-expanded")==="true";
 button.setAttribute("aria-expanded",String(!expanded));panel.hidden=expanded;
});
window.addEventListener("resize",()=>{
 if(busy)return;
 if(Math.abs($("plinkoBoard").clientWidth-lastBoardWidth)>1){buildBoard();updateRisk();}
});
buildBoard();updateRisk();render();refresh();loadHistory();
