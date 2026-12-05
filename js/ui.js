import {Phase} from "./engine.js";
import {formatCoins,payoutCents} from "./math.js";
const el=id=>document.getElementById(id);
export class GameUI{
 constructor(engine){
  this.engine=engine;this.betInput=el("betInput");
  el("riderActiveImage")?.addEventListener("error",()=>el("riderActiveImage")?.classList.add("asset-missing"),{once:true});
  el("riderCrashImage")?.addEventListener("error",()=>{el("riderCrashImage")?.classList.add("asset-missing");el("riderActiveImage")?.classList.add("is-visible");},{once:true});
  this.initSceneAtmosphere();
  ["countdown","tick","start","crash","bet","cashout","balance-reset","balance","pending"].forEach(t=>engine.addEventListener(t,e=>this.render(t,e.detail)));
  engine.addEventListener("error",e=>{el("playButtonSub").textContent=e.detail.message;});
  this.bind();this.render("init",engine.snapshot());
 }

 initSceneAtmosphere(){
  const scene=el("crashScene");
  if(!scene||scene.querySelector(".snow-canvas"))return;
  const canvas=document.createElement("canvas");
  canvas.className="snow-canvas";canvas.setAttribute("aria-hidden","true");
  scene.insertBefore(canvas,scene.querySelector(".scene-vignette"));
  const ctx=canvas.getContext("2d",{alpha:true});if(!ctx)return;
  let width=0,height=0,raf=0,last=0;
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const flakes=Array.from({length:64},()=>({x:Math.random(),y:Math.random(),r:.45+Math.random()*1.7,v:.12+Math.random()*.42,drift:(Math.random()-.5)*.11,a:.22+Math.random()*.55,phase:Math.random()*6.28}));
  const resize=()=>{const rect=scene.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2);width=rect.width;height=rect.height;canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);canvas.style.width=width+"px";canvas.style.height=height+"px";ctx.setTransform(dpr,0,0,dpr,0,0);};
  resize();new ResizeObserver(resize).observe(scene);
  const draw=time=>{
   if(!width||!height)return;const dt=Math.min(40,time-last||16)/16;last=time;ctx.clearRect(0,0,width,height);
   for(const f of flakes){if(!reduced){f.y+=f.v*dt/height*13;f.x+=f.drift*dt/width*8+Math.sin(time*.00045+f.phase)*.0007;}if(f.y>1.03){f.y=-.03;f.x=Math.random();}if(f.x>1.02)f.x=-.02;if(f.x<-.02)f.x=1.02;ctx.beginPath();ctx.fillStyle="rgba(245,248,255,"+f.a+")";ctx.arc(f.x*width,f.y*height,f.r,0,Math.PI*2);ctx.fill();}
   if(!reduced){const wind=Math.sin(time*.00115)*3.2;ctx.save();ctx.globalCompositeOperation="screen";ctx.lineCap="round";for(let i=0;i<5;i++){const x=width*(.585+i*.019),y=height*(.315+i*.027);ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(x+wind*.22,y+height*.035,x+wind*.9+4,y+height*.09,x+wind+8,y+height*(.145+i*.009));ctx.strokeStyle="rgba(255,218,206,"+(.12+i*.018)+")";ctx.lineWidth=1+(i%2)*.45;ctx.stroke();}ctx.restore();raf=requestAnimationFrame(draw);}
  };
  draw(0);if(!reduced)raf=requestAnimationFrame(draw);
  this.sceneAnimationCleanup=()=>cancelAnimationFrame(raf);
 }

 bind(){
  el("minusBet").addEventListener("click",()=>this.changeBet(-1000));
  el("plusBet").addEventListener("click",()=>this.changeBet(1000));
  el("maxBet").addEventListener("click",()=>{this.betInput.value=Math.floor(this.engine.balance/100);this.render("input",this.engine.snapshot());});
  document.querySelectorAll("[data-add]").forEach(b=>b.addEventListener("click",()=>this.changeBet(Number(b.dataset.add)*100)));
  this.betInput.addEventListener("change",()=>{this.betInput.value=this.normalizedBet();this.render("input",this.engine.snapshot());});
  el("playButton").addEventListener("click",()=>{
   if(this.engine.phase===Phase.RUNNING)this.engine.cashOut();
   else this.engine.placeBet(this.normalizedBet()*100,Math.max(0,this.engine.deadline-performance.now()));
  });
  el("soundToggle").addEventListener("click",()=>el("soundToggle").classList.toggle("active"));
 }
 normalizedBet(){const n=Math.floor(Number(this.betInput.value)||10);return Math.max(10,Math.min(n,Math.floor(this.engine.balance/100)));}
 changeBet(delta){const current=Math.max(10,Number(this.betInput.value)||10);this.betInput.value=Math.max(10,Math.min(current+delta/100,Math.floor(this.engine.balance/100)));this.render("input",this.engine.snapshot());}
 render(type,s){
  el("balance").innerHTML=formatCoins(s.balance)+' <small>₵</small>';
  el("roundId").textContent="РАУНД #"+String(s.round).padStart(3,"0");
  const running=s.phase===Phase.RUNNING,crashed=s.phase===Phase.CRASHED,bet=s.bet,pill=el("statusPill");
  el("crashScene")?.closest(".arena")?.classList.toggle("is-crashed",crashed);
  el("riderActiveImage")?.classList.toggle("is-visible",!crashed);
  el("riderCrashImage")?.classList.toggle("is-visible",crashed);
  pill.className="status-pill"+(running?" running":crashed?" crashed":"");
  pill.innerHTML='<i></i> '+(running?"РАУНД ИДЁТ":crashed?"КРАШ":"ПОДГОТОВКА");
  el("multiplier").innerHTML=(s.multiplier||1).toFixed(2)+'<span>x</span>';
  el("multiplier").classList.toggle("busted",crashed);
  const button=el("playButton"),title=el("playButtonTitle"),sub=el("playButtonSub");
  if(running){
   if(bet&&!bet.cashedOut){
    button.disabled=!!s.pending;button.classList.add("cashout");
    title.textContent=s.pending?"ОБРАБОТКА…":"ЗАБРАТЬ "+formatCoins(payoutCents(bet.stake,s.multiplier))+" ₵";
    sub.textContent="Нажмите, чтобы зафиксировать выигрыш";
   }else{
    button.disabled=true;button.classList.remove("cashout");
    title.textContent=bet?.cashedOut?"ВЫИГРЫШ ЗАФИКСИРОВАН":"РАУНД УЖЕ ИДЁТ";
    sub.textContent=bet?.cashedOut?"Ожидайте следующий раунд":"Войти можно только до старта";
   }
   el("cashoutAmount").textContent=bet&&!bet.cashedOut?formatCoins(payoutCents(bet.stake,s.multiplier))+" ₵":bet?.cashedOut?formatCoins(bet.payout)+" ₵":"—";
   el("cashoutHint").textContent=bet?.cashedOut?"Выплата зачислена на баланс":bet?"Сумма растёт вместе с множителем":"Ставки в этом раунде нет";
   el("arenaMessage").textContent="РАУНД В ПРОЦЕССЕ · ЗАБЕРИТЕ ВЫИГРЫШ ВОВРЕМЯ";
   el("countdownText").textContent="Множитель растёт";el("countdownValue").textContent="LIVE";
   el("countdownBar").style.width="100%";el("countdownBar").parentElement.classList.add("active");
   this.drawCurve(s.multiplier,false);
  }else if(crashed){
   button.disabled=true;button.classList.remove("cashout");title.textContent="РАУНД ЗАВЕРШЁН";sub.textContent="Следующий раунд скоро";
   el("cashoutAmount").textContent=bet?.cashedOut?formatCoins(bet.payout)+" ₵":"0.00 ₵";
   el("cashoutHint").textContent=bet?.cashedOut?"Выплата зачислена на баланс":"Ставка потеряна";
   el("arenaMessage").textContent=bet&&!bet.cashedOut?"ВАША СТАВКА СГОРЕЛА":"КРАШ";
   el("countdownText").textContent="Подготовка следующего раунда";el("countdownValue").textContent="—";
   el("countdownBar").style.width="0%";el("countdownBar").parentElement.classList.remove("active");
   this.drawCurve(s.multiplier,true);
  }else{
   button.disabled=!!bet||!!s.pending||!s.accountReady||s.balance<1000;button.classList.remove("cashout");
   title.textContent=s.pending?"ОБРАБОТКА…":!s.accountReady?"ПОДКЛЮЧЕНИЕ…":bet?"ВЫ УЖЕ В РАУНДЕ":s.balance<1000?"НЕДОСТАТОЧНО МОНЕТ":"УЧАСТВОВАТЬ";
   sub.textContent=bet?"Ставка принята · ждём старт":"Сделайте ставку до начала раунда";
   el("cashoutAmount").textContent=bet?formatCoins(bet.stake)+" ₵":"—";
   el("cashoutHint").textContent=bet?"Ставка принята":"Войдите в раунд, чтобы играть";
   el("arenaMessage").textContent=bet?"СТАВКА ПРИНЯТА · ПРИГОТОВЬТЕСЬ":"СЛЕДУЮЩИЙ РАУНД СКОРО";
   const left=Math.max(0,s.deadline-performance.now()),pct=Math.max(0,Math.min(100,(1-left/7000)*100));
   el("countdownText").textContent="Новый раунд через "+(left/1000).toFixed(1)+" сек";
   el("countdownValue").textContent=(left/1000).toFixed(1);el("countdownBar").style.width=pct+"%";
   el("countdownBar").parentElement.classList.add("active");this.drawCurve(1,false);
  }
  el("betSummary").textContent=formatCoins((Number(this.betInput.value)||10)*100)+" ₵";
  el("potentialWin").textContent=running&&bet&&!bet.cashedOut?formatCoins(payoutCents(bet.stake,s.multiplier))+" ₵":formatCoins((Number(this.betInput.value)||10)*100)+" ₵";
  this.betInput.max=Math.floor(s.balance/100);
  if(type==="crash"||type==="init"||type==="balance-reset")this.renderHistory(s.history||[]);
 }
 drawCurve(multiplier,busted){
  const canvas=el("crashCurve"),scene=el("crashScene");if(!canvas||!scene)return;
  const ctx=canvas.getContext("2d");if(!ctx)return;
  const box=scene.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2),w=box.width,h=box.height;
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  // Keep the familiar Crash curve: exponential rise tied to the live multiplier.
  const progress=Math.max(.035,Math.min(1,Math.log(Math.max(1,multiplier))/Math.log(8)));
  const endX=w*(.12+.78*progress),endY=h*(.84-.68*progress),startX=w*.08,startY=h*.88;
  ctx.save();ctx.beginPath();ctx.moveTo(startX,startY);ctx.bezierCurveTo(w*.38,startY,w*.42,endY+h*.12,endX,endY);
  ctx.lineWidth=4;ctx.lineCap="round";ctx.lineJoin="round";ctx.shadowColor=busted?"#ff6b9b":"#ffcf91";ctx.shadowBlur=15;ctx.strokeStyle=busted?"#ff789d":"#ffe0a6";ctx.stroke();
  ctx.lineTo(endX,h);ctx.lineTo(startX,h);ctx.closePath();const fill=ctx.createLinearGradient(0,endY,0,h);fill.addColorStop(0,busted?"#ff729b55":"#ffd58c48");fill.addColorStop(1,"#b999ff00");ctx.fillStyle=fill;ctx.fill();ctx.restore();
  // Small stylized snowboarder at the leading end of the line.
  ctx.save();ctx.translate(endX,endY);ctx.rotate(-.27);ctx.lineCap="round";ctx.lineJoin="round";
  ctx.strokeStyle="#24172e";ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(-14,19);ctx.lineTo(13,20);ctx.stroke();
  ctx.strokeStyle="#f3d9d3";ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(0,5);ctx.lineTo(-7,15);ctx.moveTo(1,7);ctx.lineTo(11,14);ctx.stroke();
  ctx.fillStyle="#ff75ad";ctx.beginPath();ctx.ellipse(0,2,7,10,-.3,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#f3c6b8";ctx.beginPath();ctx.arc(2,-11,6,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#d995d8";ctx.beginPath();ctx.arc(1,-13,7,Math.PI,Math.PI*2);ctx.fill();
  // Hair strands stream behind the rider and flutter subtly with time.
  const wind=Math.sin(performance.now()/210)*2.1;ctx.strokeStyle="#f5c2a8";ctx.lineWidth=1.5;for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(-3,-8+i*2);ctx.quadraticCurveTo(-11-wind,-7+i*3,-15-wind,-2+i*4);ctx.stroke();}
  ctx.restore();
 }

 renderHistory(history){
  const host=el("history");host.innerHTML="";
  if(!history.length){host.innerHTML='<span class="history-empty">Пока нет завершённых раундов</span>';return;}
  history.forEach(item=>{const chip=document.createElement("span");chip.className="history-chip"+(item.multiplier<2?" low":"");chip.textContent=item.multiplier.toFixed(2)+"x";chip.title="Раунд #"+item.round;host.append(chip);});
 }
}
