import {accountApi,hasTelegramAccount} from "./game-account.js?v=288";
import {initial,next,step,rank} from "../backend/src/hilo-rules.mjs";
const $=id=>document.getElementById(id);
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const coinFormatter=new Intl.NumberFormat("ru-RU",{maximumFractionDigits:2});
const money=c=>coinFormatter.format(c/100)+" ₵";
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
 "M0 23C-6 15-27 4-27-10C-27-25-9-29 0-15C9-29 27-25 27-10C27 4 6 15 0 23",
 "M0-27L19 0 0 27-19 0Z",
 "M-3 9C-36 33-38-16-12-7C-39-45 39-45 12-7C38-16 36 33 3 9L10 25H-10Z",
 "M0-27C-57 17-11 24-3 10L-10 26H10L3 10C11 24 57 17 0-27"
];
const names=["A","2","3","4","5","6","7","8","9","10","J","Q","K"];
const suit=c=>Math.floor(c/13);
const short=c=>names[c%13]+["♥","♦","♣","♠"][suit(c)];
const ladder=names.map(name=>{
  const label=document.createElement("span");
  label.textContent=name;
  $("ranks").prepend(label);
  return label;
});
let highlighted;
const mirrored=art=>art+'<g transform="rotate(180 80 112)">'+art+'</g>';
function ace(pip){
  return `<g fill="none" stroke="#ae8952" stroke-width=".8">
    <path d="M56 59H104M56 165H104"/>
    <path fill="#ae8952" stroke="none" d="M80 48l3 5-3 4-3-4zM80 176l3-5-3-4-3 4z"/>
  </g>${pip(80,112,1.56)}<path d="M80 100L82 109 88 112 82 115 80 124 78 115 72 112 78 109Z" fill="#fff9eb"/>`;
}
function portrait(n,pip,ink){
  const gold="#bc9357",navy="#15283a",paper="#faf5e8";
  const hat=n===11
    ? '<path d="M52 57Q41 35 65 34Q82 33 104 48L98 56Z"/><path d="M73 48Q40 44 43 23Q68 25 73 48" fill="#bb965a"/><path d="M50 30L73 48" stroke="#fff9ec"/>'
    : n===12
      ? '<path d="M49 54L55 32 68 43 80 23 92 43 105 32 101 54Z" fill="#bc9357"/><path d="M80 32L85 42 80 48 75 42Z"/>'
      : '<path d="M53 53L45 22 65 36 78 17 92 36 110 22 101 53Z" fill="#bc9357"/><path d="M78 26L84 36 78 42 72 36Z"/>';
  const hair=n===12
    ? '<path d="M57 54Q31 75 52 98L74 79V54Z" fill="#bc9357"/><path d="M59 56Q42 74 55 88M67 56Q52 72 61 85" fill="none" stroke="#fff5da"/><circle cx="69" cy="73" r="3" fill="#fff7eb"/>'
    : '<path d="M55 54Q44 62 49 73L45 81 63 86 73 54Z" fill="#162435"/>';
  const beard=n===13?'<path d="M70 60L83 75 94 72 100 76 90 76 97 81 83 99 68 78Z" fill="#162435"/><path d="M76 76L83 89M82 79L86 85" stroke="#bc9357"/>':'';
  return mirrored(`<path d="M38 112V64a42 42 0 0 1 84 0v48" fill="#eee7d7"/>
    <path d="M38 112V97L68 78 91 83 122 99V112" fill="${navy}"/>
    <path d="M65 52H96L94 63 101 69 95 71 93 81H80L78 93 60 81Z" fill="${paper}" stroke="#c19764" stroke-width=".8"/>
    <path d="M80 60L92 58 89 61Z M83 63H91L88 65Z" fill="${navy}"/>
    <path d="M87 75H95L92 77Z" fill="#b8233f"/>
    ${hair}${beard}${hat}
    <path d="M50 49H103V55H50Z" fill="${gold}"/>
    <path d="M53 52H100" stroke="${navy}" stroke-width="1.7" stroke-dasharray="6 3"/>
    <path d="M38 109L61 89 95 112H79L61 100 48 112H38Z" fill="${gold}"/>
    <path d="M38 101L60 84 102 112H97L60 88 38 105Z" fill="${paper}"/>
    <path d="M69 112L115 96 122 101V112Z" fill="${ink}"/>
    <path d="M77 112L116 99M91 112L120 103M106 112L122 107" stroke="${gold}" stroke-width="1.25"/>
    ${pip(112,74,.28)}`);
}
function face(c){
  const n=rank(c),symbol=paths[suit(c)],ink=suit(c)<2?"#ba203b":"#122334";
  highlighted?.classList.remove("current");
  highlighted=ladder[n-1];
  highlighted.classList.add("current");
  const pip=(x,y,k)=>'<path transform="translate('+x+' '+y+') scale('+k+')" d="'+symbol+'"/>';
  const corner='<text x="22" y="35" font-family="Georgia,serif" text-anchor="middle" font-weight="bold" font-size="26">'+names[n-1]+'</text>'+pip(22,50,.34);
  const pos={2:[[80,59],[80,165]],3:[[80,59],[80,112],[80,165]]};
  let center="";
  if(n===1)center=ace(pip);
  else if(n<=10){
    const points=pos[n]||[];
    if(n>=4){
      const rows=n<6?[60,164]:n<9?[48,112,176]:[43,89,135,181];
      for(const y of rows)points.push([53,y],[107,y]);
      if(n===5||n===9)points.push([80,112]);
      if(n===7||n===8||n===10)points.push([80,72]);
      if(n===8||n===10)points.push([80,152]);
    }
    center=points.map(([x,y])=>pip(x,y,(y>112?-1:1)*(n>=6?.49:.65))).join("");
  }else center=portrait(n,pip,ink);
  $("face").setAttribute("aria-label",short(c));
  $("face").innerHTML='<g fill="'+ink+'">'+mirrored(corner)+center+'</g>';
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
  $("table").classList.toggle("in-round",s.active);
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
      ghost.animate([{visibility:"visible"},{visibility:"visible",transform:"translate(-34%,-61%) scale(.12) rotate(-12deg)",opacity:0}],260);
    }
    slide();if(action==="start"){slide(.05);slide(.11)}
    face(s.hand[0]);
    const animation=card.animate([
      {transform:"translateX(83%) rotateZ(11deg) rotateY(180deg) scale(.62)"},
      {transform:"translate(15%,-3%) rotateZ(-4deg) rotateY(154deg) scale(.93)",offset:.32},
      {transform:"translateY(-2%) rotateY(18deg) scale(1.025)",offset:.8},
      {transform:"none"}
    ],{duration:430,easing:"cubic-bezier(.22,.62,.34,1)"});
    await animation.finished.catch(()=>{});
    tone(155,52,.1,0,.12);
  }else face(s.hand[0]??0);
  if(!action||action==="start"||action==="skip")return;
  if(s.payout&&!reduced)$("factor").animate([
    {transform:"scale(1)"},{transform:"scale(1.14)",color:"#fff"},{transform:"scale(1)"}
  ],420);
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
          let pending=0,last=-Infinity;
          const status=$("status");
          function finish(){
            if(pending)cancelAnimationFrame(pending);
            document.removeEventListener("visibilitychange",onVisibility);
            status.textContent="+"+money(s.payout);
            resolve();
          }
          function onVisibility(){if(document.hidden)finish();}
          function frame(t){
            pending=0;
            const f=Math.min(1,Math.max(0,(t-start)/600));
            if(f>=1||document.hidden){finish();return;}
            if(t-last>=32){
              last=t;
              const value="+"+money(Math.round(s.payout*(1-(1-f)**3)));
              if(status.textContent!==value)status.textContent=value;
            }
            pending=requestAnimationFrame(frame);
          }
          document.addEventListener("visibilitychange",onVisibility);
          if(document.hidden)finish();
          else pending=requestAnimationFrame(frame);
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
