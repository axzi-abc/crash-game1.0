import {accountApi} from "./game-account.js?v=287";
const $=id=>document.getElementById(id);
const symbols={
 corgi:"./assets/gems/amethyst.svg?v=1",husky:"./assets/gems/sapphire.svg?v=1",
 golden:"./assets/gems/citrine.svg?v=1",shiba:"./assets/gems/ruby.svg?v=1",
 bulldog:"./assets/gems/emerald.svg?v=1",wild:"./assets/gems/opal.svg?v=3",
 scatter:"./assets/gems/diamond.svg?v=3"
};
const symbolIds=Object.keys(symbols);
const MAX_STAKE=10000000*100;
let stake=1000,balance=0,freeSpins=0,busy=false,autoRunning=false,stopAutoRequested=false,buyingBonus=false;
const fmt=c=>(Number(c||0)/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function randomSymbol(){return symbolIds[Math.floor(Math.random()*symbolIds.length)];}
function renderCell(cell,id){
 let img=cell.querySelector("img");
 if(!img){img=document.createElement("img");img.alt="";img.setAttribute("aria-hidden","true");img.draggable=false;cell.replaceChildren(img);}
 const src=symbols[id]||symbols.corgi;
 if(img.getAttribute("src")!==src)img.setAttribute("src",src);
 cell.dataset.symbol=id;
 cell.classList.toggle("wild",id==="wild");
 cell.classList.toggle("scatter",id==="scatter");
}
function renderColumn(col,grid,reel){
 const cells=[...col.children];
 for(let row=0;row<3;row++)renderCell(cells[row],grid[row][reel]);
}
async function refreshBalance(){
 const me=await accountApi("/api/me");
 balance=Number(me.balanceCents||0);
 freeSpins=Number(me.freeSpins||0);
 update();
 return me;
}
function update(){
 $("slotsBalance").textContent=fmt(balance)+" ₵";
 $("stakeInput").value=(stake/100).toString();$("stakeInput").max=Math.min(MAX_STAKE/100,Math.floor(balance/100));
 $("freeSpins").textContent=String(freeSpins);
 $("spin").textContent=busy?(freeSpins>0?"БОНУСНЫЕ ВРАЩЕНИЯ…":"БАРАБАНЫ ВРАЩАЮТСЯ…"):freeSpins>0?"БЕСПЛАТНЫЕ ВРАЩЕНИЯ · "+freeSpins:"КРУТИТЬ БАРАБАНЫ";
 $("spin").disabled=busy||buyingBonus||autoRunning||(!freeSpins&&stake>balance);
 const auto=$("autoSpin");
 auto.textContent=autoRunning?"ОСТАНОВИТЬ ПОСЛЕ БОНУСА":"ЗАПУСТИТЬ АВТОСТАВКУ";
 auto.disabled=buyingBonus||(busy&&!autoRunning)||(!autoRunning&&!freeSpins&&stake>balance);
 auto.classList.toggle("active",autoRunning);
 $("autoCount").disabled=busy||buyingBonus;
 $("autoCountValue").textContent=$("autoCount").value;
 $("minus").disabled=busy||stake<=1000;
 $("plus").disabled=busy||stake>=MAX_STAKE;
 $("max").disabled=busy||buyingBonus||balance<1000;
 document.querySelectorAll("[data-step]").forEach(b=>b.disabled=busy);
 document.querySelectorAll("[data-bonus-price]").forEach(b=>b.disabled=busy||buyingBonus||freeSpins>0||balance<Number(b.dataset.bonusPrice));
}
function addGemBurst(field,count,originX=50,originY=50,delayOffset=0){
 const assets=[symbols.scatter,symbols.wild,symbols.corgi,symbols.husky,symbols.golden,symbols.shiba,symbols.bulldog];
 for(let i=0;i<count;i++){
  const img=document.createElement("img");
  img.src=assets[Math.floor(Math.random()*assets.length)];
  img.alt="";img.className="dog-bonus-fly";
  img.style.left=originX+"%";img.style.top=originY+"%";
  img.style.setProperty("--gem-dx",(Math.random()*58-29)+"vw");
  img.style.setProperty("--gem-dy",(Math.random()*58-29)+"vh");
  img.style.setProperty("--gem-rot",(Math.random()*900-450)+"deg");
  img.style.setProperty("--gem-delay",(delayOffset+Math.random()*180)+"ms");
  field.append(img);
 }
}
async function showBonusSplash(spins=10){
 const overlay=$("dogBonusOverlay"),field=$("dogBonusParticles"),title=$("dogBonusTitle");
 title.innerHTML='БОНУС АКТИВИРОВАН<small>'+spins+' БЕСПЛАТНЫХ ВРАЩЕНИЙ</small>';
 overlay.classList.remove("is-result");
 field.replaceChildren();
 addGemBurst(field,34,50,48,0);
 addGemBurst(field,14,18,70,180);
 addGemBurst(field,14,82,70,320);
 overlay.classList.add("is-visible");
 await wait(2600);
 overlay.classList.remove("is-visible");
 await wait(300);
 field.replaceChildren();
}
function showBonusSpinResult(payout,number,total){
 const panel=$("bonusSpinResult");
 panel.querySelector("span").textContent="БОНУСНОЕ ВРАЩЕНИЕ "+number+" / "+total;
 panel.querySelector("strong").textContent=payout>0?"+"+fmt(payout)+" ₵":"ВЫИГРЫША НЕТ";
 panel.classList.toggle("is-empty",payout<=0);
 panel.hidden=false;
}
async function showBonusResult(totalPayout,totalSpins){
 const overlay=$("dogBonusOverlay"),field=$("dogBonusParticles"),title=$("dogBonusTitle");
 field.replaceChildren();
 title.innerHTML='<small>ИТОГ БОНУСНОЙ СЕРИИ · '+totalSpins+' ВРАЩЕНИЙ</small><span class="dog-bonus-total">+0,00 ₵</span>';
 overlay.classList.add("is-result","is-visible");
 addGemBurst(field,26,18,28,0);
 addGemBurst(field,26,82,32,260);
 addGemBurst(field,32,50,78,520);
 const amount=title.querySelector(".dog-bonus-total");
 const start=performance.now(),duration=1750,target=Number(totalPayout||0);
 await new Promise(resolve=>{
  const tick=now=>{
   const p=Math.min(1,(now-start)/duration),ease=1-Math.pow(1-p,4);
   amount.textContent="+"+fmt(Math.round(target*ease))+" ₵";
   if(p<1)requestAnimationFrame(tick);else{amount.textContent="+"+fmt(target)+" ₵";resolve();}
  };
  requestAnimationFrame(tick);
 });
 await wait(2600);
 overlay.classList.remove("is-visible","is-result");
 await wait(300);
 field.replaceChildren();
 title.innerHTML="БОНУС!<small>БЕСПЛАТНЫЕ ВРАЩЕНИЯ</small>";
}
async function spinOnce(isBonus=false){
 const root=$("reels"),cols=[...root.children];
 const timers=cols.map(col=>{
  col.classList.remove("stopped","braking");
  col.classList.add("rolling");
  return setInterval(()=>{
   for(const cell of [...col.children])renderCell(cell,randomSymbol());
  },55);
 });
 try{
  const result=await accountApi("/api/games/slots/spin",{method:"POST",body:JSON.stringify({stakeCents:stake,expectedFree:freeSpins})});
  for(let reel=0;reel<cols.length;reel++){
   await wait(430);
   const col=cols[reel];
   clearInterval(timers[reel]);
   renderColumn(col,result.grid,reel);
   col.classList.remove("braking");
   col.classList.add("stopped");
   if(reel===cols.length-1){
    balance=Number(result.balanceCents||0);
    freeSpins=Number(result.freeSpins||0);
    $("lastWin").textContent=(Number(result.multiplier||0)).toFixed(2)+"x";
    const win=Number(result.payoutCents||0);
    const box=$("winMessage");
    box.classList.remove("bonus-result","big-win","has-win");
    box.classList.toggle("has-win",win>0);
    box.textContent=win>0?(isBonus?"БОНУСНЫЙ ВЫИГРЫШ: +":"ВЫИГРЫШ: +")+fmt(win)+" ₵":(isBonus?"БОНУСНОЕ ВРАЩЕНИЕ · ВЫИГРЫША НЕТ":"ПОПРОБУЙТЕ ЕЩЁ РАЗ");
    update();
   }
  }
  return result;
 }catch(error){
  timers.forEach(clearInterval);
  cols.forEach(col=>col.classList.remove("rolling","braking"));
  throw error;
 }
}
async function playBonusSeries(){
 const totalSpinsAtStart=freeSpins;
 let totalPayout=0,spinNumber=0;
 $("bonusSpinResult").hidden=false;
 while(freeSpins>0){
  $("winMessage").textContent="БОНУС · ОСТАЛОСЬ "+freeSpins+" ВРАЩЕНИЙ";
  await wait(950);
  const result=await spinOnce(true);
  spinNumber++;
  const payout=Number(result.payoutCents||0);
  totalPayout+=payout;
  showBonusSpinResult(payout,spinNumber,totalSpinsAtStart);
 }
 await showBonusResult(totalPayout,totalSpinsAtStart);
 $("bonusSpinResult").hidden=true;
 $("winMessage").classList.remove("has-win");
 $("winMessage").classList.add("big-win");
 $("winMessage").textContent="ИТОГ БОНУСА: +"+fmt(totalPayout)+" ₵";
}
async function runSpins(autoCount=null){
  const resuming=freeSpins>0;

 if(busy||buyingBonus)return;
 busy=true;autoRunning=autoCount!==null;stopAutoRequested=false;update();
 try{
  await refreshBalance();
  let paidDone=0;
  const targetPaid=autoCount===null?(resuming || freeSpins>0?0:1):autoCount;
  if(freeSpins>0)await playBonusSeries();
  while(paidDone<targetPaid){
   if(autoRunning&&stopAutoRequested)break;
   if(stake>balance){$("winMessage").textContent="АВТОСТАВКА ОСТАНОВЛЕНА · НЕДОСТАТОЧНО МОНЕТ";break;}
   if(paidDone>0)await wait(850);
    if(stopAutoRequested || document.hidden)break;
   if(autoRunning)$("winMessage").textContent="АВТОСТАВКА · "+paidDone+" / "+targetPaid;
   const result=await spinOnce(false);
   paidDone++;
   if(Number(result.awardedFreeSpins||0)>0){
    $("winMessage").textContent="КИРКИ СОБРАНЫ · БОНУС АКТИВИРОВАН";
    await showBonusSplash(Number(result.awardedFreeSpins));
    await playBonusSeries();
   }
  }
  if(autoRunning&&stopAutoRequested)$("winMessage").textContent="АВТОСТАВКА ОСТАНОВЛЕНА · "+paidDone+" / "+targetPaid;
  else if(autoRunning&&paidDone>=targetPaid)$("winMessage").textContent="АВТОСТАВКА ЗАВЕРШЕНА · "+paidDone+" ВРАЩЕНИЙ";
 }catch(error){
  $("winMessage").textContent=error.message||"Не удалось выполнить вращение";
 }finally{
  $("reels").classList.remove("spinning");
  busy=false;autoRunning=false;stopAutoRequested=false;update();
 }
}
async function buyBonus(priceCents){
 if(busy||buyingBonus||freeSpins>0)return;
 buyingBonus=true;update();
 try{
  const result=await accountApi("/api/games/slots/buy-bonus",{method:"POST",body:JSON.stringify({priceCents})});
  balance=Number(result.balanceCents||0);
  freeSpins=Number(result.freeSpins||0);
  buyingBonus=false;update();
  $("winMessage").textContent="БОНУС КУПЛЕН · 5 ВРАЩЕНИЙ · "+fmt(priceCents)+" ₵";
  await showBonusSplash(5);
  await runSpins(null);
 }catch(error){
  $("winMessage").textContent=error.message||"Не удалось купить бонус";
  try{await refreshBalance();}catch{}
  buyingBonus=false;update();
 }
}
$("spin").addEventListener("click",()=>runSpins(null));
$("stakeInput").addEventListener("change",()=>{stake=Math.max(1000,Math.min(MAX_STAKE,Math.floor(Number($("stakeInput").value||10)*100)));update();});
$("minus").addEventListener("click",()=>{stake=Math.max(1000,stake-1000);update();});
$("plus").addEventListener("click",()=>{stake=Math.min(MAX_STAKE,stake+1000);update();});
document.querySelectorAll("[data-step]").forEach(b=>b.addEventListener("click",()=>{stake=Math.max(1000,Math.min(MAX_STAKE,stake+Number(b.dataset.step)));update();}));
$("max").addEventListener("click",()=>{stake=Math.max(1000,Math.min(MAX_STAKE,Math.floor(balance/100)*100));update();});
$("autoSpin").addEventListener("click",()=>{
 if(autoRunning){stopAutoRequested=true;$("winMessage").textContent="ОСТАНОВКА ПОСЛЕ ТЕКУЩЕГО БОНУСА…";return;}
 runSpins(Number($("autoCount").value)||10);
});
$("autoCount").addEventListener("input",update);
document.querySelectorAll("[data-bonus-price]").forEach(b=>b.addEventListener("click",()=>buyBonus(Number(b.dataset.bonusPrice))));
async function init(){
 try{await refreshBalance();if(freeSpins>0)runSpins(null);}
 catch(error){$("winMessage").textContent=error.message||"Не удалось загрузить аккаунт";$("spin").disabled=true;}
}
window.addEventListener("focus",()=>{if(!busy)refreshBalance().catch(()=>{});});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!busy)refreshBalance().catch(()=>{});});
init();

function pausePaidSeries(){ stopAutoRequested=true; }
window.addEventListener("pagehide",pausePaidSeries);
document.addEventListener("visibilitychange",()=>{if(document.hidden)pausePaidSeries()});
