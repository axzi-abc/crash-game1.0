import {accountApi,loadServerBalance} from "./game-account.js?v=287";
const $=id=>document.getElementById(id);
const fmt=c=>(Number(c||0)/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
import {names,net} from "../backend/src/catalog.mjs";
let allItems=[],nextCursor=null,filter="all",busy=false,requestVersion=0;
function renderHistory(){
 const list=$("historyList"),items=allItems;
 list.replaceChildren();$("historyCount").textContent=allItems.length+" игр";
 if(!items.length){const empty=document.createElement("div");empty.className="history-empty";empty.textContent=filter!=="all"?"В этой категории пока нет игр.":"Завершённых игр пока нет. Сыграй первый раунд!";list.append(empty);return;}
 items.forEach(item=>{
  const card=document.createElement("article");card.className="history-item";
  const left=document.createElement("div"),right=document.createElement("div"),meta=document.createElement("div");
  const title=document.createElement("div");title.className="history-game";title.textContent=names[item.game]||item.game.toUpperCase();
  const date=document.createElement("div");date.className="history-date";date.textContent=new Date(item.createdAt).toLocaleString("ru-RU",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"});
  left.append(title,date);const diff=net(item);
  right.className="history-amount "+(diff>0?"win":diff<0?"loss":"");
  right.textContent=(diff>0?"+":diff<0?"−":"")+fmt(Math.abs(diff))+" ₵";
  meta.className="history-meta";meta.textContent="Ставка "+fmt(item.stakeCents)+" ₵ · Выплата "+fmt(item.payoutCents)+" ₵ · "+Number(item.multiplier||0).toFixed(2)+"x";
  card.append(left,right,meta);list.append(card);
 });
}
async function loadHistory(reset=false){
 if(!reset&&(busy||!nextCursor))return;
 const version=++requestVersion;
 if(reset){allItems=[];nextCursor=null;$("historyList").textContent="Загрузка…";}
 busy=true;$("loadMore").disabled=true;
 try{
  const args=new URLSearchParams({limit:20,group:filter});
  if(nextCursor)args.set("cursor",nextCursor);
  const result=await accountApi("/api/history?"+args);
  if(version!==requestVersion)return;
  nextCursor=result.nextCursor;
  allItems.push(...result.items);renderHistory();$("loadMore").hidden=!nextCursor;
 }catch(e){if(version===requestVersion)$("historyList").textContent=e.message;}
 finally{if(version===requestVersion){busy=false;$("loadMore").disabled=false;}}
}
async function refresh(){
 try{const user=await accountApi("/api/me");const adminLink=$("adminBottomLink");if(adminLink)adminLink.hidden=!Boolean(user.isAdmin);$("accountBalance").textContent=fmt(user.balanceCents)+" ₵";$("cashBalance").textContent=fmt(user.cashBalanceCents);$("profileName").textContent=user.firstName||user.username||"Игрок ARCADE";$("profileUsername").textContent=user.username?"@"+user.username:"Telegram ID · "+user.id;$("profileAvatar").textContent=(user.firstName||user.username||"A").trim().charAt(0).toUpperCase();await loadHistory(true);}
 catch(e){$("accountBalance").textContent="Нет соединения";$("historyList").textContent=e.message;}
}
document.querySelectorAll("[data-filter]").forEach(b=>b.addEventListener("click",()=>{filter=b.dataset.filter;document.querySelectorAll("[data-filter]").forEach(x=>x.classList.toggle("active",x===b));loadHistory(true);}));
$("loadMore").addEventListener("click",()=>{loadHistory(false);});
if(!window.Telegram?.WebApp?.initData){$("historyList").textContent="Открой личный кабинет через Telegram, чтобы загрузить профиль и историю."; $("accountBalance").textContent="— ₵";}
else{window.Telegram.WebApp.ready();window.Telegram.WebApp.expand();refresh();}
