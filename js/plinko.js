import {loadServerBalance,playPlinkoOnServer} from "./game-account.js";

const $=id=>document.getElementById(id);
let balance=0,risk="medium",busy=false,ready=false,lastBoardWidth=0;

const tables={
  low:[3.7,1.5,1.1,.9,.8,.9,1.1,1.5,3.7],
  medium:[10,2.7,1.35,.68,.38,.68,1.35,2.7,10],
  high:[18,4,1.4,.35,.15,.35,1.4,4,18]
};
const riskNames={low:"НИЗКИЙ",medium:"СРЕДНИЙ",high:"ВЫСОКИЙ"};
const fmt=n=>(n/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
const bet=()=>Math.max(10,Math.floor(Number($("betInput").value)||10));

function setStatus(message){
  const node=$("plinkoStatusText")||$("plinkoStatus");
  if(node)node.textContent=message;
}
function render(){
  $("balance").innerHTML=fmt(balance)+' <small>₽</small>';
  $("betInput").max=Math.floor(balance/100);
  $("dropButton").disabled=!ready||busy||balance<1000||bet()*100>balance;
  document.querySelectorAll("[data-bet]").forEach(button=>{
    button.classList.toggle("active",Number(button.dataset.bet)===bet());
  });
}
function buildBoard(){
  const board=$("plinkoBoard"),pegs=$("plinkoPegs");
  pegs.replaceChildren();
  const step=board.clientWidth/9;
  for(let row=0;row<8;row++){
    const line=document.createElement("div");
    line.className="peg-row";
    line.dataset.row=String(row);
    for(let n=0;n<row+2;n++)line.append(document.createElement("i"));
    pegs.append(line);
    const pegSize=line.firstElementChild?.getBoundingClientRect().width||8;
    line.style.gap=Math.max(0,step-pegSize)+"px";
  }
  $("plinkoSlots").replaceChildren();
  tables[risk].forEach(value=>{
    const slot=document.createElement("span");
    slot.textContent=value+"x";
    $("plinkoSlots").append(slot);
  });
  lastBoardWidth=board.clientWidth;
}
function updateRisk(){
  document.documentElement.dataset.risk=risk;
  $("riskPreview").textContent=tables[risk].map(value=>value+"x").join(" · ");
  $("riskLabel").textContent=riskNames[risk];
  document.querySelectorAll("[data-risk]").forEach(button=>{
    const selected=button.dataset.risk===risk;
    button.classList.toggle("selected",selected);
    button.setAttribute("aria-pressed",String(selected));
  });
  $("plinkoSlots").querySelectorAll("span").forEach((slot,index)=>{
    slot.textContent=tables[risk][index]+"x";
  });
}
async function refresh(){
  try{
    const serverBalance=await loadServerBalance();
    if(serverBalance===null)throw new Error("Откройте игру через Telegram-бота.");
    balance=serverBalance;
    ready=true;
    render();
    setStatus("ГОТОВ К ЗАПУСКУ");
    $("plinkoResult").textContent="БАЛАНС СИНХРОНИЗИРОВАН";
  }catch(error){
    $("plinkoResult").textContent=error.message;
    setStatus("ОЖИДАНИЕ СЕССИИ");
  }
}
async function animatePath(path){
  const board=$("plinkoBoard"),ball=$("plinkoBall"),pegs=$("plinkoPegs");
  const width=board.clientWidth,height=board.clientHeight;
  const step=width/9,center=width/2;
  const boardRect=board.getBoundingClientRect();

  ball.getAnimations().forEach(animation=>animation.cancel());
  ball.style.opacity="1";
  let x=center,y=height*.035,rights=0,rotation=0;
  ball.style.left=x+"px";
  ball.style.top=y+"px";

  for(let index=0;index<path.length;index++){
    const move=Number(path[index])===1?1:0;
    rights+=move;
    const row=pegs.children[index];
    const pin=row?.children[rights];
    const rowRect=row?.getBoundingClientRect();
    const pinRect=pin?.getBoundingClientRect();
    const pinCenter=pinRect?pinRect.left-boardRect.left+pinRect.width/2:center+(rights-(index+1)/2)*step;
    const side=move?1:-1;
    const neighbor=row?.children[rights+side];
    const neighborRect=neighbor?.getBoundingClientRect();
    const neighborCenter=neighborRect?neighborRect.left-boardRect.left+neighborRect.width/2:null;
    const targetX=neighborCenter===null?pinCenter+side*step/2:(pinCenter+neighborCenter)/2;
    const targetY=rowRect?rowRect.top-boardRect.top+rowRect.height/2:height*.095+index*(height*.73/7);
    const middleX=(x+targetX)/2;
    const middleY=(y+targetY)/2-Math.min(10,step*.16);
    const spin=rotation+(move?155:-155);
    const duration=Math.max(270,520-index*29);

    const motion=ball.animate([
      {left:x+"px",top:y+"px",transform:"translate(-50%,-50%) rotate("+rotation+"deg) scale(1)"},
      {left:middleX+"px",top:middleY+"px",transform:"translate(-50%,-50%) rotate("+(rotation+spin)/2+"deg) scale(1.08)",offset:.72},
      {left:targetX+"px",top:targetY+"px",transform:"translate(-50%,-50%) rotate("+spin+"deg) scale(.94)"}
    ],{duration,easing:"cubic-bezier(.38,.02,.75,.9)",fill:"forwards"});
    await motion.finished.catch(()=>{});
    motion.cancel();

    x=targetX;y=targetY;rotation=spin;
    ball.style.left=x+"px";
    ball.style.top=y+"px";

    [pin,neighbor].filter(Boolean).forEach(passedPin=>{
      passedPin.classList.remove("is-near");
      void passedPin.offsetWidth;
      passedPin.classList.add("is-near");
      passedPin.addEventListener("animationend",()=>passedPin.classList.remove("is-near"),{once:true});
    });
  }

  const landedSlot=$("plinkoSlots").children[rights];
  const landedRect=landedSlot?.getBoundingClientRect();
  const slotX=landedRect?landedRect.left-boardRect.left+landedRect.width/2:center+(rights-4)*step;
  const finishY=landedRect?landedRect.top-boardRect.top+landedRect.height/2:height-34;
  const finish=ball.animate([
    {left:x+"px",top:y+"px",transform:"translate(-50%,-50%) rotate("+rotation+"deg) scale(.94)"},
    {left:slotX+"px",top:(y+(finishY-y)*.72)+"px",transform:"translate(-50%,-50%) rotate("+(rotation+240)+"deg) scale(1.02)",offset:.72},
    {left:slotX+"px",top:finishY+"px",transform:"translate(-50%,-50%) rotate("+(rotation+320)+"deg) scale(.9)"}
  ],{duration:380,easing:"cubic-bezier(.22,.7,.25,1)",fill:"forwards"});
  await finish.finished.catch(()=>{});
  finish.cancel();
  ball.style.left=slotX+"px";
  ball.style.top=finishY+"px";
  ball.style.opacity="0";
  pegs.querySelectorAll(".is-hit").forEach(pin=>pin.classList.remove("is-hit"));
}
async function drop(){
  const stake=bet()*100;
  if(!ready||busy||stake>balance)return;
  busy=true;
  render();
  setStatus("СЕРВЕР СТРОИТ МАРШРУТ");
  $("plinkoResult").textContent="ШАРИК ПАДАЕТ…";
  $("plinkoSlots").querySelectorAll("span").forEach(slot=>slot.classList.remove("hit"));
  try{
    const result=await playPlinkoOnServer(stake,risk);
    await animatePath(result.path);
    balance=result.balanceCents;
    [...$("plinkoSlots").children].forEach((slot,index)=>{
      slot.classList.toggle("hit",index===result.slot);
    });
    $("plinkoResult").textContent=result.multiplier.toFixed(2)+"x · ВЫПЛАТА "+fmt(result.payoutCents)+" ₽";
    setStatus("ЯЧЕЙКА "+(result.slot+1)+" / 9");
  }catch(error){
    $("plinkoResult").textContent=error.message;
    await refresh();
  }finally{
    busy=false;
    render();
  }
}

document.querySelectorAll("[data-risk]").forEach(button=>{
  button.addEventListener("click",()=>{
    if(busy)return;
    risk=button.dataset.risk;
    updateRisk();
  });
});
document.querySelectorAll("[data-bet]").forEach(button=>{
  button.addEventListener("click",()=>{
    if(busy)return;
    const maximum=Math.floor(balance/100);
    $("betInput").value=Math.max(10,Math.min(maximum,Number(button.dataset.bet)));
    render();
  });
});
$("dropButton").addEventListener("click",drop);
$("minusBet").addEventListener("click",()=>{
  if(busy)return;
  $("betInput").value=Math.max(10,bet()-10);
  render();
});
$("plusBet").addEventListener("click",()=>{
  if(busy)return;
  $("betInput").value=Math.min(Math.floor(balance/100),bet()+10);
  render();
});
$("betInput").addEventListener("input",render);
$("betInput").addEventListener("change",render);
$("plinkoInfoToggle").addEventListener("click",()=>{
  const button=$("plinkoInfoToggle"),panel=$("plinkoInfoPanel");
  const expanded=button.getAttribute("aria-expanded")==="true";
  button.setAttribute("aria-expanded",String(!expanded));
  panel.hidden=expanded;
});
window.addEventListener("resize",()=>{
  if(busy)return;
  if(Math.abs($("plinkoBoard").clientWidth-lastBoardWidth)>1){
    buildBoard();
    updateRisk();
  }
});

buildBoard();
updateRisk();
render();
refresh();
