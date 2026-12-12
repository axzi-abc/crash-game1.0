import { accountApi, hasTelegramAccount } from "./game-account.js?v=288";
import { initial, advance, pays, layoutFor, upgrade } from "../backend/src/frontier-rules.mjs?v=5";

const games = [
  {key:"frontier",title:"Wild West Gold",icons:"Кактус Шляпа Подкова Часы Мустанг Золото"},
  {key:"atlantis",title:"Atlantis",icons:"Коралл Жемчужина Конёк Трезубец Осьминог Корона"},
  {key:"nova",title:"Nova Rush",icons:"Планета Кристалл Батарея Робот Шлем Ракета"}
];
const theme = new URLSearchParams(location.search).get("game");
const {key,title,icons} = games.find(game => game.key === theme) ?? games[0];
const {cols,rows,middle,lines} = layoutFor(key);
const symbols = [...icons.split(" "), "WILD", "BONUS"];
const $ = id => document.getElementById(id);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const fmt = cents => (cents/100).toLocaleString("ru-RU",{maximumFractionDigits:2})+" ₵";
const live = hasTelegramAccount();
const endpoint = "/api/games/frontier/" + key;
const storageKey = "arcade.slots." + key;
const MAX_STAKE = 1e9;
let stake = 1000;
let state = initial(key);
let balance = 0;
let busy = false;
let ready = false;
let autoRunning = false;
let stopAutoRequested = false;
let local = {state,balance:1000000};
const opening = [
  0,2,4,1,3, 3,5,7,5,2, 1,4,6,2,0,
  5,0,3,4,1, 2,1,5,0,4
].slice(0,rows*cols);
const cells = [];
document.body.className = key;
const size = cols+" × "+rows;
$("fruitReels").style.setProperty("--cols",cols);
$("fruitReels").style.setProperty("--rows",rows);
$("fruitReels").setAttribute("aria-label","Игровое поле "+size);
document.querySelector(".machine-label span").textContent = size;
document.querySelector("#rules form b").textContent = "Правила · "+size;
$("payTitle").textContent = "Выплаты за "+Array.from({length:cols-2},(_,i)=>i+3).join(" / ")+" символов";
const paths = lines.slice(rows).map(line=>line.map(r=>r+1).join(""));
$("lineRules").textContent = "Ставка делится на "+lines.length+" линий. Горизонтальных — "+rows+
  ". Ломаные по номерам рядов слева направо — "+paths.join(", ")+
  ". Выигрывают от трёх одинаковых символов подряд слева. В бонусе выделены столбцы 2–4"+
  (rows === 3 ? " во всех рядах." : " в рядах 2–4.");
document.querySelector(".fruit-brand b").textContent = title;
document.title = title + " · ARCADE";

$("gameTitle").textContent = title;

document.querySelector(".fruit-brand span").textContent = live ? "ARCADE" : "ЛОКАЛЬНЫЙ БАЛАНС";
for (let col=0;col<cols;col++) {
  const reel = document.createElement("div");
  reel.className = "fruit-reel";
  for (let row=0;row<rows;row++) {
    const cell = document.createElement("div");
    cell.append(document.createElement("i"));
    if (middle.includes(row*cols+col)) cell.dataset.center = "";
    cell.setAttribute("role","img");
    cells[row*cols+col] = cell;
    reel.append(cell);
  }
  $("fruitReels").append(reel);
}
pays.forEach((values,index) => {
  const item = document.createElement("div");
  const model = document.createElement("i");
  model.dataset.symbol = index;
  model.title = symbols[index];
  item.append(model, values.slice(0,cols-2).map(n=>n+"×").join(" / "));
  $("payments").append(item);
});

