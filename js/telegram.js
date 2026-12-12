const API_BASE="https://devoted-embrace-production-fe555d84.up.railway.app";
const tg=window.Telegram?.WebApp;
const money=c=>(Number(c||0)/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
async function syncBalance(){
 const header=document.getElementById("headerBalance"),drawer=document.getElementById("drawerBalance");
 if(!tg?.initData){if(header)header.textContent="—";if(drawer)drawer.textContent="— ₵";return;}
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
 try{const response=await fetch(API_BASE+"/api/me",{signal:controller.signal,cache:"no-store",headers:{"X-Telegram-Init-Data":tg.initData}});const data=await response.json();if(!response.ok)throw new Error(data.error||"API error");const value=money(data.balanceCents);const adminLink=document.getElementById("adminMenuLink");if(adminLink)adminLink.hidden=!data.isAdmin;if(header)header.textContent=value;if(drawer)drawer.textContent=value+" ₵";document.querySelectorAll("[data-current-balance]").forEach(el=>el.textContent=value+" ₵");}
 catch(error){if(header)header.textContent="—";if(drawer)drawer.textContent="— ₵";console.warn("ARCADE balance sync:",error.message);}finally{clearTimeout(timeout)}
}
if(tg?.initData){tg.ready();tg.expand();}
syncBalance();document.addEventListener("visibilitychange",()=>{if(!document.hidden)syncBalance();});