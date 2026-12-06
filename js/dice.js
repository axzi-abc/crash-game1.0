import { loadServerBalance, playDiceOnServer } from "./game-account.js";
const $=id=>document.getElementById(id);
let balance=0,rolling=false,balanceReady=false;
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
 cube.style.transform="";
 cube.style.setProperty("--face-x","0deg");
 cube.style.setProperty("--face-y","0deg");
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
  cube.style.setProperty("--face-x",faceX+"deg");
  cube.style.setProperty("--face-y",faceY+"deg");
  if(!reduceMotion){
   const spin=cube.animate([
    {transform:"translate3d(-7px,-42px,0) rotateX(-18deg) rotateY(-22deg) rotateZ(-6deg)",offset:0},
    {transform:"translate3d(10px,-25px,0) rotateX(230deg) rotateY(250deg) rotateZ(78deg)",offset:.22},
    {transform:"translate3d(24px,1px,0) rotateX(520deg) rotateY(545deg) rotateZ(170deg)",offset:.48},
    {transform:"translate3d(15px,-9px,0) rotateX(790deg) rotateY(815deg) rotateZ(265deg)",offset:.72},
    {transform:"translate3d(5px,-2px,0) rotateX(1010deg) rotateY(1030deg) rotateZ(335deg)",offset:.88},
    {transform:`translate3d(0,0,0) rotateX(${1080+faceX}deg) rotateY(${1080+faceY}deg) rotateZ(360deg)`,offset:1}
   ],{duration:2850,easing:"cubic-bezier(.22,.72,.18,1)",fill:"forwards"});
   const shadow=$("diceVisual")?.querySelector(".dice-shadow");
   const shadowSpin=shadow?.animate([
    {transform:"translateX(-50%) scale(1)",opacity:.68,offset:0},
    {transform:"translateX(-34%) scale(.76)",opacity:.43,offset:.25},
    {transform:"translateX(-24%) scale(.68)",opacity:.36,offset:.5},
    {transform:"translateX(-38%) scale(.84)",opacity:.52,offset:.76},
    {transform:"translateX(-50%) scale(1)",opacity:.68,offset:1}
   ],{duration:2850,easing:"cubic-bezier(.22,.72,.18,1)",fill:"forwards"});
   try{await spin.finished;}catch{}
   shadowSpin?.cancel();
   cube.style.transform=`rotateX(${faceX}deg) rotateY(${faceY}deg)`;
   spin.cancel();
  }else{
   cube.style.transform=`rotateX(${faceX}deg) rotateY(${faceY}deg)`;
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
