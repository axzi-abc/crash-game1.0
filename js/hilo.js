import {accountApi,hasTelegramAccount} from "./game-account.js?v=288";
import {initial,next,step,rank} from "../backend/src/hilo-rules.mjs";
const $=id=>document.getElementById(id);
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const money=c=>(c/100).toLocaleString("ru-RU",{maximumFractionDigits:2})+" ₵";
const live=hasTelegramAccount();
if(live){window.Telegram.WebApp.ready();window.Telegram.WebApp.expand()}
else $("wallet").textContent="Локально";
const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
let ctx,muted=false;
try{muted=localStorage.getItem("hilo.mute")==="1"}catch{}
function audio(){
  if(muted)return;
  try{
    ctx??=new (window.AudioContext||window.webkitAudioContext)();
    ctx.resume().catch(()=>{});
  }catch{}
}
function tone(hz,end,length,delay=0,volume=.04){
  if(!ctx||muted||document.hidden)return;
  const t=ctx.currentTime+delay,osc=ctx.createOscillator(),gain=ctx.createGain();
  osc.frequency.setValueAtTime(hz,t);
  osc.frequency.exponentialRampToValueAtTime(end,t+length);
  gain.gain.setValueAtTime(.0001,t);
  gain.gain.exponentialRampToValueAtTime(volume,t+.008);
  gain.gain.exponentialRampToValueAtTime(.0001,t+length);
  osc.connect(gain).connect(ctx.destination);osc.start(t);osc.stop(t+length);
}
$("sound").setAttribute("aria-pressed",String(!muted));
$("sound").onclick=()=>{
  muted=!muted;
  if(muted){ctx?.close().catch(()=>{});ctx=null}else{audio();tone(650,900,.15)}
  $("sound").setAttribute("aria-pressed",String(!muted));
  try{localStorage.setItem("hilo.mute",muted?"1":"0")}catch{}
};
let noise;
function slide(delay=0){
  if(!ctx||muted||document.hidden)return;
  if(!noise||noise.sampleRate!==ctx.sampleRate){
    noise=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.18),ctx.sampleRate);
    const data=noise.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=(Math.random()-.5)*(1-i/data.length)**2*.14;
  }
  const src=ctx.createBufferSource();
  src.buffer=noise;src.connect(ctx.destination);src.start(ctx.currentTime+delay);
}
const paths=[
 "M0 22C-64-30-10-33 0-13C10-33 64-30 0 22",
 "M0-27L19 0 0 27-19 0Z",
 "M-3 9C-36 33-38-16-12-7C-39-45 39-45 12-7C38-16 36 33 3 9L10 25H-10Z",
 "M0-27C-57 17-11 24-3 10L-10 26H10L3 10C11 24 57 17 0-27"
];
const names=["A","2","3","4","5","6","7","8","9","10","J","Q","K"];
const suit=c=>Math.floor(c/13);
const short=c=>names[c%13]+["♥","♦","♣","♠"][suit(c)];
function face(c){
  const n=rank(c),symbol=paths[suit(c)],ink=suit(c)<2?"#b7213f":"#102520";
  const pip=(x,y,k)=>'<path transform="translate('+x+' '+y+') scale('+k+')" d="'+symbol+'"/>';
  const corner='<text x="21" y="33" font-family="Georgia,serif" text-anchor="middle" font-weight="bold" font-size="26">'+names[n-1]+'</text>'+pip(21,51,.41);
  const pos={1:[[80,112]],2:[[80,59],[80,165]],3:[[80,59],[80,112],[80,165]]};
  let center="";
  if(n<=10){
    const points=pos[n]||[];
    if(n>=4){
      const rows=n<6?[60,164]:n<9?[48,112,176]:[43,89,135,181];
      for(const y of rows)points.push([53,y],[107,y]);
      if(n===5||n===9)points.push([80,112]);
      if(n===7||n===8||n===10)points.push([80,72]);
      if(n===8||n===10)points.push([80,152]);
    }
    center=points.map(([x,y])=>pip(x,y,(y>112?-1:1)*(n===1?1.7:n>=6?.55:.75))).join("");
  }else{
    const crest='<path d="M43 63l19 11 18-25 18 25 19-11-9 33H52Z" fill="#c69d46" stroke="#996629"/>'+pip(80,78,.38);
    center=crest+'<g transform="rotate(180 80 112)">'+crest+'</g><text x="80" y="126" font-family="Georgia" font-size="40" font-weight="bold" text-anchor="middle">'+names[n-1]+'</text>';
  }
  $("face").setAttribute("aria-label",short(c));
  $("face").innerHTML='<rect x="5" y="5" width="150" height="214" rx="8" fill="none" stroke="#d3ba83"/><g fill="'+ink+'">'+corner+'<g transform="rotate(180 80 112)">'+corner+'</g>'+center+'</g>';
}
let s=initial(),balance=1000000,busy=false,retry=true;
async function request(input){
  if(live)return accountApi("/api/games/hilo/"+(input?"play":"state"),input?{method:"POST",body:JSON.stringify(input)}:{});
  let local={state:s,balance};
  try{local=JSON.parse(sessionStorage.getItem("hilo.v1"))||local}catch{}
  if(input){
    local.state=step(local.state,local.balance,input,n=>Math.floor(Math.random()*n));
    local.balance+=input.action==="start"?-local.state.stake:local.state.payout;
    try{sessionStorage.setItem("hilo.v1",JSON.stringify(local))}catch{}
  }
  return local;
}
const factor=x=>"×"+Number(x.toFixed(5));
function params(){
  const v=$("auto").value.trim();
  return {stake:/^\d+$/.test($("stake").value)?Number($("stake").value)*100:0,
    auto:!v?0:/^\d+([.,]\d{1,2})?$/.test(v)?Math.round(Number(v.replace(",","."))*100):-1};
}
function controls(){
  const {stake,auto}=params();
  const issue=stake<1000||stake>1e9?"Ставка от 10":stake>balance?"Мало монет":auto&&(auto<101||auto>100000)?"Цель ×1,01–1000":"";
  $("stake").disabled=$("auto").disabled=s.active||busy||retry;
  for(const key of ["up","down","skip"])$(key).disabled=busy||retry||!s.active||key==="skip"&&!s.skips;
  $("play").disabled=busy||(!retry&&(s.active?!s.wins:!!issue));
  $("play").textContent=retry?"Обновить":s.active?s.wins?"Забрать "+money(Math.round(s.x*s.stake)):"Выберите ход":issue||"Начать";
}
function render(){
  $("balance").textContent=money(balance);
  $("factor").textContent=factor(s.active||s.payout?s.x:1);
  $("skip").textContent="Пропуск · "+s.skips;
  for(const key of ["up","down"])$(key).querySelector("b").textContent=s.active?factor(next(s,key)):"—";
  if(s.active){$("stake").value=s.stake/100;$("auto").value=s.auto?s.auto/100:""}
  $("history").replaceChildren();
  for(const c of s.hand.slice(1)){
    const el=document.createElement("span");el.textContent=short(c);
    el.className=suit(c)<2?"red":"";$("history").append(el);
  }
  if(s.hand.length<2)$("history").innerHTML='<span class="empty">История карт</span>';
  $("history").scrollLeft=0;
  $("status").textContent=s.active?(s.wins?"Ходов · "+s.wins:"Ваш ход"):s.payout?"+"+money(s.payout):s.hand.length?"Проигрыш":"Начните раунд";
}
async function deal(action){
  const card=$("card");
  card.className="card";
  if(!reduced&&action&&action!=="take"){
    if(action!=="start"){
      const ghost=$("ghost");
      ghost.innerHTML=$("face").outerHTML.replace('id="face"','');
      ghost.animate([{visibility:"visible"},{visibility:"visible",transform:"translate(-95%,-80%) scale(.15) rotate(-28deg)",opacity:0}],310);
    }
    slide();if(action==="start"){slide(.05);slide(.11)}
    face(s.hand[0]);
    const animation=card.animate([{transform:"translateX(110%) rotateY(180deg) scale(.7)"},{transform:"rotateY(180deg)",offset:.34},{transform:"rotateY(0deg)"}],{duration:480,easing:"ease-out"});
    await animation.finished;
    tone(155,52,.1,0,.12);
  }else face(s.hand[0]??0);
  if(!action||action==="start"||action==="skip")return;
  if(!s.active&&!s.payout){
    card.classList.add("bad");tone(160,45,.45);
    if(!reduced)card.animate([{transform:"translateY(-7%) rotate(-7deg)"},{transform:"translateY(4%)"},{transform:"none"}],250);
  }else{
    card.classList.add("good");tone(400*1.065**Math.min(15,s.wins),900,.25);
  }
}
async function run(action){
  if(busy)return;
  busy=true;controls();
  try{
    const input=action?{action,version:s.version,...params()}:null;
    let data;
    try{data=await request(input)}
    catch{data=await request();action=null}
    s=data.state;balance=data.balance;retry=false;
    await deal(action);
    render();
    if(action&&s.payout){
      [980,1400,1880].forEach((f,i)=>tone(f,f,.32,i*.09));
      if(!reduced){
        const start=performance.now();
        await new Promise(resolve=>{
          function frame(t){
            const f=Math.min(1,Math.max(0,(t-start)/600));
            $("status").textContent="+"+money(Math.round(s.payout*(1-(1-f)**3)));
            if(f<1)requestAnimationFrame(frame);else resolve();
          }
          requestAnimationFrame(frame);
        });
      }
    }
  }catch{retry=true;$("status").textContent="Обновите раунд"}
  finally{busy=false;controls()}
}
for(const key of ["up","down","skip"])$(key).onclick=()=>{audio();void run(key)};
$("play").onclick=()=>{audio();void run(retry?null:s.active?"take":"start")};
$("info").onclick=()=>$("rules").showModal();
$("stake").oninput=$("auto").oninput=controls;
window.addEventListener("pageshow",e=>{if(e.persisted)void run()});
void run();
