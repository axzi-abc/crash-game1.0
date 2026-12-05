import {accountApi} from "./game-account.js";
const $=id=>document.getElementById(id);
const symbols={corgi:"🐶",husky:"🐕",golden:"🦮",shiba:"🐕",bulldog:"🐩",wild:"👑",scatter:"🎁"};
let stake=1000,balance=0,freeSpins=0,busy=false;
const fmt=c=>(Number(c||0)/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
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
 $("spin").disabled=busy||(!freeSpins&&stake>balance);
}
async function init(){
 try{const me=await accountApi("/api/me");balance=me.balanceCents;freeSpins=me.freeSpins||0;update();if(freeSpins>0)spin();}
 catch(e){$("winMessage").textContent=e.message;$("spin").disabled=true;}
}
async function spinOnce(){
 const result=await accountApi("/api/games/slots/spin",{method:"POST",body:JSON.stringify({stakeCents:stake})});
 draw(result.grid);
 const cols=[...$("reels").children];
 for(let i=0;i<cols.length;i++){await wait(430);cols[i].classList.add("stopped");}
 balance=result.balanceCents;freeSpins=result.freeSpins;update();
 $("lastWin").textContent=(result.multiplier||0).toFixed(2)+"x";
 return result;
}
async function spin(){
 if(busy)return;
 if(!freeSpins&&stake>balance){$("winMessage").textContent="Недостаточно виртуальных монет";return;}
 busy=true;update();$("reels").classList.add("spinning");
 let totalPayout=0,totalSpins=0,awarded=0;
 try{
  $("winMessage").textContent=freeSpins>0?"БОНУСНАЯ СЕРИЯ · СМОТРИТЕ НА БАРАБАНЫ":"Барабаны вращаются…";
  let result=await spinOnce();
  totalPayout+=Number(result.payoutCents||0);totalSpins++;
  awarded+=Number(result.awardedFreeSpins||0);
  while(freeSpins>0){
   $("winMessage").textContent="БЕСПЛАТНОЕ ВРАЩЕНИЕ "+(totalSpins+1)+" · "+freeSpins+" ОСТАЛОСЬ";
   $("reels").classList.add("spinning");
   await wait(450);
   result=await spinOnce();
   totalPayout+=Number(result.payoutCents||0);totalSpins++;
   awarded+=Number(result.awardedFreeSpins||0);
  }
  $("reels").classList.remove("spinning");
  $("winMessage").textContent=totalPayout>0?"ОБЩИЙ ВЫИГРЫШ СЕРИИ: "+fmt(totalPayout)+" ₵":"Бонусная серия завершена без выигрыша";
  if(totalSpins>1)$("winMessage").textContent+=" · вращений: "+totalSpins;
  if(awarded>0)$("winMessage").textContent+=" · бонусных вращений: "+awarded;
  $("winMessage").classList.toggle("has-win",totalPayout>0);
  $("winMessage").classList.toggle("big-win",totalPayout>0);
 }catch(e){$("winMessage").textContent=e.message;}
 finally{$("reels").classList.remove("spinning");busy=false;update();}
}
$("spin").addEventListener("click",spin);
$("minus").addEventListener("click",()=>{stake=Math.max(1000,stake-1000);update();});
$("plus").addEventListener("click",()=>{stake=Math.min(100000000,stake+1000);update();});
document.querySelectorAll("[data-step]").forEach(b=>b.addEventListener("click",()=>{stake=Math.max(1000,Math.min(100000000,stake+Number(b.dataset.step)));update();}));
$("max").addEventListener("click",()=>{stake=Math.max(1000,Math.floor(balance/1000)*1000);update();});
init();
