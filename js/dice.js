import { accountApi, loadServerBalance, playDiceOnServer } from "./game-account.js";
const $=id=>document.getElementById(id);
let balance=0,history=[],rolling=false,balanceReady=false;
const fmt=n=>(n/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
const bet=()=>Math.max(10,Math.min(Math.floor(Number($("betInput").value)||10),Math.floor(balance/100)));
function render(){
 $("balance").innerHTML=fmt(balance)+' <small>₵</small>';
 $("betInput").max=Math.floor(balance/100);
 $("betInput").value=Math.min(Math.max(10,Math.floor(Number($("betInput").value)||10)),Math.max(10,Math.floor(balance/100)));
 $("rollButton").disabled=!balanceReady||rolling||balance<1000||bet()*100>balance;
}
function showHistory(){
 const host=$("diceHistory");host.replaceChildren();
 history.forEach(x=>{
  const s=document.createElement("span");s.className=x.outcome==="win"?"":"lose";
  s.textContent=(x.roll??"—")+(x.outcome==="win"?" ✓":" ×");host.append(s);
 });
}
async function refresh(){
 try{
  const data=await loadServerBalance();
  if(data===null)throw new Error("Откройте игру через Telegram-бота.");
  balance=data;balanceReady=true;render();
  try{
   const h=await accountApi("/api/history?limit=10");
   history=h.items.filter(x=>x.game==="dice").slice(0,10).map(x=>({roll:null,outcome:x.outcome}));
   showHistory();
  }catch{}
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
 let tumbleFinished=!!reduceMotion,finishTumble;
 const tumblePromise=new Promise(resolve=>{
  finishTumble=()=>{if(!tumbleFinished){tumbleFinished=true;resolve();}};
  if(reduceMotion){resolve();return;}
  cube.addEventListener("animationend",finishTumble,{once:true});
  setTimeout(finishTumble,2250);
 });
 try{
  const result=await playDiceOnServer(bet()*100);
  const face=result.roll;
  const orientations={1:["0deg","0deg"],2:["90deg","0deg"],3:["0deg","-90deg"],4:["0deg","90deg"],5:["-90deg","0deg"],6:["0deg","180deg"]};
  const [faceX,faceY]=orientations[face]||orientations[1];
  cube.style.setProperty("--face-x",faceX);
  cube.style.setProperty("--face-y",faceY);
  if(!reduceMotion){
   const spin=cube.animate([
    {transform:"translate3d(-5px,-38px,0) rotateX(-24deg) rotateY(-30deg) rotateZ(-8deg)"},
    {transform:"translate3d(13px,-18px,0) rotateX(150deg) rotateY(170deg) rotateZ(52deg)",offset:.24,easing:"ease-in"},
    {transform:"translate3d(23px,2px,0) rotateX(390deg) rotateY(410deg) rotateZ(130deg)",offset:.52,easing:"ease-in-out"},
    {transform:"translate3d(9px,-4px,0) rotateX(620deg) rotateY(650deg) rotateZ(210deg)",offset:.78,easing:"ease-out"},
    {transform:`translate3d(0,0,0) rotateX(${720+faceX}) rotateY(${720+faceY}) rotateZ(360deg)`}
   ],{duration:2400,easing:"linear",fill:"forwards"});
   const shadow=$("diceVisual")?.querySelector(".dice-shadow");
   const shadowSpin=shadow?.animate([
    {transform:"translateX(-50%) scale(1)",opacity:.68},
    {transform:"translateX(-35%) scale(.78)",opacity:.45,offset:.35},
    {transform:"translateX(-24%) scale(.7)",opacity:.38,offset:.55},
    {transform:"translateX(-50%) scale(1)",opacity:.68}
   ],{duration:2400,easing:"ease-in-out",fill:"forwards"});
   try{await spin.finished;}catch{}
   shadowSpin?.cancel();
   cube.style.transform=`rotateX(${faceX}) rotateY(${faceY})`;
   spin.cancel();
  }else{
   cube.style.transform=`rotateX(${faceX}) rotateY(${faceY})`;
  }
  balance=result.balanceCents;
  resultEl.className="dice-result "+(result.win?"win":"lose");
  $("diceOutcome").textContent=String(result.roll);
  $("diceMessage").textContent=result.win
   ?"ВЫПЛАТА "+result.multiplier.toFixed(2)+"× · ЧИСТАЯ ПРИБЫЛЬ +"+fmt(result.payoutCents-result.stakeCents)+" ₵"
   :"НЕ ПОВЕЗЛО · −"+fmt(result.stakeCents)+" ₵";
  history.unshift({roll:result.roll,outcome:result.win?"win":"loss"});history=history.slice(0,10);showHistory();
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