function put(index, symbol, hit=false) {
  const cell = cells[index];
  cell.className = "fruit-cell" + (symbol<0 ? " lock" : symbol>=6 ? " special" : "") + (hit ? " hit" : "");
  const icon = cell.firstChild;
  icon.dataset.symbol = symbol < 0 ? 8 : symbol;
  icon.textContent = symbol < 0 ? "×"+(-symbol) : "";
  cell.setAttribute("aria-label", icon.textContent || symbols[symbol]);
}
function restore() {
  (state.grid || opening).forEach((symbol,i)=>put(i,symbol));
}
function update() {
  const lock = busy || !ready || !!state.left;
  $("fruitBalance").textContent = fmt(balance);
  $("fruitFreeSpins").textContent = state.left;
  $("series").textContent = state.left ? (state.total-state.left)+"/"+state.total : "—";
  $("fruitStakeInput").value = stake/100;
  $("fruitStakeInput").disabled = lock;
  $("fruitSpin").disabled = busy || (ready && !state.left && stake>balance);
  $("fruitSpin").textContent = busy ? "БАРАБАНЫ ВРАЩАЮТСЯ…" : !ready ? "ОБНОВИТЬ" : state.left ? "ПРОДОЛЖИТЬ БОНУС" : "КРУТИТЬ БАРАБАНЫ";
  $("fruitAutoStart").disabled = lock || stake>balance;
  $("fruitAutoStop").disabled = !autoRunning || stopAutoRequested;
  $("fruitAutoCount").disabled = lock;
  for (const button of document.querySelectorAll(".fruit-quick button,.fruit-stake-control button,[data-bonus-price]")) {
    button.disabled = lock || Number(button.dataset.bonusPrice || 0)>balance;
  }
}
async function request(action,amount) {
  const input = {action,amount,cols,version:state.version};
  if (!live) {
    try { local = JSON.parse(sessionStorage.getItem(storageKey)) || local; } catch {}
    if (!action) return local;
    const random = n => Math.floor(Math.random()*n);
    const result = advance(local.state,local.balance,input,random,key);
    local = {state:result.state,balance:result.balance};
    try { sessionStorage.setItem(storageKey,JSON.stringify(local)); } catch {}
    return result;
  }
  const controller = new AbortController();
  const timeout = setTimeout(()=>controller.abort(),12000);
  try {
    return await accountApi(endpoint,{signal:controller.signal,cache:"no-store",
      ...(action ? {method:"POST",body:JSON.stringify(input)} : {})});
  } finally { clearTimeout(timeout); }
}
function accept(result) {
  if (live && result.state.cols !== cols) throw new Error("Игра обновляется. Обновите поле.");
  state = upgrade(result.state,key);
  $("fruitReels").classList.toggle("bonus-on", state.left > 0);
  balance = result.balance;
  ready = true;
  update();
}
const speed = () => $("turbo").checked ? 0.5 : 1;

