let accountModule=null;
async function getAccountModule(){if(!accountModule)accountModule=await import("./game-account.js");return accountModule;}
const $=id=>document.getElementById(id);
const fmt=n=>(Number(n||0)/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let balance=0,ready=false,busy=false,choice="heads";
const minStake=10,maxStake=10000000;
function stake(){return Math.max(minStake,Math.min(maxStake,Math.floor(Number($("coinStake").value)||minStake)));}
function render(){
 $("coinBalance").textContent=fmt(balance)+" ₵";
 $("coinStake").max=String(Math.max(minStake,Math.floor(balance/100)));
 $("coinLaunch").disabled=!ready||busy||stake()*100>balance;
 $("coinLaunch").classList.toggle("is-busy",busy);
 $("coinLaunch").querySelector("span").textContent=busy?"МОНЕТА В ПОЛЁТЕ…":"ПОДБРОСИТЬ МОНЕТУ";
 $("coinStake").disabled=busy;
 ["coinMinus","coinPlus","coinMax"].forEach(id=>$(id).disabled=busy);
 document.querySelectorAll("[data-add],.coin-choice").forEach(el=>el.disabled=busy);
}
async function refresh(){const api=await getAccountModule();balance=await api.loadServerBalance();if(balance===null)throw new Error("Открой игру через Telegram Mini App.");ready=true;render();}
function setChoice(next){if(busy)return;choice=next;document.querySelectorAll(".coin-choice").forEach(b=>b.classList.toggle("selected",b.dataset.choice===choice));$("coinResult").textContent="ТВОЙ ПРОГНОЗ: "+(choice==="heads"?"ОРЁЛ":"РЕШКА");}
async function flip(){
 if(!ready||busy||stake()*100>balance)return;
 busy=true;render();
 const arena=$("coinArena"),coin=$("coin3d"),target=$("coinSwipeTarget");
 const amount=stake()*100;
 arena.classList.remove("is-win","is-loss","is-flipping");
 target.classList.remove("show-result");
 coin.style.transition="none";
 coin.style.transform="";
 void coin.offsetWidth;
 coin.style.transition="";
 $("coinStatus").textContent="IN THE AIR";
 $("coinResult").textContent="МОНЕТА В ВОЗДУХЕ…";
 $("coinMessage").textContent="Подбрасываем…";
 let animationDone=false;
 const animationTimer=wait(2400).then(()=>{animationDone=true;});
 try{
  coin.style.setProperty("--final-face",choice==="heads"?"0deg":"180deg");
  arena.classList.add("is-flipping");
  const api=getAccountModule().then(module=>module.playCoinFlipOnServer(amount,choice));
  const result=await api;
  coin.style.setProperty("--final-face",result.side==="heads"?"0deg":"180deg");
  if(!animationDone)await animationTimer;
  arena.classList.remove("is-flipping");
  arena.classList.add(result.win?"is-win":"is-loss");
  target.classList.add("show-result");
  coin.style.transform="rotateX(72deg) rotateY("+(result.side==="heads"?"0":"180")+"deg)";
  $("coinStatus").textContent=result.win?"PERFECT CALL":"NEXT TIME";
  $("coinResult").textContent=result.side==="heads"?"ОРЁЛ":"РЕШКА";
  $("coinMessage").textContent=result.win?"ПОБЕДА · ВЫПЛАТА "+fmt(result.payoutCents)+" ₵ · +"+fmt(result.payoutCents-result.stakeCents)+" ₵":"НЕ УГАДАЛ · −"+fmt(result.stakeCents)+" ₵";
  balance=Number(result.balanceCents)||0;
  try{window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred(result.win?"success":"error");}catch{}
 }catch(e){
  if(!animationDone)await animationTimer;
  arena.classList.remove("is-flipping");
  coin.style.transform="";
  $("coinStatus").textContent="FLIP FAILED";
  $("coinMessage").textContent=e.message||"Не удалось подбросить монету.";
  try{await refresh()}catch{}
 }finally{busy=false;render();}
}
$("coinLaunch").addEventListener("click",flip);
document.querySelectorAll(".coin-choice").forEach(b=>b.addEventListener("click",()=>setChoice(b.dataset.choice)));
$("coinMinus").addEventListener("click",()=>{$("coinStake").value=String(Math.max(minStake,stake()-10));render();});
$("coinPlus").addEventListener("click",()=>{$("coinStake").value=String(Math.min(maxStake,Math.floor(balance/100),stake()+10));render();});
document.querySelectorAll("[data-add]").forEach(b=>b.addEventListener("click",()=>{$("coinStake").value=String(Math.max(minStake,Math.min(maxStake,Math.floor(balance/100),stake()+Number(b.dataset.add))));render();}));
$("coinMax").addEventListener("click",()=>{$("coinStake").value=String(Math.max(minStake,Math.min(maxStake,Math.floor(balance/100))));render();});
$("coinStake").addEventListener("input",render);$("coinStake").addEventListener("change",render);
render();refresh().then(()=>{$("coinMessage").textContent="Выбери сторону и нажми «Подбросить монету».";$("coinResult").textContent="ТВОЙ ПРОГНОЗ: ОРЁЛ";}).catch(e=>{$("coinMessage").textContent=e.message||"Не удалось загрузить баланс";});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!busy)refresh().catch(()=>{});});
