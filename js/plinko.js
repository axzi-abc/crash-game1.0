import {loadServerBalance,playPlinkoOnServer} from "./game-account.js";
const $=id=>document.getElementById(id);let balance=0,risk="medium",busy=false,ready=false;
const tables={low:[3.7,1.5,1.1,.9,.8,.9,1.1,1.5,3.7],medium:[10,2.7,1.35,.68,.38,.68,1.35,2.7,10],high:[18,4,1.4,.35,.15,.35,1.4,4,18]};
const fmt=n=>(n/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
const bet=()=>Math.max(10,Math.floor(Number($("betInput").value)||10));
function render(){$("balance").innerHTML=fmt(balance)+' <small>₵</small>';$("betInput").max=Math.floor(balance/100);$("dropButton").disabled=!ready||busy||balance<1000||bet()*100>balance;}
function buildBoard(){
 const pegs=$("plinkoPegs");pegs.replaceChildren();
 for(let row=0;row<8;row++){const line=document.createElement("div");line.className="peg-row";line.dataset.row=String(row);line.style.gap=(($("plinkoBoard").clientWidth+4)/9)+"px";for(let n=0;n<row+1;n++)line.append(document.createElement("i"));pegs.append(line);}
 $("plinkoSlots").replaceChildren();tables[risk].forEach(v=>{const s=document.createElement("span");s.textContent=v+"x";$("plinkoSlots").append(s);});
}
function updateRisk(){$("riskPreview").textContent=tables[risk].map(x=>x+"x").join(" · ");document.querySelectorAll("[data-risk]").forEach(b=>b.classList.toggle("selected",b.dataset.risk===risk));$("plinkoSlots").querySelectorAll("span").forEach((s,i)=>s.textContent=tables[risk][i]+"x");}
async function refresh(){try{const b=await loadServerBalance();if(b===null)throw new Error("Откройте игру через Telegram-бота.");balance=b;ready=true;render();$("plinkoResult").textContent="БАЛАНС СИНХРОНИЗИРОВАН";}catch(e){$("plinkoResult").textContent=e.message;}}
async function animatePath(path){
 const board=$("plinkoBoard"),ball=$("plinkoBall"),width=board.clientWidth,height=board.clientHeight,step=(width+4)/9,center=width/2;
 ball.getAnimations().forEach(a=>a.cancel());ball.style.opacity="1";ball.style.left=center+"px";ball.style.top="7px";
 const frames=[{left:center+"px",top:"7px",offset:0}];let rights=0;
 path.forEach((direction,index)=>{rights+=direction;frames.push({left:(center+(rights-(index+1)/2)*step)+"px",top:(42+index*35)+"px",offset:(index+1)/path.length});});
 const animation=ball.animate(frames,{duration:4800,easing:"cubic-bezier(.18,.72,.24,1)",fill:"forwards"});
 await animation.finished;
 const finalX=center+(rights-4)*step;ball.style.left=finalX+"px";ball.style.top=(42+7*35)+"px";ball.style.opacity="0";animation.cancel();
}
async function drop(){
 if(!ready||busy||bet()*100>balance)return;busy=true;render();$("plinkoStatus").textContent="СЕРВЕР СТРОИТ МАРШРУТ";$("plinkoResult").textContent="ШАРИК ПАДАЕТ…";
 $("plinkoSlots").querySelectorAll("span").forEach(s=>s.classList.remove("hit"));
 try{const r=await playPlinkoOnServer(bet()*100,risk);await animatePath(r.path);balance=r.balanceCents;[...$("plinkoSlots").children].forEach((n,i)=>n.classList.toggle("hit",i===r.slot));$("plinkoResult").textContent=r.multiplier.toFixed(2)+"x · ВЫПЛАТА "+fmt(r.payoutCents)+" ₵";$("plinkoStatus").textContent="ЯЧЕЙКА "+(r.slot+1)+" / 9";}
 catch(e){$("plinkoResult").textContent=e.message;await refresh();}
 finally{busy=false;render();}
}
document.querySelectorAll("[data-risk]").forEach(b=>b.addEventListener("click",()=>{if(busy)return;risk=b.dataset.risk;updateRisk();}));
$("dropButton").addEventListener("click",drop);$("resetBalance").addEventListener("click",refresh);
$("minusBet").addEventListener("click",()=>{$("betInput").value=Math.max(10,bet()-10);render();});$("plusBet").addEventListener("click",()=>{$("betInput").value=Math.min(Math.floor(balance/100),bet()+10);render();});
document.querySelectorAll("[data-add]").forEach(b=>b.addEventListener("click",()=>{$("betInput").value=Math.max(10,Math.min(Math.floor(balance/100),bet()+Number(b.dataset.add)));render();}));
$("maxBet").addEventListener("click",()=>{$("betInput").value=Math.floor(balance/100);render();});$("betInput").addEventListener("change",render);
buildBoard();updateRisk();render();refresh();
