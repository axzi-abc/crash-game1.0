import {runCoinPhysics} from "./coin-flip-physics.js?v=2";
let accountModule=null;
async function getAccountModule(){if(!accountModule)accountModule=await import("./game-account.js?v=287");return accountModule;}
const $=id=>document.getElementById(id);
const fmt=n=>(Number(n||0)/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
const reducedMotion=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches||false;
const FLIP_DURATION=reducedMotion?1900:3500,minStake=10,maxStake=10000000;
let balance=0,ready=false,busy=false,choice="heads";
const money=n=>new Intl.NumberFormat("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2}).format(n/100);
function stake(){return Math.max(minStake,Math.min(maxStake,Math.floor(Number($("coinStake").value)||minStake)));}
function render(){
 $("coinBalance").textContent=fmt(balance)+" ₵";$("coinStake").max=String(Math.max(minStake,Math.floor(balance/100)));
 $("coinLaunch").disabled=!ready||busy||stake()*100>balance;$("coinLaunch").classList.toggle("is-busy",busy);
 $("coinLaunch").querySelector("span").textContent=busy?"МОНЕТА В ПОЛЁТЕ…":"ПОДБРОСИТЬ МОНЕТУ";$("coinStake").disabled=busy;
 ["coinMinus","coinPlus","coinMax"].forEach(id=>$(id).disabled=busy);document.querySelectorAll("[data-add],.coin-choice").forEach(el=>el.disabled=busy);
}
async function refresh(){const api=await getAccountModule();balance=await api.loadServerBalance();if(balance===null)throw new Error("Открой игру через Telegram Mini App.");ready=true;render();}
function setChoice(next){if(busy)return;choice=next;document.querySelectorAll(".coin-choice").forEach(b=>b.classList.toggle("selected",b.dataset.choice===choice));$("coinResult").textContent="ТВОЙ ПРОГНОЗ: "+(choice==="heads"?"ОРЁЛ":"РЕШКА");}
function buildCoinModel(){
 const coin=$("coin3d");if(coin.dataset.modelBuilt==="1")return;const faceEl=coin.querySelector(".coin-face"),radius=(faceEl?.offsetWidth||150)/2-.5;
 const rim=document.createElement("div");rim.className="coin-rim";rim.setAttribute("aria-hidden","true");
 for(let i=0;i<72;i++){const segment=document.createElement("i");segment.className="coin-rim-segment";segment.style.transform=`translate(-50%,-50%) rotateZ(${i*5}deg) translateY(-${radius}px) rotateX(90deg)`;rim.append(segment);}
 coin.prepend(rim);coin.dataset.modelBuilt="1";
}
function animateNumber(element,from,to,duration=1250){
 const start=performance.now(),delta=to-from;
 return new Promise(resolve=>{function tick(now){const p=Math.min(1,(now-start)/duration),eased=1-Math.pow(1-p,4);element.textContent=money(from+delta*eased)+" ₵";if(p<1)requestAnimationFrame(tick);else{element.textContent=money(to)+" ₵";resolve();}}requestAnimationFrame(tick);});
}
function celebrate(){
 const arena=$("coinArena"),layer=$("coinConfetti");layer.replaceChildren();const colors=["#e9c77f","#f4e3b5","#b99be8","#8e6bc8","#ffffff"];
 for(let i=0;i<56;i++){const p=document.createElement("i");p.className="coin-confetti-piece";p.style.left=(7+Math.random()*86)+"%";p.style.setProperty("--fall-x",(Math.random()*190-95)+"px");p.style.setProperty("--spin",(Math.random()*900-450)+"deg");p.style.setProperty("--delay",(Math.random()*.5)+"s");p.style.setProperty("--duration",(1.3+Math.random()*1.1)+"s");p.style.background=colors[i%colors.length];layer.append(p);}
 arena.classList.add("celebrate");setTimeout(()=>{arena.classList.remove("celebrate");layer.replaceChildren();},3200);
}
function showWin(result){
 const panel=$("coinWin"),payout=Number(result.payoutCents)||0;panel.hidden=false;panel.classList.remove("is-visible");
 $("coinWinTitle").textContent=result.win?"ПОБЕДА!":"РАУНД ЗАВЕРШЁН";
 $("coinWinCaption").textContent=result.win?"ВЫПЛАТА ЗАЧИСЛЕНА НА БАЛАНС":"В ЭТОТ РАЗ НЕ ПОВЕЗЛО";
 $("coinWinAmount").textContent="0,00 ₵";$("coinWinDelta").textContent=result.win?"+"+money(payout-Number(result.stakeCents))+" ₵":"−"+money(result.stakeCents)+" ₵";
 requestAnimationFrame(()=>panel.classList.add("is-visible"));if(result.win){celebrate();animateNumber($("coinWinAmount"),0,payout);}
}
async function flip(){
 if(!ready||busy)return;const chosen=stake(),amount=chosen*100;
 if(amount>balance){$("coinMessage").textContent="Недостаточно виртуальных монет для этой ставки.";return;}
 busy=true;render();const arena=$("coinArena"),coin=$("coin3d"),target=$("coinSwipeTarget");
 arena.classList.remove("is-win","is-loss","is-heads-result","is-tails-result","celebrate");
 $("coinWin").hidden=true;$("coinWin").classList.remove("is-visible");$("coinConfetti").replaceChildren();
 coin.style.transform="translate3d(0,0,0) rotateX(0deg) rotateY(0deg) rotateZ(0deg)";target.classList.remove("show-result");
 $("coinStatus").textContent="IN THE AIR";$("coinResult").textContent="МОНЕТА В ВОЗДУХЕ…";$("coinMessage").textContent="Монета подброшена. Ожидаем серверный результат…";
 try{
  arena.classList.add("is-flipping");
  const request=getAccountModule().then(api=>api.playCoinFlipOnServer(amount,choice));
  const result=await runCoinPhysics(coin,{resultPromise:request,duration:FLIP_DURATION,reducedMotion});
  if(typeof result.win!=="boolean"||!Number.isSafeInteger(Number(result.balanceCents))||!Number.isSafeInteger(Number(result.stakeCents))||!Number.isSafeInteger(Number(result.payoutCents)))throw new Error("Сервер вернул неполные данные ставки. Проверь историю игры и баланс.");
  arena.classList.remove("is-flipping");arena.classList.add(result.win?"is-win":"is-loss",result.side==="heads"?"is-heads-result":"is-tails-result");
  target.classList.add("show-result");$("coinStatus").textContent=result.win?"WIN CONFIRMED":"RESULT CONFIRMED";$("coinResult").textContent=result.side==="heads"?"ОРЁЛ":"РЕШКА";
  balance=Number(result.balanceCents);render();showWin(result);
  $("coinMessage").textContent=result.win?"ВЫПЛАТА "+money(result.payoutCents)+" ₵ · ЧИСТЫЙ ВЫИГРЫШ +"+money(Number(result.payoutCents)-Number(result.stakeCents))+" ₵":"СТАВКА "+money(result.stakeCents)+" ₵ СПИСАНА";
  try{window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred(result.win?"success":"error");}catch{}
 }catch(error){
  arena.classList.remove("is-flipping","is-win","is-loss","is-heads-result","is-tails-result");coin.style.transform="translate3d(0,0,0) rotateX(0deg)";
  $("coinStatus").textContent="RESULT UNAVAILABLE";$("coinResult").textContent="НЕТ ПОДТВЕРЖДЕНИЯ";
  $("coinMessage").textContent=(error?.message||"Не удалось получить ответ сервера.")+" Проверь баланс и историю перед повторной ставкой.";
  try{await refresh();}catch{}
 }finally{busy=false;render();}
}
buildCoinModel();$("coinLaunch").addEventListener("click",flip);
document.querySelectorAll(".coin-choice").forEach(b=>b.addEventListener("click",()=>setChoice(b.dataset.choice)));
$("coinMinus").addEventListener("click",()=>{$("coinStake").value=String(Math.max(minStake,stake()-10));render();});
$("coinPlus").addEventListener("click",()=>{$("coinStake").value=String(Math.min(maxStake,Math.floor(balance/100),stake()+10));render();});
document.querySelectorAll("[data-add]").forEach(b=>b.addEventListener("click",()=>{$("coinStake").value=String(Math.max(minStake,Math.min(maxStake,Math.floor(balance/100),stake()+Number(b.dataset.add))));render();}));
$("coinMax").addEventListener("click",()=>{$("coinStake").value=String(Math.max(minStake,Math.min(maxStake,Math.floor(balance/100))));render();});
$("coinStake").addEventListener("input",render);$("coinStake").addEventListener("change",render);render();
refresh().then(()=>{$("coinMessage").textContent="Баланс синхронизирован. Выбери сторону и сделай бросок.";$("coinResult").textContent="ВЫБЕРИ СТОРОНУ";}).catch(error=>{$("coinMessage").textContent=error?.message||"Не удалось загрузить баланс.";});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!busy)refresh().catch(()=>{});});
