import {accountApi} from "./game-account.js?v=288";
const $=id=>document.getElementById(id);
const fmt=c=>(Number(c||0)/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
let searchTimer;
let isOwner=false;
let delegatedAdminIds=new Set();
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
async function boot(){
 if(!window.Telegram?.WebApp?.initData){$("adminDenied").hidden=false;return;}
 window.Telegram.WebApp.ready();window.Telegram.WebApp.expand();
 try{
  const me=await accountApi("/api/me");if(!me.isAdmin)throw new Error("forbidden");
  isOwner=Boolean(me.isOwner);
  $("adminApp").hidden=false;
  if(isOwner){$("adminAccessSection").hidden=false;await loadAdminAccess();}
  const stats=await accountApi("/api/admin/overview");
  $("usersTotal").textContent=stats.users;$("gamesTotal").textContent=stats.games;$("ledgerTotal").textContent=stats.ledgerEntries;
  await Promise.all([searchUsers(""),loadLedger()]);
 }catch{$("adminDenied").hidden=false;}
}
let searchVersion=0, adjusting=false;
async function searchUsers(q){
 const version=++searchVersion;
 try{
  const data=await accountApi("/api/admin/users?q="+encodeURIComponent(q));
  if(version!==searchVersion)return;
  const root=$("usersList");root.replaceChildren();
  if(!data.items.length){root.append(el("div","empty","Игроки не найдены"));return;}
  data.items.forEach(u=>{
   const card=el("div","user-card"),title=el("div");
   title.append(el("b","",u.firstName||u.username||"Игрок"),el("small","","@"+(u.username||"—")+" · ID "+u.telegramId));
   const pills=el("div","wallet-pills");
   pills.append(el("span","","VIRTUAL "+fmt(u.virtualBalanceCents)+" ₵"),el("span","","CASH "+fmt(u.cashBalanceCents)+" ед."));
   const choose=el("button","","Выбрать");choose.type="button";choose.addEventListener("click",()=>{if(adjusting)return;$("targetId").value=u.telegramId;$("wallet").focus();});
   card.append(title,pills,choose);
   if(isOwner){
    const access=el("button","admin-grant",delegatedAdminIds.has(u.telegramId)?"АДМИН":"Выдать доступ");
    access.type="button";access.disabled=delegatedAdminIds.has(u.telegramId)||u.telegramId===String(window.Telegram?.WebApp?.initDataUnsafe?.user?.id||"");
    if(!access.disabled)access.addEventListener("click",()=>grantAdminAccess(u));
    card.append(access);
   }
   root.append(card);
  });
 }catch(e){if(version===searchVersion)$("usersList").textContent=e.message;}
}
async function loadAdminAccess(){
 const root=$("adminAccessList");
 try{
  const data=await accountApi("/api/admin/access");
  delegatedAdminIds=new Set(data.items.map(item=>item.telegramId));
  root.replaceChildren();
  if(!data.items.length){root.append(el("div","empty","Дополнительных администраторов пока нет"));return;}
  data.items.forEach(item=>{
   const card=el("div","user-card"),title=el("div");
   title.append(el("b","",item.firstName||item.username||"Игрок"),el("small","","@"+(item.username||"—")+" · ID "+item.telegramId));
   const revoke=el("button","admin-revoke","Отозвать");revoke.type="button";
   revoke.addEventListener("click",()=>revokeAdminAccess(item));
   card.append(title,revoke);root.append(card);
  });
 }catch(error){root.textContent=error.message;}
}
async function grantAdminAccess(user){
 const status=$("adminAccessStatus");
 if(!isOwner)return;
 if(!window.confirm("Выдать пользователю "+(user.firstName||user.username||user.telegramId)+" доступ к админке?"))return;
 status.textContent="Выдаём доступ…";
 try{
  await accountApi("/api/admin/access",{method:"POST",body:JSON.stringify({telegramId:user.telegramId})});
  status.textContent="Доступ администратора выдан.";
  await Promise.all([loadAdminAccess(),searchUsers($("userSearch").value.trim())]);
 }catch(error){status.textContent=error.message;}
}
async function revokeAdminAccess(user){
 const status=$("adminAccessStatus");
 if(!isOwner)return;
 if(!window.confirm("Отозвать доступ администратора у пользователя "+user.telegramId+"?"))return;
 status.textContent="Отзываем доступ…";
 try{
  await accountApi("/api/admin/access/"+encodeURIComponent(user.telegramId),{method:"DELETE"});
  status.textContent="Доступ отозван.";
  await Promise.all([loadAdminAccess(),searchUsers($("userSearch").value.trim())]);
 }catch(error){status.textContent=error.message;}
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
$("userSearch").addEventListener("input",()=>{searchVersion++;$("usersList").replaceChildren();clearTimeout(searchTimer);searchTimer=setTimeout(()=>searchUsers($("userSearch").value.trim()),250);});
$("adjustForm").addEventListener("submit",async e=>{
 e.preventDefault();
 if(adjusting)return;
 const form=e.currentTarget, wallet=$("wallet").value, telegramId=$("targetId").value.trim();
 const amount=Math.round(Number($("amount").value)*100), amountCents=$("direction").value==="debit"?-amount:amount;
 const payload={telegramId,wallet,amountCents,reason:$("reason").value.trim()};
 const key="arcade.adjust."+window.Telegram.WebApp.initDataUnsafe.user.id;
 if(!confirm("ID "+telegramId+" · "+wallet+" · "+(amountCents>0?"+":"")+fmt(amountCents)+"\n"+payload.reason))return;
 adjusting=true;
 const controls=Array.from(form.elements).filter(c=>!c.disabled);
 controls.forEach(c=>c.disabled=true);
 $("adjustStatus").textContent="Обрабатываем операцию…";
 try{
  const pending=JSON.parse(sessionStorage.getItem(key)||"null");
  const fingerprint=JSON.stringify(payload);
  const operationId=pending?.fingerprint===fingerprint?pending.operationId:crypto.randomUUID();
  sessionStorage.setItem(key,JSON.stringify({fingerprint,operationId}));
  const result=await accountApi("/api/admin/balances/adjust",{method:"POST",body:JSON.stringify({...payload,operationId})});
  sessionStorage.removeItem(key);
  $("adjustStatus").textContent="ID "+telegramId+" · Баланс после операции "+fmt(result.balanceCents)+(wallet==="virtual"?" ₵":" ед.");
  $("amount").value="";$("reason").value="";
  await Promise.all([searchUsers($("userSearch").value.trim()),loadLedger()]);
 }catch(err){$("adjustStatus").textContent=err.message+" · Проверьте журнал перед повтором";}
 finally{controls.forEach(c=>c.disabled=false);adjusting=false;}
});
boot();