import {loadServerBalance,playPlinkoOnServer,loadPlinkoHistory} from "./game-account.js?v=287";

const $=id=>document.getElementById(id);
let balance=0,risk="medium",busy=false,ready=false,lastBoardWidth=0;
let ballCount=1,autoRunning=false,autoStopRequested=false,autoRoundsLeft=0;
const tables={
 low:[3.28,1.35,1,.81,.72,.81,1,1.35,3.28],
 medium:[9.32,2.52,1.26,.63,.36,.63,1.26,2.52,9.32],
 high:[17.79,3.92,1.38,.35,.15,.35,1.38,3.92,17.79]
};
const riskNames={low:"НИЗКИЙ",medium:"СРЕДНИЙ",high:"ВЫСОКИЙ"};
const fmt=n=>(n/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
let soundEnabled=false,audioContext=null,lastImpactAt=0,lastHapticAt=0;
function playTone(freq=520,duration=.055,type="sine",volume=.035){
 if(!soundEnabled)return;
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;
  audioContext ||= new Audio();
  if(audioContext.state==="suspended")audioContext.resume();
  const osc=audioContext.createOscillator(),gain=audioContext.createGain(),now=audioContext.currentTime;
  osc.type=type;osc.frequency.setValueAtTime(freq,now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(80,freq*.72),now+duration);
  gain.gain.setValueAtTime(volume,now);gain.gain.exponentialRampToValueAtTime(.001,now+duration);
  osc.connect(gain);gain.connect(audioContext.destination);osc.start(now);osc.stop(now+duration);
 }catch{}
}
function impactFeedback(kind="light"){
 const now=performance.now();
 if(now-lastHapticAt>220){
  lastHapticAt=now;
  try{window.Telegram?.WebApp?.HapticFeedback?.impactOccurred(kind);}catch{}
 }
 if(soundEnabled&&now-lastImpactAt>120){
  lastImpactAt=now;
  playTone(kind==="heavy"?210:kind==="medium"?330:510,kind==="heavy"?.11:.045,kind==="heavy"?"triangle":"sine",kind==="heavy"?.055:.025);
 }
}
function updateSoundButton(){
 const button=$("soundToggle");if(!button)return;
 button.classList.toggle("is-on",soundEnabled);
 button.setAttribute("aria-pressed",String(soundEnabled));
 button.setAttribute("aria-label",soundEnabled?"Выключить звук":"Включить звук");
 button.innerHTML=soundEnabled
  ?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6l-5 4H4Z"/><path d="M16 9a5 5 0 0 1 0 6M18.5 6.5a9 9 0 0 1 0 11"/></svg><span>ЗВУК ВКЛ</span>'
  :'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6l-5 4H4Z"/><path d="m17 9 5 6m0-6-5 6"/></svg><span>ЗВУК ВЫКЛ</span>';
}
const MAX_STAKE=10000000;
const rawBet=()=>Math.max(1,Math.floor(Number($("betInput").value)||1));
const minTotal=()=>ballCount*10;
const bet=()=>Math.max(minTotal(),Math.floor(Math.min(MAX_STAKE,rawBet())/ballCount)*ballCount);
const ballPose=(x,y,angle,scale=1)=>"translate3d("+x+"px,"+y+"px,0) translate(-50%,-50%) rotate("+angle+"deg) scale("+scale+")";

