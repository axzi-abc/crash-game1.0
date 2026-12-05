import {accountApi} from "./game-account.js";
const $=id=>document.getElementById(id);
const symbols={corgi:"🐶",husky:"🐕",golden:"🦮",shiba:"🐕",bulldog:"🐩",wild:"👑",scatter:"🎁"};
let stake=1000,balance=0,freeSpins=0,busy=false,autoRunning=false,autoRemaining=0;
const fmt=c=>(Number(c||0)/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const money=c=>(Number(c||0)/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
const symbolIds=Object.keys(symbols);
function randomSymbol(){return symbolIds[Math.floor(Math.random()*symbolIds.length)];}
function renderColumn(col,grid,reel){
 col.replaceChildren();
 for(let row=0;row<3;row++){
  const id=grid[row][reel],cell=document.createElement("i");
  cell.textContent=symbols[id]||"🐾";
  if(id==="wild")cell.classList.add("wild");
  if(id==="scatter")cell.classList.add("scatter");
  col.append(cell);
 }
}
function showBonusWin(totalPayout,totalSpins){
 const box=$("winMessage");box.replaceChildren();box.classList.add("bonus-result");
 const label=document.createElement("span");label.className="bonus-result-label";label.textContent="БОНУСНАЯ СЕРИЯ ЗАВЕРШЕНА";
 const amount=document.createElement("strong");amount.className="bonus-result-amount";amount.textContent="0,00 ₵";
 const detail=document.createElement("small");detail.className="bonus-result-detail";detail.textContent=`ИТОГО ЗА ${totalSpins} ВРАЩЕНИЙ`;
 box.append(label,amount,detail);
 const target=Number(totalPayout||0),duration=1500,start=performance.now();
 const tick=now=>{const p=Math.min(1,(now-start)/duration),ease=1-Math.pow(1-p,4);amount.textContent=money(Math.round(target*ease))+" ₵";if(p<1)requestAnimationFrame(tick);else{amount.textContent=money(target)+" ₵";box.classList.add("bonus-result-complete");}};
 if(target>0)requestAnimationFrame(tick);else{amount.textContent="0,00 ₵";box.classList.add("bonus-result-complete");}
}
function draw(grid){
 const root=$("reels");root.replaceChildren();
 for(let reel=0;reel<5;reel++){
  const col=document.createElement("div");col.className="reel-col";
  for(let row=0;row<3;row++){
   const cell=document.createElement("i"),id=grid[row][reel];
   cell.textContent=symbols[id]||"🐾";
   if(id==="wild")cell.classList.add("wild");
   if(id==="scatter")cell.classList.add("scatter");
   col.append(cell);
  }
  root.append(col);
 }
}
function update(){
 $("slotsBalance").textContent=fmt(balance)+" ₵";$("stakeValue").textContent=fmt(stake)+" ₵";
 $("freeSpins").textContent=freeSpins;
 $("spin").textContent=busy?"АВТОМАТИЧЕСКОЕ ВРАЩЕНИЕ…":freeSpins>0?"БЕСПЛАТНЫЕ ВРАЩЕНИЯ: "+freeSpins:"КРУТИТЬ БАРАБАНЫ";
 $("spin").disabled=busy||autoRunning||(!freeSpins&&stake>balance);
 const ab=$("autoSpin");if(ab){ab.textContent=autoRunning?"ОСТАНОВИТЬ · "+autoRemaining:"АВТОСТАВКА";ab.classList.toggle("active",autoRunning);ab.disabled=!autoRunning&&!freeSpins&&stake>balance;}
 if($("autoCountValue"))$("autoCountValue").textContent=$("autoCount").value;
}
async function init(){
 try{const me=await accountApi("/api/me");balance=me.balanceCents;freeSpins=me.freeSpins||0;update();if(freeSpins>0)spin();}
 catch(e){$("winMessage").textContent=e.message;$("spin").disabled=true;}
}
async function spinOnce(){
 const root=$("reels");
 const initial=Array.from({length:3},()=>Array.from({length:5},()=>randomSymbol()));
 draw(initial);
 root.classList.add("spinning");
 const cols=[...root.children];
 const timers=cols.map((col,reel)=>setInterval(()=>{
  const randomCol=Array.from({length:3},()=>randomSymbol());
  renderColumn(col,randomCol.map((id)=>[id]),0);
 },65));
 let result;
 try{
  result=await accountApi("/api/games/slots/spin",{method:"POST",body:JSON.stringify({stakeCents:stake})});
  for(let reel=0;reel<cols.length;reel++){
   await wait(170);
   clearInterval(timers[reel]);
   const finalColumn=Array.from({length:3},(_,row)=>[result.grid[row][reel]]);
   renderColumn(cols[reel],finalColumn,0);
   cols[reel].classList.add("stopped");
  }
 }catch(error){
  timers.forEach(clearInterval);
  throw error;
 }
 // Keep the completed combination visible for the existing hold duration.
 await wait(2400);
 balance=result.balanceCents;freeSpins=result.freeSpins;update();
 return result;
}
async function spin(){
 if(busy)return;
 if(!freeSpins&&stake>balance){$("winMessage").textContent="Недостаточно виртуальных монет";return;}
 busy=true;update();$("reels").classList.add("spinning");
 let totalPayout=0,totalSpins=0,awarded=0;const startedAsBonus=freeSpins>0;
 try{
  $("winMessage").textContent=freeSpins>0?"БОНУСНАЯ СЕРИЯ · СМОТРИТЕ НА БАРАБАНЫ":"Барабаны вращаются…";
  let result=await spinOnce();
  totalPayout+=Number(result.payoutCents||0);totalSpins++;
  awarded+=Number(result.awardedFreeSpins||0);
  const bonusActive=startedAsBonus||freeSpins>0||Number(result.awardedFreeSpins||0)>0;
  if(bonusActive){$("lastWin").textContent=(totalPayout/Math.max(1,stake)).toFixed(2)+"x";$("winMessage").classList.remove("bonus-result","big-win");$("winMessage").classList.add("has-win");$("winMessage").textContent="ВЫИГРЫШ СЕРИИ: "+fmt(totalPayout)+" ₵";}
  else $("lastWin").textContent=(result.multiplier||0).toFixed(2)+"x";
  while(freeSpins>0){
   $("winMessage").textContent="БЕСПЛАТНОЕ ВРАЩЕНИЕ "+(totalSpins+1)+" · "+freeSpins+" ОСТАЛОСЬ";
   $("reels").classList.add("spinning");
   await wait(450);
   result=await spinOnce();
   totalPayout+=Number(result.payoutCents||0);totalSpins++;
   awarded+=Number(result.awardedFreeSpins||0);
   $("lastWin").textContent=(totalPayout/Math.max(1,stake)).toFixed(2)+"x";
   $("winMessage").classList.remove("bonus-result","big-win");
   $("winMessage").classList.add("has-win");
   $("winMessage").textContent="ВЫИГРЫШ СЕРИИ: "+fmt(totalPayout)+" ₵";
  }
  $("reels").classList.remove("spinning");
  if(totalSpins>1||startedAsBonus||awarded>0){
   if(totalPayout>0)showBonusWin(totalPayout,totalSpins);
   else{$("winMessage").textContent="Бонусная серия завершена без выигрыша";$ ("winMessage").classList.remove("bonus-result");}
  }else{
   $("winMessage").textContent=totalPayout>0?"ВЫИГРЫШ: "+fmt(totalPayout)+" ₵":"Попробуйте ещё раз";
   $("winMessage").classList.toggle("has-win",totalPayout>0);
   $("winMessage").classList.toggle("big-win",totalPayout>0);
  }
 }catch(e){$("winMessage").textContent=e.message;}
 finally{$("reels").classList.remove("spinning");busy=false;update();}
}
async function runAuto(){
 if(autoRunning){autoRunning=false;update();return;}
 if(busy||(!freeSpins&&stake>balance)){$("winMessage").textContent="Недостаточно виртуальных монет";return;}
 autoRunning=true;autoRemaining=Number($("autoCount").value)||10;update();
 while(autoRunning&&autoRemaining>0){
  if(!freeSpins&&stake>balance){$("winMessage").textContent="Автоставка остановлена: недостаточно монет";break;}
  autoRemaining--;update();
  await spin();
  if(autoRunning&&autoRemaining>0)await wait(1300);
 }
 autoRunning=false;autoRemaining=0;update();
}
$("spin").addEventListener("click",spin);
$("minus").addEventListener("click",()=>{stake=Math.max(1000,stake-1000);update();});
$("plus").addEventListener("click",()=>{stake=Math.min(100000000,stake+1000);update();});
document.querySelectorAll("[data-step]").forEach(b=>b.addEventListener("click",()=>{stake=Math.max(1000,Math.min(100000000,stake+Number(b.dataset.step)));update();}));
$("max").addEventListener("click",()=>{stake=Math.max(1000,Math.floor(balance/1000)*1000);update();});
$("autoSpin").addEventListener("click",runAuto);
$("autoCount").addEventListener("input",update);
init();