async function splash(finished=false) {
  const factor = speed();
  const overlay = $("fruitBonusOverlay");
  const heading = overlay.querySelector(".fruit-bonus-title");
  const small = heading.querySelector("small");
  heading.firstChild.textContent = finished ? "ИТОГ" : "БОНУС!";
  overlay.classList.add("is-visible");
  overlay.setAttribute("aria-hidden","false");
  if (!finished) {
    for(let i=0;i<8;i++){
      small.textContent = (9+i%4)+" ВРАЩЕНИЙ";
      await wait(65*factor);
    }
  }
  small.textContent = finished ? "+"+fmt(state.earned) : state.total+" ВРАЩЕНИЙ";
  await wait(1300*factor);
  overlay.classList.remove("is-visible");
  overlay.setAttribute("aria-hidden","true");
}
async function spinOne(free) {
  const factor = speed();
  const start = performance.now();
  $("fruitReels").classList.toggle("turbo",factor === 0.5);
  const rolling = cells.map((_,i)=>!state.locks[i]);
  cells.forEach((cell,i)=>{
    cell.className = rolling[i] ? "fruit-cell turn" : "fruit-cell lock";
  });
  const timer = setInterval(()=>{
    cells.forEach((cell,i)=>{
      if (rolling[i]) cell.firstChild.dataset.symbol = Math.floor(Math.random()*6);
    });
  },65*factor);
  try {
    const result = await request(free ? "free":"spin",stake);
    if (result.grid.length !== cells.length) throw new Error("Игра обновляется. Обновите поле.");
    for(let col=0;col<cols;col++){
      // Count the request toward the first reel without skipping later stops.
      const elapsed = col === 0 ? performance.now()-start : 0;
      await wait(Math.max(0,360*factor-elapsed));
      for(let row=0;row<rows;row++){
        const i = row*cols+col;
        rolling[i] = false;
        put(i,result.grid[i],result.wins.includes(i));
      }
    }
    clearInterval(timer);
    accept(result);
    $("fruitMessage").textContent = (free ? "БОНУС · " : "") + (result.payout ? "+"+fmt(result.payout) : "БЕЗ ВЫИГРЫША");
    if (!free && state.left) await splash();
    if (free && !state.left) {
      await wait(750*speed());
      await splash(true);
      restore();
      $("fruitMessage").textContent = "ИТОГ БОНУСА · +" + fmt(state.earned);
    }
  } finally { clearInterval(timer); }
}
async function run(count=0,price=0,auto=false) {
  if (busy) return;
  busy = true;
  autoRunning = auto;
  stopAutoRequested = false;
  update();
  try {
    if (!ready) {
      accept(await request());
      restore();
      $("fruitMessage").textContent = "3 BONUS · 9–12 ВРАЩЕНИЙ";
    }
    if (price) {
      accept(await request("buy",price));
      await splash();
    }
    let paid = 0;
    while(state.left || (paid<count && !stopAutoRequested)){
      if (state.left) {
        $("fruitMessage").textContent = "БОНУС · "+(state.total-state.left+1)+" / "+state.total+" · "+fmt(state.earned);
        await spinOne(true);
      } else {
        if(balance<stake) {
          $("fruitMessage").textContent = "НЕДОСТАТОЧНО МОНЕТ";
          break;
        }
        $("fruitMessage").textContent = auto ? "АВТО · "+(paid+1)+" / "+count : "ВРАЩЕНИЕ";
        await spinOne(false);
        paid++;
      }
      if(state.left || paid<count) await wait(750*speed());
    }
  } catch(error) {
    ready = false;
    try { accept(await request()); restore();
      $("fruitMessage").textContent = state.left ? "БОНУС СОХРАНЁН · ПРОДОЛЖИТЬ" : "ПОЛЕ И БАЛАНС СВЕРЕНЫ · "+error.message;
      return;
    } catch {}
    restore();
    $("fruitMessage").textContent = error.name==="AbortError" ? "Связь прервалась. Обновите игру." : error.message;
  } finally {
    busy = autoRunning = false;
    update();
  }
}
function spin() {
  return run(ready && !state.left ? 1 : 0);
}
function buyBonus(price) { return run(0,price); }
function runSpins(count) { return run(count,0,true); }
$("fruitSpin").addEventListener("click", spin);
$("fruitStakeInput").addEventListener("change", () => { stake = Math.max(1000, Math.min(MAX_STAKE, Math.floor(Number($("fruitStakeInput").value || 10) * 100))); update(); });
document.querySelectorAll("[data-bonus-price]").forEach(button => button.addEventListener("click", () => buyBonus(Number(button.dataset.bonusPrice))));
$("fruitAutoCount").addEventListener("input", () => { $("fruitAutoCountValue").textContent = $("fruitAutoCount").value + " ВРАЩЕНИЙ"; });
$("fruitAutoStart").addEventListener("click", () => runSpins(Number($("fruitAutoCount").value)));
$("fruitAutoStop").addEventListener("click", () => { if (autoRunning) { stopAutoRequested = true; update(); $("fruitMessage").textContent = "ОСТАНОВКА ПОСЛЕ ТЕКУЩЕГО БОНУСА…"; } });
$("fruitMinus").addEventListener("click", () => { stake = Math.max(1000, stake - 1000); update(); });
$("fruitPlus").addEventListener("click", () => { stake = Math.min(MAX_STAKE, stake + 1000); update(); });
document.querySelectorAll("[data-fruit-step]").forEach(button => {
  button.addEventListener("click", () => {
    stake = Math.max(1000, Math.min(MAX_STAKE, stake + Number(button.dataset.fruitStep)));
    update();
  });
});
$("fruitMax").addEventListener("click", () => {
  stake = Math.max(1000, Math.min(MAX_STAKE, Math.floor(balance / 100) * 100));
  update();
});


$("showRules").onclick = () => $("rules").showModal();
restore();
void run();

function pausePaidSeries(){ stopAutoRequested=true; }
window.addEventListener("pagehide",pausePaidSeries);
document.addEventListener("visibilitychange",()=>{if(document.hidden)pausePaidSeries()});