function setStatus(message){
 const node=$("plinkoStatusText");
 if(node)node.textContent=message;
}
function render(){
 $("balance").innerHTML=fmt(balance)+' <small>₵</small>';
 $("betInput").min=String(minTotal());
 $("betInput").max=String(Math.min(MAX_STAKE,Math.floor(balance/100)));
 $("dropButton").disabled=!ready||busy||autoRunning||balance<bet()*100||bet()*100>balance;
 document.querySelectorAll("[data-bet]").forEach(button=>button.classList.toggle("active",Number(button.dataset.bet)===bet()));
 $("perBallNote").textContent=ballCount+" "+(ballCount===1?"шарик":ballCount<5?"шарика":"шариков")+" · "+fmt((bet()*100)/ballCount)+" ₵ на каждый";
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
async function animateRound(balls){
 if(!balls.length)return [];
 const board=$("plinkoBoard"),pegs=$("plinkoPegs"),slots=$("plinkoSlots");
 const boardRect=board.getBoundingClientRect(),width=board.clientWidth,height=board.clientHeight;
 const fragment=document.createDocumentFragment();
 const nodes=balls.map((item,index)=>{
  const node=document.createElement("div");node.className="plinko-ball plinko-round-ball";
  node.style.zIndex=String(7+index);node.style.opacity="0";fragment.append(node);
  return node;
 });
 board.append(fragment);
 const radius=nodes[0].getBoundingClientRect().width/2||Math.max(10,Math.min(14,width*.027));
 const pegRows=[...pegs.children].map(row=>[...row.children].map(pin=>{
  const r=pin.getBoundingClientRect();return{x:r.left-boardRect.left+r.width/2,y:r.top-boardRect.top+r.height/2,r:r.width/2,node:pin};
 }));
 const slotRects=[...slots.children].map(slot=>{const r=slot.getBoundingClientRect();return{x:r.left-boardRect.left+r.width/2,y:r.top-boardRect.top+r.height/2};});
 const states=balls.map((item,index)=>{
  const path=item.path.map(v=>Number(v)===1?1:0),prefix=[];
  let total=0;for(let i=0;i<path.length;i++){prefix.push(total);total+=path[i];}
  return{node:nodes[index],path,prefix,row:0,rights:0,
   x:width/2,y:height*.035,px:width/2,py:height*.035,rotation:0,previousRotation:0,vx:0,vy:0,age:0,launched:false,
   done:false,launchDelay:index*.11,contacts:0,target:null,slotIndex:total};
 });
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 const maxSpeed=240,gravity=440,subDt=1/120;
 const draw=(s,alpha)=>{const x=s.px+(s.x-s.px)*alpha,y=s.py+(s.y-s.py)*alpha,a=s.previousRotation+(s.rotation-s.previousRotation)*alpha;s.node.style.transform=ballPose(x,y,a,1);};
 const pulse=pin=>{
  if(balls.length>3||!pin||pin.classList.contains("is-near"))return;
  pin.classList.add("is-near");
  window.setTimeout(()=>pin.classList.remove("is-near"),220);
 };
 const targetFor=s=>{
  if(s.row<s.path.length){
   s.rights=s.prefix[s.row]||0;
   const pin=pegRows[s.row]?.[s.rights];
   if(pin){
    const side=s.path[s.row]?1:-1,contactR=radius+pin.r-1;
    const dx=side*contactR*.34;
    return{x:pin.x-dx,y:pin.y-Math.sqrt(Math.max(0,contactR*contactR-dx*dx)),pin,side};
   }
  }
  const slot=slotRects[clamp(s.slotIndex,0,slotRects.length-1)]||{x:width/2,y:height-28};
  return{x:slot.x,y:Math.min(height-radius-2,slot.y+radius*.15),pin:null,side:0};
 };
 let raf=0,last=0,acc=0,elapsed=0,watchdog;
 const promise=new Promise(resolve=>{
  // Settlement already exists on the server. A background tab or stalled animation must not hide it.
  watchdog=setTimeout(resolve,12000);
  const frame=now=>{
   if(!last)last=now;
   const frameDt=clamp((now-last)/1000,0,.033);last=now;elapsed+=frameDt;
   acc=Math.min(acc+frameDt,subDt*4);
   while(acc>=subDt){
    for(const s of states){
     if(s.done)continue;
     s.px=s.x;s.py=s.y;s.previousRotation=s.rotation;
     s.age+=subDt;
     if(s.age<s.launchDelay)continue;
     if(!s.launched){s.launched=true;s.node.style.opacity="1";}
     const target=s.target||(s.target=targetFor(s));
     // A gentle guide follows the server's chosen path; contact response uses the peg normal.
     const aimX=target.pin?target.pin.x-target.side*(radius+target.pin.r)*.38:target.x;
     const ax=clamp((aimX-s.x)*12-s.vx*5,-520,520);
     s.vx=clamp(s.vx+ax*subDt,-100,100);
     s.vy=clamp(s.vy+gravity*subDt,-90,maxSpeed);
     if(!target.pin){
      // Give the ball time to reach the selected slot without snapping sideways.
      const distance=Math.abs(target.x-s.x);
      const remaining=Math.max(0,target.y-s.y);
      if(distance>radius*.45){
       s.vy=Math.min(s.vy,Math.max(20,remaining*1.6));
       s.vx=clamp(s.vx+(target.x-s.x)*8*subDt,-135,135);
      }
     }
     s.x+=s.vx*subDt;s.y+=s.vy*subDt;
     s.rotation+=s.vx*subDt*1.6;
     if(s.x<radius+3){s.x=radius+3;s.vx=Math.abs(s.vx)*.35;}
     if(s.x>width-radius-3){s.x=width-radius-3;s.vx=-Math.abs(s.vx)*.35;}
     if(target.pin){
      const pin=target.pin, contact=radius+pin.r;
      const dx=s.x-pin.x,dy=s.y-pin.y,dist=Math.hypot(dx,dy);
      if(dist<contact && s.y<=pin.y+contact*.5){
       const nx=dist>0?dx/dist:-target.side*.35;
       const ny=dist>0?dy/dist:-.94;
       s.x=pin.x+nx*contact;s.y=pin.y+ny*contact;
       const normalSpeed=s.vx*nx+s.vy*ny;
       if(normalSpeed<0){s.vx-=1.24*normalSpeed*nx;s.vy-=1.24*normalSpeed*ny;}
       s.vx+=target.side*25;
       s.vy=Math.max(-65,s.vy);
       pulse(pin.node);if(s.contacts===0)impactFeedback("light");
       s.row++;s.target=null;s.contacts++;
      }else if(s.y>pin.y+contact){
       // A late frame or neighbouring collision can bypass a peg.
       s.row++;s.target=null;
      }
     }else if(s.y>=target.y-radius*.2&&Math.abs(s.x-target.x)<=radius*.6){
      s.done=true;s.node.style.opacity="0";impactFeedback("medium");
     }else if(!target.pin&&s.y>target.y-radius*.15){
      s.y=target.y-radius*.15;s.vy=0;
     }
    }
    acc-=subDt;
   }
   const interpolation=Math.min(1,acc/subDt);for(const s of states){if(s.launched&&!s.done)draw(s,interpolation);}
   if(states.every(s=>s.done)){resolve();return;}
   // A conservative recovery path for extreme slow frames; it still lands in the server-selected slot.
   if(elapsed>18){
    states.forEach(s=>{if(!s.done){const slot=slotRects[clamp(s.slotIndex,0,slotRects.length-1)]||{x:width/2,y:height-25};s.x=slot.x;s.y=Math.min(height-radius-2,slot.y+radius*.15);s.done=true;s.node.style.opacity="0";}});
    resolve();return;
   }
   raf=requestAnimationFrame(frame);
  };
  raf=requestAnimationFrame(frame);
 });
 try{
  await promise;
  const landed=states.map(s=>s.slotIndex);
  const hits=new Set(landed);
  [...slots.children].forEach((slot,index)=>{slot.classList.toggle("hit",hits.has(index));slot.classList.toggle("landed",hits.has(index));});
  return landed;
 }finally{
  clearTimeout(watchdog);
  if(raf)cancelAnimationFrame(raf);
  nodes.forEach(node=>node.remove());
  if(Math.abs(board.clientWidth-lastBoardWidth)>1){buildBoard();updateRisk();}
 }
}

async function loadHistory(){
 try{
  const data=await loadPlinkoHistory(8);
  const items=(data.items||[]).filter(item=>item.game==="plinko").slice(0,8);
  const list=$("plinkoHistory");list.replaceChildren();
  if(!items.length){list.innerHTML='<div class="history-empty">Пока нет завершённых раундов</div>';return;}
  items.forEach(item=>{
   const row=document.createElement("div");row.className="history-row "+(item.outcome==="win"?"is-win":"is-loss");
   const date=new Date(item.createdAt);
   const stamp=Number.isNaN(date.getTime())?"":date.toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"});
   const left=document.createElement("div");left.className="history-main";
   const title=document.createElement("strong");title.textContent="Plinko · "+stamp;
   const detail=document.createElement("span");detail.textContent="Ставка "+fmt(item.stakeCents)+" ₵";
   left.append(title,detail);
   const right=document.createElement("div");right.className="history-result";
   const payout=document.createElement("strong");payout.textContent=(item.outcome==="win"?"+":"")+fmt(item.payoutCents)+" ₵";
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
 if(winPopupTimer)clearTimeout(winPopupTimer);
 winPopupTimer=null;
 const resolve=winPopupResolver;winPopupResolver=null;
 if(resolve)resolve();
}
function animateWinValue(element,target,formatter,duration=1150){
 const start=performance.now();
 const tick=now=>{
  const progress=Math.min(1,(now-start)/duration);
  const eased=1-Math.pow(1-progress,3);
  element.textContent=formatter(target*eased);
  if(progress<1)requestAnimationFrame(tick);
  else element.textContent=formatter(target);
 };
 element.textContent=formatter(0);
 requestAnimationFrame(tick);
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
 impactFeedback(tier==="jackpot"||tier==="mega"?"heavy":"medium");
 if(soundEnabled){playTone(tier==="jackpot"?880:tier==="mega"?740:620,.16,"triangle",.06);setTimeout(()=>playTone(tier==="jackpot"?1175:940,.2,"sine",.045),95);}
 overlay.className="plinko-win-overlay is-"+tier;
 $("plinkoWinEyebrow").textContent=tier==="jackpot"?"ГРАНДИОЗНЫЙ РЕЗУЛЬТАТ":"РАУНД ЗАВЕРШЁН";
 $("plinkoWinTitle").textContent=caption;
 animateWinValue($("plinkoWinAmount"),Number(result.payoutCents),value=>"+"+fmt(Math.round(value))+" ₵",1350);
 animateWinValue($("plinkoWinMultiplier"),multiplier,value=>"МНОЖИТЕЛЬ "+value.toFixed(2)+"x",1050);
 animateWinValue($("plinkoWinProfit"),Number(result.payoutCents-result.stakeCents),value=>"Чистый плюс +"+fmt(Math.round(value))+" ₵",1250);
 overlay.hidden=false;overlay.setAttribute("aria-hidden","false");
 $("plinkoWinContinue").focus({preventScroll:true});
 return new Promise(resolve=>{
  winPopupResolver=resolve;
  winPopupTimer=setTimeout(closeWinPopup,3200);
 });
}
$("plinkoWinContinue").addEventListener("click",closeWinPopup);
$("soundToggle").addEventListener("click",()=>{soundEnabled=!soundEnabled;updateSoundButton();if(soundEnabled){playTone(620,.07,"sine",.035);}});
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
  try { await animateRound(result.balls); } catch (error) { console.warn("Plinko animation failed", error); }
  render();
  $("plinkoResult").textContent=count+" ШАР. · "+Number(result.multiplier).toFixed(2)+"x · ВЫПЛАТА "+fmt(result.payoutCents)+" ₵";
  setStatus(result.payoutCents>result.stakeCents?"ВЫИГРЫШ":result.payoutCents<result.stakeCents?"ПРОИГРЫШ":"ВОЗВРАТ СТАВКИ");
  await showWinPopup(result);
  void loadHistory();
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
 const stopped=autoStopRequested,reason=$("autoHint").textContent;autoRunning=false;autoStopRequested=false;autoRoundsLeft=0;render();
 $("autoHint").textContent=reason.startsWith("Автоставка остановлена")?reason:stopped?"Автоставка остановлена":"Автоставка завершена";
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
 const maximum=Math.min(MAX_STAKE,Math.floor(balance/100));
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
buildBoard();updateRisk();render();updateSoundButton();refresh();loadHistory();

function pausePaidSeries(){ autoStopRequested=true; }
window.addEventListener("pagehide",pausePaidSeries);
document.addEventListener("visibilitychange",()=>{if(document.hidden)pausePaidSeries()});
