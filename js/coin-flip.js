let accountModule=null;
async function getAccountModule(){if(!accountModule)accountModule=await import("./game-account.js?v=4");return accountModule;}
const $=id=>document.getElementById(id);
const fmt=n=>(Number(n||0)/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let balance=0,ready=false,busy=false,choice="heads";
const minStake=10,maxStake=10000000;
const reducedMotion=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches||false;
const FLIP_DURATION=reducedMotion?1900:3200;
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
async function refresh(){
 const api=await getAccountModule();
 balance=await api.loadServerBalance();
 if(balance===null)throw new Error("Открой игру через Telegram Mini App.");
 ready=true;
 render();
}
function setChoice(next){
 if(busy)return;
 choice=next;
 document.querySelectorAll(".coin-choice").forEach(button=>button.classList.toggle("selected",button.dataset.choice===choice));
 $("coinResult").textContent="ТВОЙ ПРОГНОЗ: "+(choice==="heads"?"ОРЁЛ":"РЕШКА");
}
function createTossAnimation(coin){
 const frames=[
  {offset:0,transform:"translate3d(0,0,0) rotateY(0deg) rotateX(0deg) rotateZ(0deg) scale(1)",easing:"cubic-bezier(.18,.72,.24,1)"},
  {offset:.10,transform:"translate3d(-5px,-54px,22px) rotateY(340deg) rotateX(13deg) rotateZ(-8deg) scale(1.08)",easing:"cubic-bezier(.2,.7,.25,1)"},
  {offset:.25,transform:"translate3d(7px,-139px,46px) rotateY(980deg) rotateX(-15deg) rotateZ(12deg) scale(1.16)",easing:"cubic-bezier(.22,.74,.2,1)"},
  {offset:.43,transform:"translate3d(-4px,-166px,54px) rotateY(1780deg) rotateX(12deg) rotateZ(-9deg) scale(1.19)",easing:"cubic-bezier(.2,.8,.2,1)"},
  {offset:.60,transform:"translate3d(5px,-123px,40px) rotateY(2520deg) rotateX(-10deg) rotateZ(7deg) scale(1.15)",easing:"cubic-bezier(.2,.8,.2,1)"},
  {offset:.76,transform:"translate3d(-2px,-62px,20px) rotateY(3100deg) rotateX(7deg) rotateZ(-4deg) scale(1.08)",easing:"cubic-bezier(.2,.8,.2,1)"},
  {offset:.88,transform:"translate3d(1px,-18px,5px) rotateY(3380deg) rotateX(-3deg) rotateZ(2deg) scale(1.025)",easing:"cubic-bezier(.22,.78,.2,1)"},
  {offset:.96,transform:"translate3d(0,-3px,0) rotateY(3480deg) rotateX(1deg) rotateZ(-1deg) scale(1.008)",easing:"cubic-bezier(.22,.78,.2,1)"},
  {offset:1,transform:"translate3d(0,0,0) rotateY(3500deg) rotateX(0deg) rotateZ(0deg) scale(1)"}
 ];
 if(typeof coin.animate==="function"){
  return coin.animate(frames,{duration:FLIP_DURATION,fill:"forwards",easing:"linear"});
 }
 return null;
}
async function flip(){
 if(!ready||busy)return;
 const selectedStake=stake(),amount=selectedStake*100;
 if(amount>balance){$("coinMessage").textContent="Недостаточно виртуальных монет для этой ставки.";return;}
 busy=true;render();
 const arena=$("coinArena"),coin=$("coin3d"),target=$("coinSwipeTarget");
 arena.classList.remove("is-win","is-loss","is-heads-result","is-tails-result","is-flipping","use-waapi");
 target.classList.remove("show-result");
 coin.style.transition="none";
 coin.style.transform="rotateY(0deg)";
 void coin.offsetWidth;
 $("coinStatus").textContent="IN THE AIR";
 $("coinResult").textContent="МОНЕТА В ВОЗДУХЕ…";
 $("coinMessage").textContent="Подбрасываем…";
 let toss=null,settle=null,requestSettled=false;
 try{
  if(typeof coin.animate==="function")arena.classList.add("use-waapi");
  arena.classList.add("is-flipping");
  toss=createTossAnimation(coin);
  const request=getAccountModule().then(api=>api.playCoinFlipOnServer(amount,choice));
  request.then(()=>{requestSettled=true;},()=>{requestSettled=true;});
  if(toss)toss.finished.then(()=>{
   if(!requestSettled){
    $("coinStatus").textContent="CONFIRMING RESULT";
    $("coinMessage").textContent="Монета остановилась. Получаем подтверждение сервера…";
   }
  }).catch(()=>{});
  const result=await request;
  if(!result||!["heads","tails"].includes(result.side)||typeof result.win!=="boolean"||!Number.isSafeInteger(Number(result.balanceCents))){
   throw new Error("Сервер вернул неполный результат. Проверь баланс и историю перед повторной ставкой.");
  }
  if(toss)await toss.finished;
  else await wait(FLIP_DURATION);
  const finalRotation=3600+(result.side==="heads"?0:180);
  if(toss){
   toss.cancel();
   coin.style.transform="rotateY(3500deg)";
   void coin.offsetWidth;
   settle=coin.animate(
    [{transform:"rotateY(3500deg)"},{transform:"rotateY("+finalRotation+"deg)"}],
    {duration:reducedMotion?220:520,easing:"cubic-bezier(.16,.76,.2,1)",fill:"forwards"}
   );
   await settle.finished;
   settle.cancel();
  }else{
   coin.style.transform="rotateY("+finalRotation+"deg)";
  }
  coin.style.transition="none";
  coin.style.transform="rotateY("+finalRotation+"deg)";
  arena.classList.remove("is-flipping");
  arena.classList.add(result.win?"is-win":"is-loss",result.side==="heads"?"is-heads-result":"is-tails-result");
  target.classList.add("show-result");
  $("coinStatus").textContent=result.win?"PERFECT CALL":"NEXT TIME";
  $("coinResult").textContent=result.side==="heads"?"ОРЁЛ":"РЕШКА";
  $("coinMessage").textContent=result.win
   ?"ПОБЕДА · ВЫПЛАТА "+fmt(result.payoutCents)+" ₵ · +"+fmt(result.payoutCents-result.stakeCents)+" ₵"
   :"НЕ УГАДАЛ · −"+fmt(result.stakeCents)+" ₵";
  balance=Number(result.balanceCents);
  try{window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred(result.win?"success":"error");}catch{}
 }catch(error){
  if(toss){
   try{await toss.finished;}catch{}
   toss.cancel();
  }else{
   await wait(FLIP_DURATION);
  }
  if(settle){try{settle.cancel();}catch{}}
  arena.classList.remove("is-flipping","is-win","is-loss","is-heads-result","is-tails-result");
  coin.style.transition="none";
  coin.style.transform="rotateY(0deg)";
  $("coinStatus").textContent="RESULT UNAVAILABLE";
  $("coinResult").textContent="НЕТ ПОДТВЕРЖДЕНИЯ";
  const message=error?.message||"Не удалось получить результат от сервера.";
  $("coinMessage").textContent=message+" Не повторяй ставку, пока не проверишь баланс и историю.";
  try{await refresh();}catch{}
 }finally{
  arena.classList.remove("use-waapi");
  busy=false;
  render();
 }
}
$("coinLaunch").addEventListener("click",flip);
document.querySelectorAll(".coin-choice").forEach(button=>button.addEventListener("click",()=>setChoice(button.dataset.choice)));
$("coinMinus").addEventListener("click",()=>{$("coinStake").value=String(Math.max(minStake,stake()-10));render();});
$("coinPlus").addEventListener("click",()=>{$("coinStake").value=String(Math.min(maxStake,Math.floor(balance/100),stake()+10));render();});
document.querySelectorAll("[data-add]").forEach(button=>button.addEventListener("click",()=>{
 $("coinStake").value=String(Math.max(minStake,Math.min(maxStake,Math.floor(balance/100),stake()+Number(button.dataset.add))));
 render();
}));
$("coinMax").addEventListener("click",()=>{$("coinStake").value=String(Math.max(minStake,Math.min(maxStake,Math.floor(balance/100))));render();});
$("coinStake").addEventListener("input",render);
$("coinStake").addEventListener("change",render);
render();
refresh().then(()=>{
 $("coinMessage").textContent="Выбери сторону и нажми «Подбросить монету».";
 $("coinResult").textContent="ТВОЙ ПРОГНОЗ: ОРЁЛ";
}).catch(error=>{
 ready=false;
 render();
 $("coinMessage").textContent=error?.message||"Не удалось загрузить игровой баланс.";
});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!busy)refresh().catch(()=>{});});
