import { accountApi } from "./game-account.js?v=287";
const $=id=>document.getElementById(id);
const symbols={sakura:{icon:"🌸",name:"桜"},fan:{icon:"扇",name:"Веер",kanji:true},koi:{icon:"鯉",name:"Кои",kanji:true},temari:{icon:"毬",name:"Тэмари",kanji:true},crane:{icon:"鶴",name:"Журавль",kanji:true},mask:{icon:"狐",name:"Маска",kanji:true},torii:{icon:"⛩️",name:"Тории"},bonus:{icon:"福",name:"Бонус",kanji:true}};
let balance=0,stake=1000,freeSpins=0,busy=false,buying=false,autoRunning=false,stopRequested=false;
const fmt=n=>(Number(n||0)/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function cellNode(id){const d=document.createElement("div");d.className="sakura-cell";d.dataset.symbol=id;const s=document.createElement("span");s.className="sakura-symbol"+(symbols[id]?.kanji?" kanji":"");s.textContent=symbols[id]?.icon||"🌸";s.title=symbols[id]?.name||id;d.append(s);return d}
function render(grid,fall=false){const root=$("sakuraBoard");root.replaceChildren();grid.forEach(row=>row.forEach(id=>{const cell=cellNode(id);if(fall)cell.classList.add("falling");root.append(cell)}))}
function update(){ $("sakuraBalance").textContent=fmt(balance)+" ₵";$("sakuraStake").value=(stake/100).toString();$("sakuraStake").max=Math.max(10,Math.floor(balance/100));$("sakuraFreeSpins").textContent=String(freeSpins);$("sakuraSpin").textContent=busy?"СИМВОЛЫ ПАДАЮТ…":freeSpins>0?"БОНУСНЫЙ КАСКАД · "+freeSpins:"ЗАПУСТИТЬ КАСКАД";$("sakuraSpin").disabled=busy||buying||(!freeSpins&&stake>balance);$("sakuraAutoStart").disabled=busy||buying||(!freeSpins&&stake>balance);$("sakuraAutoStop").disabled=!autoRunning;$("sakuraAutoCount").disabled=busy||buying;$("sakuraAutoValue").textContent=$("sakuraAutoCount").value+" ИГР";$("sakuraAutoStart").textContent=autoRunning?"АВТОИГРА ИДЁТ…":"ЗАПУСТИТЬ АВТОИГРУ";$("sakuraMinus").disabled=busy||stake<=1000;$("sakuraPlus").disabled=busy||stake>=1000000000;$("sakuraMax").disabled=busy||balance<1000;document.querySelectorAll("[data-price]").forEach(b=>b.disabled=busy||buying||freeSpins>0||balance<Number(b.dataset.price))}
async function refresh(){const me=await accountApi("/api/me");balance=Number(me.balanceCents||0);freeSpins=Number(me.sakuraFreeSpins||0);update()}
function markWinning(cells){const root=$("sakuraBoard");cells.forEach(index=>root.children[index]?.classList.add("winning"))}

async function animateCascade(nextGrid,cleared){
 const root=$("sakuraBoard"),old=[...root.children],gone=new Set(cleared),gap=parseFloat(getComputedStyle(root).rowGap)||5;
 const pitch=(old[0]?.getBoundingClientRect().height||42)+gap,items=[],placed=Array.from({length:6},()=>Array(6).fill(null));
 let longest=0,latestDelay=0;
 root.replaceChildren();
 for(let c=0;c<6;c++){
  const survivors=[];
  for(let r=5;r>=0;r--){const index=r*6+c;if(!gone.has(index))survivors.push({node:old[index],from:r});}
  const fresh=6-survivors.length;
  survivors.forEach((item,i)=>{
   const to=5-i,node=item.node, distance=item.from-to;
   node.classList.remove("winning","evaporating");
   node.style.gridRow=String(to+1);node.style.gridColumn=String(c+1);
   node.style.transition="none";node.style.transform=`translate3d(0,${distance*pitch}px,0)`;
   node.style.opacity="1";node.classList.add("rolling");
   node.dataset.travel=String(distance);node.dataset.delay="0";
   longest=Math.max(longest,Math.min(2350,1180+distance*210));items.push(node);placed[to][c]=node;
  });
  for(let r=0;r<fresh;r++){
   const node=cellNode(nextGrid[r][c]),delay=r*78+c*18,distance=r+1;
   node.style.gridRow=String(r+1);node.style.gridColumn=String(c+1);
   node.style.transition="none";node.style.transform=`translate3d(0,${-distance*pitch}px,0) scale(.96)`;node.style.opacity=".2";
   node.dataset.travel=String(distance);node.dataset.delay=String(delay);
   latestDelay=Math.max(latestDelay,delay);longest=Math.max(longest,760+distance*145);
   node.classList.add("rolling","entering");items.push(node);placed[r][c]=node;
  }
 }
 placed.forEach(row=>row.forEach(node=>root.append(node)));
 void root.offsetHeight;
 requestAnimationFrame(()=>items.forEach(node=>{
  const distance=Number(node.dataset.travel||1),delay=Number(node.dataset.delay||0);
  const duration=Math.min(2350,1180+distance*210);
  node.style.transition=`transform ${duration}ms cubic-bezier(.22,.68,.18,1) ${delay}ms, opacity ${Math.min(820,duration*.72)}ms cubic-bezier(.2,.7,.25,1) ${delay}ms`;
  node.style.transform="translate3d(0,0,0) scale(1)";node.style.opacity="1";
 }));
 await wait(longest+latestDelay+180);
 items.forEach(node=>{node.classList.remove("rolling","entering");node.style.transition="";node.style.transform="";node.style.opacity="";delete node.dataset.travel;delete node.dataset.delay});
}
async function reveal(result){
 render(result.initialGrid);
 let total=0;
 for(const step of result.steps||[]){
  const indices=step.cleared||[];
  const cells=$("sakuraBoard").children;
  indices.forEach(i=>cells[i]?.classList.add("evaporating"));
  $("sakuraCascadeLabel").textContent="КАСКАД "+step.cascade;
  $("sakuraCascades").textContent=String(step.cascade);
  $("sakuraWinAmount").textContent=fmt(step.payoutCents)+" ₵";
  $("sakuraMessage").textContent="🌸 "+step.groups.reduce((n,g)=>n+g.count,0)+" СИМВОЛОВ ИСПАРЯЮТСЯ";
  await wait(2300);
  await animateCascade(step.grid,indices);
  total+=Number(step.payoutCents||0);
  await wait(645);
 }
 balance=Number(result.balanceCents||0);freeSpins=Number(result.freeSpins||0);update();
 $("sakuraWinAmount").textContent=fmt(result.payoutCents)+" ₵";
 $("sakuraCascades").textContent=String(result.cascades||0);
 $("sakuraMessage").textContent=result.payoutCents>0?"ВЫИГРЫШ +"+fmt(result.payoutCents)+" ₵":"ЦЕПОЧЕК НЕТ · ПОПРОБУЙ ЕЩЁ РАЗ";
 $("sakuraMessage").classList.toggle("is-win",Number(result.payoutCents)>0);
 $("sakuraCascadeLabel").textContent=result.cascades?"ЦЕПОЧКА ЗАВЕРШЕНА":"ПОЛЕ ЗАПОЛНЕНО";
 if(result.awardedFreeSpins>0) await showBonus();
 return result;
}
async function showBonus(){const o=$("sakuraBonusOverlay");o.classList.add("show");await wait(2200);o.classList.remove("show");await wait(420)}
async function showBonusResult(sum,played){const o=$("sakuraBonusResultOverlay");$("sakuraBonusResultAmount").textContent=fmt(sum)+" ₵";$("sakuraBonusResultSpins").textContent=played+" ИЗ 5 БОНУСНЫХ ИГР";$("sakuraBonusResultCaption").textContent=sum>0?"НАГРАДА ЗА ЦЕПОЧКУ HANAMI":"СЕРИЯ ЗАВЕРШЕНА";o.classList.add("show");await wait(4200);o.classList.remove("show");await wait(450)}
async function spinOnce(){const result=await accountApi("/api/games/sakura-slots/spin",{method:"POST",body:JSON.stringify({stakeCents:stake,expectedFree:freeSpins})});return reveal(result)}
async function playSeries(target=null){
  const resuming=freeSpins>0;

 if(busy)return;busy=true;autoRunning=target!==null;stopRequested=false;update();
 try{await refresh()}catch(e){$("sakuraMessage").textContent=e.message||"Не удалось загрузить баланс";busy=false;autoRunning=false;update();return}
 const paidTarget=target===null?(resuming || freeSpins>0?0:1):target;let paidDone=0;
 const bonusRun=async()=>{let sum=0,played=0;while(freeSpins>0){$("sakuraMessage").textContent="HANAMI BONUS · ОСТАЛОСЬ "+freeSpins;await wait(700);const r=await spinOnce();sum+=Number(r.payoutCents||0);played++}await showBonusResult(sum,played)};
 try{
  if(freeSpins>0)await bonusRun();
  while(paidDone<paidTarget){if(autoRunning&&stopRequested)break;if(stake>balance){$("sakuraMessage").textContent="АВТОИГРА ОСТАНОВЛЕНА · НЕДОСТАТОЧНО МОНЕТ";break}if(paidDone>0)await wait(645);if(stopRequested || document.hidden)break;const r=await spinOnce();paidDone++;if(r.awardedFreeSpins>0)await bonusRun()}
  if(autoRunning&&stopRequested)$("sakuraMessage").textContent="АВТОИГРА ОСТАНОВЛЕНА · "+paidDone+" / "+paidTarget;
  else if(autoRunning&&paidDone===paidTarget)$("sakuraMessage").textContent="АВТОИГРА ЗАВЕРШЕНА · "+paidDone+" ИГР";
 }catch(e){$("sakuraMessage").textContent=e.message||"Ошибка запуска"}
 finally{busy=false;autoRunning=false;stopRequested=false;update()}
}
async function buyBonus(price){if(busy||buying||freeSpins>0)return;buying=true;update();try{const r=await accountApi("/api/games/sakura-slots/buy-bonus",{method:"POST",body:JSON.stringify({priceCents:price})});balance=Number(r.balanceCents||0);freeSpins=Number(r.freeSpins||0);$("sakuraMessage").textContent="HANAMI BONUS АКТИВИРОВАН · 5 КАСКАДОВ";}catch(e){$("sakuraMessage").textContent=e.message||"Не удалось купить бонус";await refresh().catch(()=>{});buying=false;update();return}await showBonus();buying=false;update();await playSeries(null)}
$("sakuraSpin").addEventListener("click",()=>playSeries(null));
$("sakuraStake").addEventListener("change",()=>{stake=Math.max(1000,Math.min(1000000000,Math.floor(Number($("sakuraStake").value||10)*100)));update()});
$("sakuraMinus").addEventListener("click",()=>{stake=Math.max(1000,stake-1000);update()});$("sakuraPlus").addEventListener("click",()=>{stake=Math.min(1000000000,stake+1000);update()});
document.querySelectorAll("[data-step]").forEach(b=>b.addEventListener("click",()=>{stake=Math.max(1000,Math.min(1000000000,stake+Number(b.dataset.step)));update()}));
$("sakuraMax").addEventListener("click",()=>{stake=Math.max(1000,Math.min(1000000000,Math.floor(balance/100)*100));update()});
document.querySelectorAll("[data-price]").forEach(b=>b.addEventListener("click",()=>buyBonus(Number(b.dataset.price))));
$("sakuraAutoCount").addEventListener("input",()=>{$("sakuraAutoValue").textContent=$("sakuraAutoCount").value+" ИГР"});
$("sakuraAutoStart").addEventListener("click",()=>playSeries(Number($("sakuraAutoCount").value)));
$("sakuraAutoStop").addEventListener("click",()=>{if(autoRunning){stopRequested=true;$("sakuraMessage").textContent="ОСТАНОВКА ПОСЛЕ ТЕКУЩЕГО КАСКАДА…"}});
render(Array.from({length:6},(_,r)=>Array.from({length:6},(_,c)=>Object.keys(symbols)[(r*3+c)%6])));refresh().then(()=>{if(freeSpins>0)playSeries(null)}).catch(e=>$("sakuraMessage").textContent=e.message||"Не удалось загрузить аккаунт");
window.addEventListener("focus",()=>{if(!busy)refresh().catch(()=>{})});document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!busy)refresh().catch(()=>{})});

function pausePaidSeries(){ stopRequested=true; }
window.addEventListener("pagehide",pausePaidSeries);
document.addEventListener("visibilitychange",()=>{if(document.hidden)pausePaidSeries()});
