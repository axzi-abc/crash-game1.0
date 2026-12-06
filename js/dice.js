import { loadServerBalance, playDiceOnServer } from "./game-account.js";
const $=id=>document.getElementById(id);
let balance=0,rolling=false,balanceReady=false;\nlet rotationX=0,rotationY=0,rotationZ=0;\nconst angleDelta=(target,current)=>((target-current+540)%360)-180;
const fmt=n=>(n/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
const bet=()=>Math.max(10,Math.min(Math.floor(Number($("betInput").value)||10),Math.floor(balance/100)));
function render(){
 $("balance").innerHTML=fmt(balance)+' <small>₵</small>';
 $("betInput").max=Math.floor(balance/100);
 $("betInput").value=Math.min(Math.max(10,Math.floor(Number($("betInput").value)||10)),Math.max(10,Math.floor(balance/100)));
 $("rollButton").disabled=!balanceReady||rolling||balance<1000||bet()*100>balance;
}

async function refresh(){
 try{
  const data=await loadServerBalance();
  if(data===null)throw new Error("Откройте игру через Telegram-бота.");
  balance=data;balanceReady=true;render();

  $("diceMessage").textContent="Баланс обновлён с сервера.";
 }catch(error){$("diceMessage").textContent=error.message;}

}
async function roll(){
 if(!balanceReady||rolling||bet()*100>balance||balance<1000)return;
 rolling=true;render();
 const resultEl=$("diceResult"),visual=$("diceVisual"),cube=$("diceCube");
 resultEl.className="dice-result";
 visual?.classList.remove("rolling");
 void cube.offsetWidth;
 resultEl.classList.add("rolling");
 visual?.classList.add("rolling");
 $("diceOutcome").textContent="…";
 $("diceMessage").textContent="Сервер рассчитывает результат…";
 const reduceMotion=window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
 try{
  const result=await playDiceOnServer(bet()*100);
  const face=result.roll;
  const orientations={1:[0,0],2:[-90,0],3:[0,-90],4:[0,90],5:[90,0],6:[0,180]};
  const [faceX,faceY]=orientations[face]||orientations[1];
  const endX=rotationX+angleDelta(faceX,rotationX)+720;
  const endY=rotationY+angleDelta(faceY,rotationY)+720;
  const endZ=rotationZ+720;
  cube.style.setProperty("--face-x",faceX+"deg");
  cube.style.setProperty("--face-y",faceY+"deg");
  if(!reduceMotion){
   const spin=cube.animate([
    {transform:`translate3d(-4px,-30px,0) rotateX(${rotationX}deg) rotateY(${rotationY}deg) rotateZ(${rotationZ}deg)`,offset:0},
    {transform:`translate3d(7px,-24px,0) rotateX(${rotationX+180}deg) rotateY(${rotationY+165}deg) rotateZ(${rotationZ+90}deg)`,offset:.24},
    {transform:`translate3d(13px,-5px,0) rotateX(${rotationX+390}deg) rotateY(${rotationY+360}deg) rotateZ(${rotationZ+250}deg)`,offset:.52},
    {transform:`translate3d(8px,-7px,0) rotateX(${rotationX+540}deg) rotateY(${rotationY+540}deg) rotateZ(${rotationZ+430}deg)`,offset:.76},
    {transform:`translate3d(3px,-2px,0) rotateX(${endX-90}deg) rotateY(${endY-90}deg) rotateZ(${endZ-90}deg)`,offset:.91},
    {transform:`translate3d(0,0,0) rotateX(${endX}deg) rotateY(${endY}deg) rotateZ(${endZ}deg)`,offset:1}
   ],{duration:4800,easing:"cubic-bezier(.12,.68,.16,1)",fill:"forwards"});
   const shadow=$("diceVisual")?.querySelector(".dice-shadow");
   const shadowSpin=shadow?.animate([
    {transform:"translateX(-50%) scale(1)",opacity:.68,offset:0},
    {transform:"translateX(-34%) scale(.76)",opacity:.43,offset:.25},
    {transform:"translateX(-24%) scale(.68)",opacity:.36,offset:.5},
    {transform:"translateX(-38%) scale(.84)",opacity:.52,offset:.76},
    {transform:"translateX(-50%) scale(1)",opacity:.68,offset:1}
   ],{duration:4800,easing:"cubic-bezier(.22,.72,.18,1)",fill:"forwards"});
   try{await spin.finished;}catch{}
   shadowSpin?.cancel();
   rotationX=endX;rotationY=endY;rotationZ=endZ;
   cube.style.transform=`rotateX(${rotationX}deg) rotateY(${rotationY}deg) rotateZ(${rotationZ}deg)`;
   spin.cancel();
  }else{
   rotationX=endX;rotationY=endY;rotationZ=endZ;
   cube.style.transform=`rotateX(${rotationX}deg) rotateY(${rotationY}deg) rotateZ(${rotationZ}deg)`;
  }
  balance=result.balanceCents;
  resultEl.className="dice-result "+(result.win?"win":"lose");
  $("diceOutcome").textContent=String(result.roll);
  $("diceMessage").textContent=result.win
   ?"ВЫПЛАТА "+result.multiplier.toFixed(2)+"× · ЧИСТАЯ ПРИБЫЛЬ +"+fmt(result.payoutCents-result.stakeCents)+" ₵"
   :"НЕ ПОВЕЗЛО · −"+fmt(result.stakeCents)+" ₵";
 }catch(error){
  cube.style.setProperty("--face-x","0deg");cube.style.setProperty("--face-y","0deg");
  resultEl.className="dice-result";$("diceOutcome").textContent="—";
  $("diceMessage").textContent=error.message;
  try{const fresh=await loadServerBalance();if(fresh!==null)balance=fresh;}catch{}
 }finally{
  visual?.classList.remove("rolling");
  rolling=false;render();
 }
}
$("rollButton").addEventListener("click",roll);
$("betInput").addEventListener("change",render);
$("minusBet").addEventListener("click",()=>{$("betInput").value=Math.max(10,bet()-10);render();});
$("plusBet").addEventListener("click",()=>{$("betInput").value=Math.min(Math.floor(balance/100),bet()+10);render();});
document.querySelectorAll("[data-add]").forEach(b=>b.addEventListener("click",()=>{$("betInput").value=Math.max(10,Math.min(Math.floor(balance/100),bet()+Number(b.dataset.add)));render();}));
$("maxBet").addEventListener("click",()=>{$("betInput").value=Math.floor(balance/100);render();});
render();
refresh();
