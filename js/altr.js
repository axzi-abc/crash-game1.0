import { loadAltrState, playAltrOnServer } from "./game-account.js?v=287";
const $=id=>document.getElementById(id);
const fmtCoins=c=>(Number(c||0)/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
const fmtMultiplier=v=>Number(v).toFixed(2).replace(/\.?0+$/,"");
const VISUAL=[{type:"exp",label:"EXP",weight:545456},{type:"multiplier",value:1.01,weight:100000},{type:"multiplier",value:1.05,weight:80000},{type:"multiplier",value:1.1,weight:83211},{type:"multiplier",value:1.25,weight:65199},{type:"multiplier",value:1.5,weight:53099},{type:"multiplier",value:2,weight:46766},{type:"multiplier",value:3,weight:22955},{type:"multiplier",value:5,weight:27654},{type:"multiplier",value:7.5,weight:12676},{type:"multiplier",value:10,weight:8067},{type:"multiplier",value:15,weight:351},{type:"multiplier",value:25,weight:20},{type:"multiplier",value:50,weight:1},{type:"multiplier",value:100,weight:1}];
const TOTAL=VISUAL.reduce((s,o)=>s+o.weight,0),WINNER=63;
let balanceCents=0,totalExp=0,busy=false,ready=false,currentModel=0,selectedModel=1,autoEnabled=false,autoTimer=null,winBannerTimer=null,winCountFrame=null;
function stake(){return Math.max(10,Math.min(1000000,Math.floor(Number($("altrStake").value)||10)));}
function progress(exp){const total=Math.max(0,Math.floor(Number(exp)||0)),level=Math.min(22,Math.floor(total/70)+1);return{level,points:total>=1540?70:total%70,done:total>=1540};}
function stopAuto(){autoEnabled=false;if(autoTimer!==null){clearTimeout(autoTimer);autoTimer=null;}const b=$("altrAuto");if(b){b.textContent="AUTO: OFF";b.setAttribute("aria-pressed","false");b.classList.remove("is-active");}}
function toggleAuto(){if(autoEnabled){stopAuto();message("АВТОСТАВКА ОСТАНОВЛЕНА");return;}autoEnabled=true;const b=$("altrAuto");b.textContent="AUTO: ON · STOP";b.setAttribute("aria-pressed","true");b.classList.add("is-active");message("АВТОСТАВКА ВКЛЮЧЕНА");if(!busy)spin();}
function message(text,kind){$("altrMessage").textContent=text;$("altrMessage").className="altr-message"+(kind?" is-"+kind:"");}
function preloadModels(){for(let i=1;i<=22;i++){const image=new Image();image.src="./assets/altr/"+String(i).padStart(2,"0")+".webp";}}
function renderModel(){
 const p=progress(totalExp),img=$("altrModelImage"),unlocked=p.level;
 const lastUnlocked=Math.max(1,Number(localStorage.getItem("altr-last-unlocked"))||1);
 if(unlocked>lastUnlocked){selectedModel=unlocked;localStorage.setItem("altr-selected-model",String(selectedModel));message("НОВАЯ МОДЕЛЬ ОТКРЫТА · MODEL "+String(unlocked).padStart(2,"0"),"win");}
 localStorage.setItem("altr-last-unlocked",String(unlocked));
 $("altrLevel").textContent=String(unlocked).padStart(2,"0")+" / 22";
 $("altrModelName").textContent=p.done?"COLLECTION COMPLETE":"MODEL "+String(selectedModel).padStart(2,"0");
 $("altrExpText").textContent=p.points+" / 70 EXP";
 $("altrProgressFill").style.width=(p.points/70*100)+"%";
 $("altrProgressTrack").setAttribute("aria-valuenow",String(p.points));
 const picker=$("altrModelPicker"),previous=picker.value;
 picker.replaceChildren();
 for(let n=1;n<=unlocked;n++){const option=document.createElement("option");option.value=String(n);option.textContent="MODEL "+String(n).padStart(2,"0");picker.append(option);}
 selectedModel=Math.min(unlocked,Math.max(1,selectedModel));
 picker.value=String(selectedModel);
 if(currentModel!==selectedModel){
  currentModel=selectedModel;img.classList.add("is-changing");
  const nextSrc="./assets/altr/"+String(selectedModel).padStart(2,"0")+".webp";
  setTimeout(()=>{
   img.onload=()=>img.classList.remove("is-changing");
   img.onerror=()=>{img.classList.remove("is-changing");message("Не удалось загрузить фото модели "+String(selectedModel).padStart(2,"0")+".","error");};
   img.src=nextSrc;
   img.alt="Модель ALTR "+String(selectedModel).padStart(2,"0");
  },120);
 }
}
function render(){
 $("altrBalance").innerHTML=fmtCoins(balanceCents)+' <small>₵</small>';
 $("altrStake").max=String(Math.max(10,Math.min(10000000,Math.floor(balanceCents/100))));
 $("altrSpin").disabled=!ready||busy||stake()*100>balanceCents;
 $("altrSpinLabel").textContent=busy?"SPINNING":"SPIN";
 document.querySelectorAll("[data-stake]").forEach(b=>b.classList.toggle("active",Number(b.dataset.stake)===stake()));
 renderModel();
}
function drawVisual(){let t=Math.floor(Math.random()*TOTAL);for(const o of VISUAL){if(t<o.weight)return o;t-=o.weight;}return VISUAL[1];}
function makeReel(result){
 const track=$("altrReelTrack");track.replaceChildren();
 const win=result.type==="exp"?{type:"exp",label:"EXP"}:{type:"multiplier",value:Number(result.multiplier),label:fmtMultiplier(result.multiplier)+"x"};
 for(let i=0;i<81;i++){
  const o=i===WINNER?win:drawVisual(),item=document.createElement("div");item.className="altr-reel-item";
  if(o.type==="exp")item.classList.add("is-exp");
  if(o.type==="multiplier"){
   if(o.value<=1.5)item.classList.add("is-low");
   else if(o.value<=4)item.classList.add("is-mid");
   else if(o.value<=30)item.classList.add("is-high");
   else item.classList.add("is-epic");
  }
  const val=document.createElement("span");val.textContent=o.label||(o.type==="exp"?"EXP":fmtMultiplier(o.value)+"x");
  const cap=document.createElement("small");cap.textContent=o.type==="exp"?"+10 EXP":"MULTIPLIER";item.append(val,cap);track.append(item);
 }
 track.style.transform="translateX(0)";return track.children[WINNER];
}
function animate(winner){return new Promise((resolve,reject)=>{
 const viewport=$("altrReelWindow"),track=$("altrReelTrack"),center=winner.offsetLeft+winner.offsetWidth/2,target=viewport.clientWidth/2-center;
 const anim=track.animate([{transform:"translate3d(0,0,0)"},{transform:"translate3d("+target+"px,0,0)"}],{duration:5200,iterations:1,fill:"forwards",easing:"cubic-bezier(.12,.72,.18,1)"});
 anim.finished.then(()=>{track.style.transform="translate3d("+target+"px,0,0)";anim.cancel();resolve();}).catch(reject);
});}
async function refresh(){const s=await loadAltrState();balanceCents=Number(s.balanceCents)||0;totalExp=Number(s.totalExp)||0;ready=true;render();}
function showWinBanner(payoutCents,multiplier){
 const banner=$("altrWinBanner"),amount=$("altrWinAmount"),mult=$("altrWinMultiplier");
 if(!banner||!amount||!mult)return;
 if(winBannerTimer!==null)clearTimeout(winBannerTimer);
 if(winCountFrame!==null)cancelAnimationFrame(winCountFrame);
 banner.classList.remove("is-visible");
 banner.setAttribute("aria-hidden","false");
 amount.textContent="0,00 ₵";
 mult.textContent=fmtMultiplier(multiplier)+"x";
 requestAnimationFrame(()=>banner.classList.add("is-visible"));
 const start=performance.now(),duration=850,target=Number(payoutCents)||0;
 const tick=now=>{const t=Math.min(1,(now-start)/duration),eased=1-Math.pow(1-t,3);amount.textContent=fmtCoins(target*eased)+" ₵";if(t<1)winCountFrame=requestAnimationFrame(tick);else winCountFrame=null;};
 winCountFrame=requestAnimationFrame(tick);
 winBannerTimer=setTimeout(()=>{banner.classList.remove("is-visible");banner.setAttribute("aria-hidden","true");winBannerTimer=null;},1900);
}
async function spin(){
 if(!ready||busy)return;const amount=stake();
 if(amount*100>balanceCents){message("Недостаточно виртуальных монет для этой ставки.","error");return;}
 busy=true;message("РУЛЕТКА ВРАЩАЕТСЯ…");$("altrSpinStatus").textContent="SPINNING";render();
 try{
  const result=await playAltrOnServer(amount*100);
  balanceCents=Number(result.balanceCents)||0;totalExp=Number(result.totalExp)||0;
  const winner=makeReel(result);
  await animate(winner);
  winner.classList.add("is-winner");
  if(result.type==="exp"){message("EXP +10 · СТАВКА СГОРЕЛА","exp");$("altrSpinStatus").textContent="EXP +10";}
  else{message("ВЫПЛАТА "+fmtCoins(result.payoutCents)+" ₵ · "+fmtMultiplier(result.multiplier)+"x","win");$("altrSpinStatus").textContent=fmtMultiplier(result.multiplier)+"x";if(Number(result.payoutCents)>Number(result.stakeCents))showWinBanner(result.payoutCents,result.multiplier);}
  try{window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred(result.type==="exp"?"warning":"success");}catch{}
  render();
 }catch(e){stopAuto();message(e.message||"Не удалось завершить вращение.","error");$("altrSpinStatus").textContent="ERROR";try{await refresh();}catch{}}
 finally{busy=false;render();if(autoEnabled){if(stake()*100>balanceCents){stopAuto();message("АВТОСТАВКА ОСТАНОВЛЕНА · НЕДОСТАТОЧНО БАЛАНСА","error");}else{autoTimer=setTimeout(()=>{autoTimer=null;spin();},320);}}}
}
$("altrSpin").addEventListener("click",()=>{if(autoEnabled)stopAuto();spin();});
$("altrAuto").addEventListener("click",toggleAuto);
$("altrMinus").addEventListener("click",()=>{$("altrStake").value=String(Math.max(10,stake()-10));render();});
$("altrPlus").addEventListener("click",()=>{$("altrStake").value=String(Math.min(10000000,Math.floor(balanceCents/100),stake()+10));render();});
$("altrStake").addEventListener("input",render);$("altrStake").addEventListener("change",render);
document.querySelectorAll("[data-stake]").forEach(b=>b.addEventListener("click",()=>{$("altrStake").value=String(Math.min(10000000,Math.floor(balanceCents/100),Number(b.dataset.stake)));render();}));
const tg=window.Telegram?.WebApp;if(tg?.initData){tg.ready();tg.expand();}
preloadModels();
const savedModel=Number(localStorage.getItem("altr-selected-model"));if(Number.isInteger(savedModel)&&savedModel>0&&savedModel<=22)selectedModel=savedModel;
$("altrModelPicker").addEventListener("change",()=>{const p=progress(totalExp),choice=Number($("altrModelPicker").value);if(choice>=1&&choice<=p.level){selectedModel=choice;localStorage.setItem("altr-selected-model",String(choice));currentModel=0;renderModel();}});
refresh().then(()=>message("Выбери ставку и запусти рулетку.")).catch(e=>{ready=false;render();message(e.message||"Открой ALTR через Telegram Mini App.","error");$("altrSpinStatus").textContent="OFFLINE";});
document.addEventListener("visibilitychange",()=>{if(document.hidden&&autoEnabled)stopAuto();if(!document.hidden&&!busy)refresh().catch(()=>{});});
