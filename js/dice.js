import { accountApi, loadServerBalance, playDiceOnServer } from "./game-account.js";
const $=id=>document.getElementById(id);
let balance=0,history=[],rolling=false,balanceReady=false;
const fmt=n=>(n/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
const bet=()=>Math.max(10,Math.min(Math.floor(Number($("betInput").value)||10),Math.floor(balance/100)));
const chance=()=>(Number($("chance").value)||50);
const multiplier=()=>(1-.03)/(chance()/100);
function render(){
 $("balance").innerHTML=fmt(balance)+' <small>₵</small>';
 $("betInput").max=Math.floor(balance/100);
 $("betInput").value=Math.min(Math.max(10,Math.floor(Number($("betInput").value)||10)),Math.max(10,Math.floor(balance/100)));
 $("chanceValue").textContent=chance()+"%";
 $("multiplierValue").textContent=multiplier().toFixed(2)+"x";
 $("profitValue").textContent=fmt(Math.floor(bet()*100*(multiplier()-1)))+" ₵";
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
 $("resetBalance").disabled=true;
 try{
  const data=await loadServerBalance();
  if(data===null)throw new Error("Откройте игру через Telegram-бота.");
  balance=data;balanceReady=true;render();
  $("diceMessage").textContent="Баланс обновлён с сервера.";
 }catch(error){$("diceMessage").textContent=error.message;}
 finally{$("resetBalance").disabled=false;}
}
async function roll(){
 if(!balanceReady||rolling||bet()*100>balance||balance<1000)return;
 rolling=true;render();
 $("diceResult").className="dice-result rolling";$("diceResult").textContent="…";
 $("diceMessage").textContent="Сервер рассчитывает результат…";
 try{
  const result=await playDiceOnServer(bet()*100,chance());
  balance=result.balanceCents;
  $("diceResult").className="dice-result "+(result.win?"win":"lose");
  $("diceResult").textContent=String(result.roll);
  $("diceMessage").textContent=result.win
   ?"ПОБЕДА · +"+fmt(result.payoutCents-result.stakeCents)+" ₵"
   :"НЕ ПОВЕЗЛО · −"+fmt(result.stakeCents)+" ₵";
  history.unshift({roll:result.roll,outcome:result.win?"win":"loss"});history=history.slice(0,10);showHistory();
 }catch(error){
  $("diceResult").className="dice-result";$("diceResult").textContent="—";
  $("diceMessage").textContent=error.message;
  try{const fresh=await loadServerBalance();if(fresh!==null)balance=fresh;}catch{}
 }finally{rolling=false;render();}
}
$("rollButton").addEventListener("click",roll);
$("chance").addEventListener("input",render);
$("betInput").addEventListener("change",render);
$("minusBet").addEventListener("click",()=>{$("betInput").value=Math.max(10,bet()-10);render();});
$("plusBet").addEventListener("click",()=>{$("betInput").value=Math.min(Math.floor(balance/100),bet()+10);render();});
document.querySelectorAll("[data-add]").forEach(b=>b.addEventListener("click",()=>{$("betInput").value=Math.max(10,Math.min(Math.floor(balance/100),bet()+Number(b.dataset.add)));render();}));
$("maxBet").addEventListener("click",()=>{$("betInput").value=Math.floor(balance/100);render();});
$("resetBalance").addEventListener("click",refresh);
render();
refresh();
loadServerBalance().then(async value=>{
 if(value!==null){balance=value;balanceReady=true;render();const h=await accountApi("/api/history?limit=10");history=h.items.filter(x=>x.game==="dice").slice(0,10).map(x=>({roll:null,outcome:x.outcome}));showHistory();}
}).catch(error=>{$("diceMessage").textContent=error.message;});
