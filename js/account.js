import {accountApi,loadServerBalance} from "./game-account.js";
const $=id=>document.getElementById(id);
const fmt=c=>(Number(c||0)/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
const names={frontier:"Wild West Gold",atlantis:"Atlantis",nova:"Nova Rush",doors:"DOORS",towers:"TOWERS",crash:"CRASH",roulette:"РУЛЕТКА",dice:"КУБИК",plinko:"ПЛИНКО",slots:"GEM SLOTS",fruit_slots:"FRUIT SLOTS",sakura_slots:"SAKURA SPIN"};
let allItems=[],limit=20,filter="all",busy=false;
function renderHistory(){
 const list=$("historyList"),items=filter==="all"?allItems:allItems.filter(x=>x.game===filter);
 list.replaceChildren();$("historyCount").textContent=allItems.length+" игр";
 if(!items.length){const empty=document.createElement("div");empty.className="history-empty";empty.textContent=allItems.length?"В этой категории пока нет игр.":"Завершённых игр пока нет. Сыграй первый раунд!";list.append(empty);return;}
 items.forEach(item=>{
  const card=document.createElement("article");card.className="history-item";
  const left=document.createElement("div"),right=document.createElement("div"),meta=document.createElement("div");
  const title=document.createElement("div");title.className="history-game";title.textContent=names[item.game]||item.game.toUpperCase();
  const date=document.createElement("div");date.className="history-date";date.textContent=new Date(item.createdAt).toLocaleString("ru-RU",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"});
  left.append(title,date);right.className="history-amount "+(item.outcome==="win"?"win":"loss");right.textContent=(item.outcome==="win"?"+":"−")+fmt(item.outcome==="win"?Math.max(0,item.payoutCents-item.stakeCents):item.stakeCents)+" ₵";
  meta.className="history-meta";meta.textContent="Ставка "+fmt(item.stakeCents)+" ₵ · Выплата "+fmt(item.payoutCents)+" ₵ · "+Number(item.multiplier||0).toFixed(2)+"x";
  card.append(left,right,meta);list.append(card);
 });
}
async function loadHistory(reset=false){
 if(busy)return;busy=true;$("loadMore").disabled=true;
 try{if(reset){limit=20;allItems=[];}
  const result=await accountApi("/api/history?limit="+limit);allItems=result.items;renderHistory();$("loadMore").hidden=allItems.length<limit;
 }catch(e){$("historyList").textContent=e.message;}
 finally{busy=false;$("loadMore").disabled=false;}
}
async function refresh(){
 try{const user=await accountApi("/api/me");const adminLink=$("adminBottomLink");if(adminLink)adminLink.hidden=!Boolean(user.isAdmin);$("accountBalance").textContent=fmt(user.balanceCents)+" ₵";$("cashBalance").textContent=fmt(user.cashBalanceCents);$("profileName").textContent=user.firstName||user.username||"Игрок ARCADE";$("profileUsername").textContent=user.username?"@"+user.username:"Telegram ID · "+user.id;$("profileAvatar").textContent=(user.firstName||user.username||"A").trim().charAt(0).toUpperCase();await loadHistory(true);}
 catch(e){$("accountBalance").textContent="Нет соединения";$("historyList").textContent=e.message;}
}
document.querySelectorAll("[data-filter]").forEach(b=>b.addEventListener("click",()=>{filter=b.dataset.filter;document.querySelectorAll("[data-filter]").forEach(x=>x.classList.toggle("active",x===b));renderHistory();}));
$("loadMore").addEventListener("click",()=>{limit=Math.min(50,limit+20);loadHistory(false);});
if(!window.Telegram?.WebApp?.initData){$("historyList").textContent="Открой личный кабинет через Telegram, чтобы загрузить профиль и историю."; $("accountBalance").textContent="— ₵";}
else{window.Telegram.WebApp.ready();window.Telegram.WebApp.expand();refresh();}
