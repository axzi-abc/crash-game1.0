import { loadAltrState, playAltrOnServer } from "./game-account.js";
const $=id=>document.getElementById(id);
const fmtCoins=c=>(Number(c||0)/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
const fmtMultiplier=v=>Number(v).toFixed(2).replace(/\.?0+$/,"");
const VISUAL=[{type:"exp",label:"EXP",weight:300000},{type:"multiplier",value:1.01,weight:250000},{type:"multiplier",value:1.05,weight:180000},{type:"multiplier",value:1.1,weight:120000},{type:"multiplier",value:1.25,weight:80000},{type:"multiplier",value:1.5,weight:35000},{type:"multiplier",value:2,weight:20000},{type:"multiplier",value:3,weight:8000},{type:"multiplier",value:5,weight:4000},{type:"multiplier",value:7.5,weight:1500},{type:"multiplier",value:10,weight:1000},{type:"multiplier",value:15,weight:350},{type:"multiplier",value:25,weight:100},{type:"multiplier",value:50,weight:40},{type:"multiplier",value:100,weight:10}];
const TOTAL=VISUAL.reduce((s,o)=>s+o.weight,0),WINNER=31;
let balanceCents=0,totalExp=0,busy=false,ready=false,currentModel=0;
function stake(){return Math.max(10,Math.min(1000000,Math.floor(Number($("altrStake").value)||10)));}
function progress(exp){const total=Math.max(0,Math.floor(Number(exp)||0)),level=Math.min(20,Math.floor(total/70)+1);return{level,points:total>=1400?70:total%70,done:total>=1400};}
function message(text,kind){$("altrMessage").textContent=text;$("altrMessage").className="altr-message"+(kind?" is-"+kind:"");}
function preloadModels(){for(let i=1;i<=20;i++){const image=new Image();image.src="./assets/altr/"+String(i).padStart(2,"0")+".webp";}}
function renderModel(){
 const p=progress(totalExp),img=$("altrModelImage");
 $("altrLevel").textContent=String(p.level).padStart(2,"0")+" / 20";
 $("altrModelName").textContent=p.done?"COLLECTION COMPLETE":"MODEL "+String(p.level).padStart(2,"0");
 $("altrExpText").textContent=p.points+" / 70 EXP";
 $("altrProgressFill").style.width=(p.points/70*100)+"%";
 $("altrProgressTrack").setAttribute("aria-valuenow",String(p.points));
 if(currentModel!==p.level){
  currentModel=p.level;img.classList.add("is-changing");
  const nextSrc="./assets/altr/"+String(p.level).padStart(2,"0")+".webp";
  setTimeout(()=>{
   img.onload=()=>img.classList.remove("is-changing");
   img.onerror=()=>{img.classList.remove("is-changing");message("Не удалось загрузить фото модели "+String(p.level).padStart(2,"0")+".","error");};
   img.src=nextSrc;
   img.alt="Модель ALTR "+String(p.level).padStart(2,"0");
  },150);
 }
}
function render(){
 $("altrBalance").innerHTML=fmtCoins(balanceCents)+' <small>₵</small>';
 $("altrStake").max=String(Math.max(10,Math.floor(balanceCents/100)));
 $("altrSpin").disabled=!ready||busy||stake()*100>balanceCents;
 $("altrSpinLabel").textContent=busy?"SPINNING":"SPIN";
 document.querySelectorAll("[data-stake]").forEach(b=>b.classList.toggle("active",Number(b.dataset.stake)===stake()));
 renderModel();
}
function drawVisual(){let t=Math.floor(Math.random()*TOTAL);for(const o of VISUAL){if(t<o.weight)return o;t-=o.weight;}return VISUAL[1];}
function makeReel(result){
 const track=$("altrReelTrack");track.replaceChildren();
 const win=result.type==="exp"?{type:"exp",label:"EXP"}:{type:"multiplier",value:Number(result.multiplier),label:fmtMultiplier(result.multiplier)+"x"};
 for(let i=0;i<43;i++){
  const o=i===WINNER?win:drawVisual(),item=document.createElement("div");item.className="altr-reel-item";
  if(o.type==="exp")item.classList.add("is-exp");if(o.type==="multiplier"&&o.value>10)item.classList.add("is-high");if(i===WINNER)item.classList.add("is-winner");
  const val=document.createElement("span");val.textContent=o.label||(o.type==="exp"?"EXP":fmtMultiplier(o.value)+"x");
  const cap=document.createElement("small");cap.textContent=o.type==="exp"?"+10 EXP":"MULTIPLIER";item.append(val,cap);track.append(item);
 }
 track.style.transform="translateX(0)";return track.children[WINNER];
}
function animate(winner){return new Promise((resolve,reject)=>{
 const viewport=$("altrReelWindow"),track=$("altrReelTrack"),center=winner.offsetLeft+winner.offsetWidth/2,target=viewport.clientWidth/2-center;
 const anim=track.animate([{transform:"translateX(0)",offset:0,easing:"cubic-bezier(.18,.7,.12,1)"},{transform:"translateX("+(target*.86)+"px)",offset:.84,easing:"cubic-bezier(.12,.7,.12,1)"},{transform:"translateX("+target+"px)",offset:1}],{duration:2500,easing:"cubic-bezier(.1,.8,.12,1)",fill:"forwards"});
 anim.finished.then(()=>{track.style.transform="translateX("+target+"px)";anim.cancel();resolve();}).catch(reject);
});}
async function refresh(){const s=await loadAltrState();balanceCents=Number(s.balanceCents)||0;totalExp=Number(s.totalExp)||0;ready=true;render();}
async function spin(){
 if(!ready||busy)return;const amount=stake();
 if(amount*100>balanceCents){message("Недостаточно виртуальных монет для этой ставки.","error");return;}
 busy=true;message("РУЛЕТКА ВРАЩАЕТСЯ…");$("altrSpinStatus").textContent="SPINNING";render();
 try{
  const result=await playAltrOnServer(amount*100);
  balanceCents=Number(result.balanceCents)||0;totalExp=Number(result.totalExp)||0;
  await animate(makeReel(result));
  if(result.type==="exp"){message("EXP +10 · СТАВКА СГОРЕЛА","exp");$("altrSpinStatus").textContent="EXP +10";}
  else{message("ВЫПЛАТА "+fmtCoins(result.payoutCents)+" ₵ · "+fmtMultiplier(result.multiplier)+"x","win");$("altrSpinStatus").textContent=fmtMultiplier(result.multiplier)+"x";}
  try{window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred(result.type==="exp"?"warning":"success");}catch{}
  render();
 }catch(e){message(e.message||"Не удалось завершить вращение.","error");$("altrSpinStatus").textContent="ERROR";try{await refresh();}catch{}}
 finally{busy=false;render();}
}
$("altrSpin").addEventListener("click",spin);
$("altrMinus").addEventListener("click",()=>{$("altrStake").value=String(Math.max(10,stake()-10));render();});
$("altrPlus").addEventListener("click",()=>{$("altrStake").value=String(Math.min(Math.floor(balanceCents/100),stake()+10));render();});
$("altrStake").addEventListener("input",render);$("altrStake").addEventListener("change",render);
document.querySelectorAll("[data-stake]").forEach(b=>b.addEventListener("click",()=>{$("altrStake").value=String(Math.min(Math.floor(balanceCents/100),Number(b.dataset.stake)));render();}));
const tg=window.Telegram?.WebApp;if(tg?.initData){tg.ready();tg.expand();}
preloadModels();
refresh().then(()=>message("Выбери ставку и запусти рулетку.")).catch(e=>{ready=false;render();message(e.message||"Открой ALTR через Telegram Mini App.","error");$("altrSpinStatus").textContent="OFFLINE";});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!busy)refresh().catch(()=>{});});
