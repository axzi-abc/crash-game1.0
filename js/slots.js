import {accountApi} from "./game-account.js";
const $=id=>document.getElementById(id);
const symbols={corgi:"🐶",husky:"🐕",golden:"🦮",shiba:"🐕",bulldog:"🐩",wild:"👑",scatter:"🎁"};
let stake=1000,balance=0,freeSpins=0,busy=false;
const fmt=c=>(Number(c||0)/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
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
 $("spin").textContent=busy?"ВРАЩЕНИЕ…":freeSpins>0?"БЕСПЛАТНОЕ ВРАЩЕНИЕ":"КРУТИТЬ БАРАБАНЫ";
 $("spin").disabled=busy||(!freeSpins&&stake>balance);
}
async function init(){
 try{const me=await accountApi("/api/me");balance=me.balanceCents;freeSpins=me.freeSpins||0;update();}
 catch(e){$("winMessage").textContent=e.message;$("spin").disabled=true;}
}
async function spin(){
 if(busy)return;
 if(!freeSpins&&stake>balance){$("winMessage").textContent="Недостаточно виртуальных монет";return;}
 busy=true;update();$("winMessage").textContent="Барабаны вращаются…";$("reels").classList.add("spinning");
 try{
  const result=await accountApi("/api/games/slots/spin",{method:"POST",body:JSON.stringify({stakeCents:stake})});
  await new Promise(resolve=>setTimeout(resolve,1050));draw(result.grid);
  balance=result.balanceCents;freeSpins=result.freeSpins;
  $("lastWin").textContent=(result.multiplier||0).toFixed(2)+"x";
  const lines=result.wins.length?result.wins.map(w=>w.line).join(", "):"";
  let message=result.payoutCents>=result.stakeCents && result.payoutCents>0
   ?"ВЫИГРЫШ "+fmt(result.payoutCents)+" ₵ · линии "+lines
   :result.payoutCents>0
    ?"Частичный возврат "+fmt(result.payoutCents)+" ₵ · линии "+lines
    :"Комбинация не сыграла";
  if(result.awardedFreeSpins)message+=" · +"+result.awardedFreeSpins+" FREE SPINS";
  if(result.isFreeSpin)message="Бесплатное вращение · "+message;
  $("winMessage").textContent=message;
  $("winMessage").classList.toggle("has-win",result.payoutCents>0);
  $("winMessage").classList.toggle("big-win",result.payoutCents>=result.stakeCents && result.payoutCents>0);
 }catch(e){$("winMessage").textContent=e.message;}
 finally{$("reels").classList.remove("spinning");busy=false;update();}
}
$("spin").addEventListener("click",spin);
$("minus").addEventListener("click",()=>{stake=Math.max(1000,stake-1000);update();});
$("plus").addEventListener("click",()=>{stake=Math.min(100000000,stake+1000);update();});
document.querySelectorAll("[data-step]").forEach(b=>b.addEventListener("click",()=>{stake=Math.max(1000,Math.min(100000000,stake+Number(b.dataset.step)));update();}));
$("max").addEventListener("click",()=>{stake=Math.max(1000,Math.floor(balance/1000)*1000);update();});
init();