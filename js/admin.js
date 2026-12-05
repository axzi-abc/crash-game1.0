import {accountApi} from "./game-account.js";
const $=id=>document.getElementById(id);
const fmt=c=>(Number(c||0)/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
let searchTimer;
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
async function boot(){
 if(!window.Telegram?.WebApp?.initData){$("adminDenied").hidden=false;return;}
 window.Telegram.WebApp.ready();window.Telegram.WebApp.expand();
 try{
  const me=await accountApi("/api/me");if(!me.isAdmin)throw new Error("forbidden");
  $("adminApp").hidden=false;
  const stats=await accountApi("/api/admin/overview");
  $("usersTotal").textContent=stats.users;$("gamesTotal").textContent=stats.games;$("ledgerTotal").textContent=stats.ledgerEntries;
  await Promise.all([searchUsers(""),loadLedger()]);
 }catch{$("adminDenied").hidden=false;}
}
async function searchUsers(q){
 try{
  const data=await accountApi("/api/admin/users?q="+encodeURIComponent(q));
  const root=$("usersList");root.replaceChildren();
  if(!data.items.length){root.append(el("div","empty","Игроки не найдены"));return;}
  data.items.forEach(u=>{
   const card=el("div","user-card"),title=el("div");
   title.append(el("b","",u.firstName||u.username||"Игрок"),el("small","","@"+(u.username||"—")+" · ID "+u.telegramId));
   const pills=el("div","wallet-pills");
   pills.append(el("span","","VIRTUAL "+fmt(u.virtualBalanceCents)+" ₵"),el("span","","CASH "+fmt(u.cashBalanceCents)+" ед."));
   const choose=el("button","","Выбрать");choose.type="button";choose.addEventListener("click",()=>{$("targetId").value=u.telegramId;$("wallet").focus();});
   card.append(title,pills,choose);root.append(card);
  });
 }catch(e){$("usersList").textContent=e.message;}
}
async function loadLedger(){
 const root=$("ledgerList");
 try{
  const data=await accountApi("/api/admin/ledger");root.replaceChildren();
  if(!data.items.length){root.append(el("div","empty","Операций пока нет"));return;}
  data.items.forEach(item=>{
   const row=el("div","ledger-item"),left=el("div");
   const amount=el("b",item.amountCents>0?"":"loss",(item.amountCents>0?"+":"−")+fmt(Math.abs(item.amountCents))+(item.wallet==="virtual"?" ₵":" CASH"));
   left.append(amount,el("small","",item.wallet.toUpperCase()+" · ID "+item.telegramId+" · "+item.reason));
   row.append(left,el("small","",new Date(item.createdAt).toLocaleString("ru-RU")));root.append(row);
  });
 }catch(e){root.textContent=e.message;}
}
$("userSearch").addEventListener("input",()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>searchUsers($("userSearch").value.trim()),250);});
$("adjustForm").addEventListener("submit",async e=>{
 e.preventDefault();
 const amount=Math.round(Number($("amount").value)*100),signed=$("direction").value==="debit"?-amount:amount;
 $("adjustStatus").textContent="Обрабатываем операцию…";
 try{
  const result=await accountApi("/api/admin/balances/adjust",{method:"POST",body:JSON.stringify({telegramId:$("targetId").value.trim(),wallet:$("wallet").value,amountCents:signed,reason:$("reason").value.trim()})});
  $("adjustStatus").textContent="Готово. Новый баланс: "+fmt(result.balanceCents)+($("wallet").value==="virtual"?" ₵":" ед.");
  $("amount").value="";$("reason").value="";
  await Promise.all([searchUsers($("userSearch").value.trim()),loadLedger()]);
 }catch(err){$("adjustStatus").textContent=err.message;}
});
boot();