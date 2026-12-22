import {bindTargets} from "./crash-controls.js?v=288";
import {Phase} from "./engine.js?v=288";
import {formatCoins,payoutCents} from "./math.js";
const el=id=>document.getElementById(id);
export class GameUI{
 constructor(engine){
  this.engine=engine;bindTargets(engine);window.addEventListener("pagehide",engine.pauseAuto);this.betInput=el("betInput");this.crashSequenceRound=null;this.crashStartedAt=0;this.crashFallTimer=0;this.crashPhotoTimer=0;this.autoBetProcessing=false;this.autoBetRetryAt=0;
  el("riderActiveImage")?.addEventListener("error",()=>el("riderActiveImage")?.classList.add("asset-missing"),{once:true});
  el("riderCrashImage")?.addEventListener("error",()=>{el("riderCrashImage")?.classList.add("asset-missing");el("riderActiveImage")?.classList.add("is-visible");},{once:true});
  this.initSceneAtmosphere();this.animateCrashCurve();
  ["countdown","tick","start","crash","bet","cashout","balance-reset","balance","pending"].forEach(t=>engine.addEventListener(t,e=>this.render(t,e.detail)));
  engine.addEventListener("error",e=>{el("playButtonSub").textContent=e.detail.message;});
  this.autoRoundPlaced=-1;this.bind();this.render("init",engine.snapshot());
 }

 initSceneAtmosphere(){
  const scene=el("crashScene");
  if(!scene||scene.querySelector(".snow-canvas"))return;
  const canvas=document.createElement("canvas");
  canvas.className="snow-canvas";canvas.setAttribute("aria-hidden","true");
  scene.insertBefore(canvas,scene.querySelector(".scene-vignette"));
  let ctx=null;try{ctx=canvas.getContext("2d",{alpha:true});}catch{}if(!ctx)return;
  let width=0,height=0,raf=0,last=0;
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const lite=(navigator.hardwareConcurrency>0&&navigator.hardwareConcurrency<=4)||
    (navigator.deviceMemory>0&&navigator.deviceMemory<=3);
  const flakes=Array.from({length:lite?32:64},()=>({x:Math.random(),y:Math.random(),r:.45+Math.random()*1.7,v:.12+Math.random()*.42,drift:(Math.random()-.5)*.11,a:.22+Math.random()*.55,phase:Math.random()*6.28}));
  function paint(time, dt){
   ctx.clearRect(0,0,width,height);
   for(const f of flakes){
    if(!reduced){f.y+=f.v*dt/height*13;f.x+=f.drift*dt/width*8+Math.sin(time*.00045+f.phase)*.0007;}
    if(f.y>1.03){f.y=-.03;f.x=Math.random();}
    if(f.x>1.02)f.x=-.02;
    if(f.x<-.02)f.x=1.02;
    ctx.beginPath();ctx.fillStyle="rgba(245,248,255,"+f.a+")";ctx.arc(f.x*width,f.y*height,f.r,0,Math.PI*2);ctx.fill();
   }
   if(!reduced){
    const wind=Math.sin(time*.00115)*3.2;
    ctx.save();ctx.globalCompositeOperation="screen";ctx.lineCap="round";
    for(let i=0;i<(lite?3:5);i++){
     const x=width*(.585+i*.019),y=height*(.315+i*.027);
     ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(x+wind*.22,y+height*.035,x+wind*.9+4,y+height*.09,x+wind+8,y+height*(.145+i*.009));
     ctx.strokeStyle="rgba(255,218,206,"+(.12+i*.018)+")";ctx.lineWidth=1+(i%2)*.45;ctx.stroke();
    }
    ctx.restore();
   }
  }
  function queue(){
   if(!raf&&!reduced&&!document.hidden&&width&&height)raf=requestAnimationFrame(draw);
  }
  function draw(time){
   raf=0;
   if(document.hidden||!width||!height)return;
   if(!lite||!last||time-last>=31){
    const dt=Math.min(40,time-last||16)/16;
    last=time;paint(time,dt);
   }
   queue();
  }
  let scale=0;
  const resize=()=>{
   const rect=scene.getBoundingClientRect();
   const dpr=Math.min(window.devicePixelRatio||1,lite?1:2);
   if(rect.width===width&&rect.height===height&&scale===dpr)return;
   width=rect.width;height=rect.height;scale=dpr;
   canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
   canvas.style.width=width+"px";canvas.style.height=height+"px";ctx.setTransform(dpr,0,0,dpr,0,0);
   if(!document.hidden&&width&&height)paint(performance.now(),0);
   queue();
  };
  const visibility=()=>{
   if(raf)cancelAnimationFrame(raf);
   raf=0;last=0;
   if(!document.hidden&&width&&height){
    paint(performance.now(),0);
    queue();
   }
  };
  let observer;
  if(typeof ResizeObserver==="function"){
   observer=new ResizeObserver(resize);observer.observe(scene);
  }else window.addEventListener("resize",resize,{passive:true});
  document.addEventListener("visibilitychange",visibility);
  resize();
  this.sceneAnimationCleanup=()=>{
   if(raf)cancelAnimationFrame(raf);
   raf=0;observer?.disconnect();
   window.removeEventListener("resize",resize);
   document.removeEventListener("visibilitychange",visibility);
  };
 }

 bind(){
  this.autoRoundPlaced={1:-1,2:-1};
  const inputFor=slot=>el(slot===1?"betInput":"betInput2");
  const normalizedBet=slot=>{const n=Math.floor(Number(inputFor(slot).value)||10);return Math.max(10,Math.min(n,10000000,Math.floor(this.engine.balance/100)));};
  const changeBet=(slot,delta)=>{const input=inputFor(slot),current=Math.max(10,Number(input.value)||10);input.value=Math.max(10,Math.min(current+delta/100,10000000,Math.floor(this.engine.balance/100)));this.render("input",this.engine.snapshot());};
  ["minusBet","plusBet","minusBet2","plusBet2","maxBet","maxBet2"].forEach(id=>el(id).addEventListener("click",()=>{const slot=id.endsWith("2")?2:1;if(id.startsWith("minus"))changeBet(slot,-1000);else if(id.startsWith("plus"))changeBet(slot,1000);else inputFor(slot).value=Math.min(10000000,Math.floor(this.engine.balance/100));this.render("input",this.engine.snapshot());}));
  document.querySelectorAll("[data-add]").forEach(button=>button.addEventListener("click",()=>changeBet(Number(button.dataset.slot||1),Number(button.dataset.add)*100)));
  [1,2].forEach(slot=>inputFor(slot).addEventListener("change",()=>{inputFor(slot).value=normalizedBet(slot);this.render("input",this.engine.snapshot());}));
  el("playButton").addEventListener("click",()=>this.handleBetAction(1,normalizedBet(1)));
  el("playButton2").addEventListener("click",()=>this.handleBetAction(2,normalizedBet(2)));
  [1,2].forEach(slot=>{
   el(slot===1?"autoBetToggle":"autoBetToggle2").addEventListener("change",()=>{this.autoRoundPlaced[slot]=-1;if(el(slot===1?"autoBetToggle":"autoBetToggle2").checked&&this.engine.phase===Phase.COUNTDOWN)void this.processAutoBets();});
  });
  el("soundToggle").addEventListener("click",()=>el("soundToggle").classList.toggle("active"));
 }
 async handleBetAction(slot,stake){if(this.engine.pending)return false;if(this.engine.phase===Phase.RUNNING)return this.engine.cashOut(slot);if(slot===2&&!this.engine.bets.some(b=>b.slot===1))return false;
  return this.engine.placeBet(stake*100,Math.max(0,this.engine.deadline-performance.now()));}
 async processAutoBets(){
  if(document.hidden||this.autoBetProcessing||this.engine.pending||this.engine.phase!==Phase.COUNTDOWN||!this.engine.accountReady||performance.now()<this.autoBetRetryAt)return;
  this.autoBetProcessing=true;
  try{
   for(const slot of [1,2]){
    if(this.engine.phase!==Phase.COUNTDOWN||this.engine.pending)break;
    const toggle=el(slot===1?"autoBetToggle":"autoBetToggle2");
    if(!toggle?.checked||this.autoRoundPlaced[slot]===this.engine.round)continue;
    const bets=this.engine.bets||[];
    if(bets.some(b=>b.slot===slot)){this.autoRoundPlaced[slot]=this.engine.round;continue;}
    if(slot===2&&!bets.some(b=>b.slot===1))continue;
    const amount=Math.max(10,Math.min(10000000,Math.floor(Number(el(slot===1?"betInput":"betInput2").value)||10),Math.floor(this.engine.balance/100)));
    const stakeCents=amount*100;
    if(stakeCents>this.engine.balance)break;
    const accepted=await this.engine.placeBet(stakeCents,Math.max(0,this.engine.deadline-performance.now()));
    if(accepted){this.autoRoundPlaced[slot]=this.engine.round;this.autoBetRetryAt=0;}
    else{this.autoBetRetryAt=performance.now()+500;break;}
   }
  }finally{this.autoBetProcessing=false;}
 }
 render(type,s){
  if(type==="tick"&&document.hidden)return;
  if(type!=="tick")el("balance").innerHTML=formatCoins(s.balance)+' <small>₵</small>';
  el("roundId").textContent="РАУНД #"+String(s.round).padStart(3,"0");
  const running=s.phase===Phase.RUNNING,crashed=s.phase===Phase.CRASHED,bet=s.bet,pill=el("statusPill");
  
  const scene=el("crashScene"),arena=scene?.closest(".arena");arena?.classList.toggle("is-crashed",crashed);arena?.classList.toggle("is-running",running);
  const m=Math.max(1,Number(s.multiplier)||1),panCycles=Math.log(m)/Math.log(50),panLap=Math.floor(panCycles),panProgress=panCycles-panLap,mirrored=panLap%2===1;
  if(scene&&crashed&&this.crashSequenceRound!==s.round){clearTimeout(this.crashFallTimer);clearTimeout(this.crashPhotoTimer);this.crashSequenceRound=s.round;this.crashStartedAt=performance.now();this.crashPhotoTimer=0;scene.classList.remove("fall-complete");scene.classList.remove("falling");scene.classList.add("falling");this.crashFallTimer=setTimeout(()=>{if(this.engine.phase===Phase.CRASHED&&this.crashSequenceRound===s.round){scene.classList.remove("falling");scene.classList.add("fall-complete");}},1420);}
  if(scene&&!crashed&&this.crashSequenceRound!==null){if(s.phase===Phase.COUNTDOWN){if(!this.crashPhotoTimer)this.crashPhotoTimer=setTimeout(()=>this.clearCrashSequence(),2400);}else if(s.phase===Phase.RUNNING)this.clearCrashSequence();}
  if(scene){let normalOpacity=mirrored?0:1,mirrorOpacity=mirrored?1:0;const blend=Math.min(1,panProgress/.06);if(panLap>0&&panProgress<.06){normalOpacity=mirrored?1-blend:blend;mirrorOpacity=mirrored?blend:1-blend;}else if(panProgress>.94){const next=Math.min(1,(panProgress-.94)/.06);normalOpacity=mirrored?next:1-next;mirrorOpacity=mirrored?1-next:next;}const normalPos=mirrored?(panProgress<.06?100:panProgress>.94?0:0):panProgress*100;const mirrorPos=mirrored?(1-panProgress)*100:(panProgress<.06?0:panProgress>.94?100:0);scene.style.setProperty("--pan-normal-position",normalPos+"%");scene.style.setProperty("--pan-mirror-position",mirrorPos+"%");scene.style.setProperty("--pan-normal-opacity",String(normalOpacity));scene.style.setProperty("--pan-mirror-opacity",String(mirrorOpacity));}
  el("riderActiveImage")?.classList.toggle("is-visible",!crashed);
  el("riderCrashImage")?.classList.toggle("is-visible",crashed);
  pill.className="status-pill"+(running?" running":crashed?" crashed":"");
  if(type!=="tick")pill.innerHTML='<i></i> '+(running?"РАУНД ИДЁТ":crashed?"КРАШ":"ПОДГОТОВКА");
  el("multiplier").innerHTML=(s.multiplier||1).toFixed(2)+'<span>x</span>';
  el("multiplier").classList.toggle("busted",crashed);
  const bets=s.bets||[],getBet=slot=>bets.find(b=>b.slot===slot),formatPayout=slot=>{const b=getBet(slot);return b?payoutCents(b.stake,m):0;};
  const paintButton=slot=>{
   const button=el(slot===1?"playButton":"playButton2"),title=el(slot===1?"playButtonTitle":"playButtonTitle2"),sub=el(slot===1?"playButtonSub":"playButtonSub2"),b=getBet(slot);
   button.classList.toggle("cashout",running&&!!b&&!b.cashedOut);
   if(running){button.disabled=!!s.pending||!b||b.cashedOut;title.textContent=s.pending&&b&&!b.cashedOut?"ОБРАБОТКА…":b&&!b.cashedOut?"ВЫВЕСТИ "+formatCoins(formatPayout(slot))+" ₵":b?.cashedOut?"ВЫВЕДЕНО":"НЕТ СТАВКИ";sub.textContent=b?.cashedOut?"Зафиксировано на "+Number(b.at||0).toFixed(2)+"x":b?"Забрать эту ставку отдельно":"Ставки нет";}
   else if(crashed){button.disabled=true;title.textContent=b?.cashedOut?"ВЫИГРЫШ ЗАФИКСИРОВАН":"РАУНД ЗАВЕРШЁН";sub.textContent=b?.cashedOut?Number(b.at||0).toFixed(2)+"x · выплата зачислена":"Следующий раунд скоро";}
   else{button.disabled=(slot===2&&!getBet(1))||!!b||!!s.pending||!s.accountReady||s.balance<1000||bets.length>=2;title.textContent=s.pending?"ОБРАБОТКА…":b?"СТАВКА ПРИНЯТА":!s.accountReady?"ПОДКЛЮЧЕНИЕ…":s.balance<1000?"НЕДОСТАТОЧНО":"СТАВКА "+slot;sub.textContent=b?formatCoins(b.stake)+" ₵ · ждём старт":slot===2&&bets.length===0?"Сначала разместите ставку 1":"Войти до начала раунда";}
  };
  paintButton(1);paintButton(2);
  const b1=getBet(1),b2=getBet(2);
  el("cashoutAmount").textContent=b1?(b1.cashedOut?formatCoins(b1.payout):running?formatCoins(formatPayout(1)):formatCoins(b1.stake))+" ₵":"—";
  el("cashoutHint").textContent=b1?.cashedOut?"Вывод на "+Number(b1.at||0).toFixed(2)+"x":b1?"Ожидает вывода":"Ставка 1 не размещена";
  el("cashoutAmount2").textContent=b2?(b2.cashedOut?formatCoins(b2.payout):running?formatCoins(formatPayout(2)):formatCoins(b2.stake))+" ₵":"—";
  el("cashoutHint2").textContent=b2?.cashedOut?"Вывод на "+Number(b2.at||0).toFixed(2)+"x":b2?"Ожидает вывода":"Ставка 2 не размещена";
  el("arenaMessage").textContent=running?"РАУНД В ПРОЦЕССЕ · ВЫВОДИТЕ СТАВКИ ОТДЕЛЬНО":crashed?"КРАШ · РАУНД ЗАВЕРШЁН":bets.length?"СТАВКА ПРИНЯТА · МОЖНО ДОБАВИТЬ ВТОРУЮ":"СЛЕДУЮЩИЙ РАУНД СКОРО";
  if(running){el("countdownText").textContent="Множитель растёт";el("countdownValue").textContent="LIVE";el("countdownBar").style.width="100%";el("countdownBar").parentElement.classList.add("active");}
  else if(crashed){el("countdownText").textContent="Подготовка следующего раунда";el("countdownValue").textContent="—";el("countdownBar").style.width="0%";el("countdownBar").parentElement.classList.remove("active");}
  else{const left=Math.max(0,s.deadline-performance.now()),pct=Math.max(0,Math.min(100,(1-left/7000)*100));el("countdownText").textContent="Новый раунд через "+(left/1000).toFixed(1)+" сек";el("countdownValue").textContent=(left/1000).toFixed(1);el("countdownBar").style.width=pct+"%";el("countdownBar").parentElement.classList.add("active");if(type==="countdown"||type==="bet"||type==="tick")void this.processAutoBets();}
  el("betSummary").textContent=formatCoins(bets.reduce((n,b)=>n+b.stake,0)||((Number(this.betInput.value)||10)*100))+" ₵";
  el("potentialWin").textContent=running?formatCoins(bets.filter(b=>!b.cashedOut).reduce((n,b)=>n+payoutCents(b.stake,m),0))+" ₵":formatCoins((Number(this.betInput.value)||10)*100)+" ₵";
  this.betInput.max=Math.min(10000000,Math.floor(s.balance/100));el("betInput2").max=Math.min(10000000,Math.floor(s.balance/100));
  if(type==="crash"||type==="init"||type==="balance-reset")this.renderHistory(s.history||[]);
 }
 animateCrashCurve(){
  const canvas=el("crashCurve");if(!canvas)return;try{if(!canvas.getContext("2d"))return;}catch{return;}
  const frame=()=>{if(document.hidden){this.curveFrame=0;return;}const state=this.engine;if(this.lastCurveMultiplier!==state.multiplier||this.lastCurvePhase!==state.phase){
   this.drawCurve(state.multiplier||1,state.phase===Phase.CRASHED);
   this.lastCurvePhase=state.phase;this.lastCurveMultiplier=state.multiplier;
  }this.curveFrame=requestAnimationFrame(frame);};
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!this.curveFrame)this.curveFrame=requestAnimationFrame(frame)});
  this.curveFrame=requestAnimationFrame(frame);
 }

 clearCrashSequence(){
  clearTimeout(this.crashFallTimer);clearTimeout(this.crashPhotoTimer);this.crashFallTimer=0;this.crashPhotoTimer=0;this.crashSequenceRound=null;this.crashStartedAt=0;
  el("crashScene")?.classList.remove("falling","fall-complete");
 }

 drawCurve(multiplier,busted){
  const canvas=el("crashCurve"),scene=el("crashScene");if(!canvas||!scene)return;
  let ctx=null;try{ctx=canvas.getContext("2d");}catch{}if(!ctx)return;
  const box=scene.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2),w=box.width,h=box.height;
  const pixelW=Math.round(w*dpr),pixelH=Math.round(h*dpr);if(canvas.width!==pixelW||canvas.height!==pixelH){canvas.width=pixelW;canvas.height=pixelH;ctx.setTransform(dpr,0,0,dpr,0,0);}ctx.clearRect(0,0,w,h);
  // Main cable remains fixed; its black perpendicular hanger follows the chair each frame.
  const startX=0,startY=h*.56;
  const rider=el("riderActiveImage"),riderBox=rider?.getBoundingClientRect(),sceneBox=scene.getBoundingClientRect();
  // Attach at the center of the chair's top arch; projection onto the rising track
  // makes the black hanger meet it at exactly 90 degrees and hang below the cable.
  let chairX=riderBox?Math.max(w*.62,Math.min(w*.9,riderBox.left-sceneBox.left+riderBox.width*.5)):w*.74;
  let chairTop=riderBox?Math.max(h*.12,Math.min(h*.72,riderBox.top-sceneBox.top+riderBox.height*.018)):h*.29;
  if(!busted)this.cableAnchor={x:chairX,y:chairTop};
  else if(this.cableAnchor){chairX=this.cableAnchor.x;chairTop=this.cableAnchor.y;}
  const anchorX=chairX,anchorY=chairTop,trackAngle=-16*Math.PI/180;
  const tangentX=Math.cos(trackAngle),tangentY=Math.sin(trackAngle),projection=(anchorX-startX)*tangentX+(anchorY-startY)*tangentY;
  const cableEndX=startX+projection*tangentX,cableEndY=startY+projection*tangentY;
  ctx.save();ctx.beginPath();ctx.moveTo(startX,startY);ctx.lineTo(cableEndX,cableEndY);
  ctx.lineTo(cableEndX,h);ctx.lineTo(startX,h);ctx.closePath();const fill=ctx.createLinearGradient(0,cableEndY,0,h);fill.addColorStop(0,busted?"#ff729b55":"#ffd58c48");fill.addColorStop(1,"#b999ff00");ctx.fillStyle=fill;ctx.fill();
  ctx.beginPath();ctx.moveTo(startX,startY);ctx.lineTo(cableEndX,cableEndY);ctx.lineWidth=4;ctx.lineCap="round";ctx.lineJoin="round";ctx.shadowColor=busted?"#ff6b9b":"#ffcf91";ctx.shadowBlur=15;ctx.strokeStyle=busted?"#ff789d":"#ffe0a6";ctx.stroke();
  const cableDX=chairX-cableEndX,cableDY=chairTop-cableEndY,cableLength=Math.hypot(cableDX,cableDY),ux=cableDX/(cableLength||1),uy=cableDY/(cableLength||1),nx=-uy,ny=ux;
  const drawCableSegment=(x1,y1,x2,y2)=>{const dx=x2-x1,dy=y2-y1,length=Math.hypot(dx,dy),vx=dx/(length||1),vy=dy/(length||1),px=-vy,py=vx;ctx.save();ctx.lineCap="round";ctx.shadowBlur=0;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.lineWidth=6;ctx.strokeStyle="rgba(202,204,218,.32)";ctx.stroke();ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.lineWidth=4.2;ctx.strokeStyle="#0b0a0e";ctx.stroke();ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.lineWidth=1.2;ctx.strokeStyle="#34313a";ctx.stroke();for(let d=2,index=0;d<length-1;d+=3.5,index++){const x=x1+vx*d,y=y1+vy*d;ctx.beginPath();ctx.moveTo(x-px*1.65-vx*.55,y-py*1.65-vy*.55);ctx.lineTo(x+px*1.65+vx*.55,y+py*1.65+vy*.55);ctx.lineWidth=.8;ctx.strokeStyle=index%2?"#514d58":"#1a181e";ctx.stroke();}ctx.restore();};
  const crashElapsed=busted?Math.max(0,performance.now()-(this.crashStartedAt||performance.now())):0;
  if(!busted)drawCableSegment(cableEndX,cableEndY,chairX,chairTop);
  else if(crashElapsed<360){const split=.5,splitX=cableEndX+cableDX*split,splitY=cableEndY+cableDY*split,gap=7,half=gap/(2*(cableLength||1));drawCableSegment(cableEndX,cableEndY,splitX-cableDX*half,splitY-cableDY*half);drawCableSegment(splitX+cableDX*half,splitY+cableDY*half,chairX,chairTop);}
  ctx.shadowBlur=0;ctx.beginPath();ctx.arc(cableEndX,cableEndY,4.2,0,Math.PI*2);ctx.fillStyle="#111015";ctx.fill();ctx.lineWidth=.8;ctx.strokeStyle="#77717e";ctx.stroke();ctx.beginPath();ctx.arc(chairX,chairTop,3.2,0,Math.PI*2);ctx.fillStyle="#111015";ctx.fill();ctx.stroke();ctx.restore();

 }

 renderHistory(history){
  const host=el("history");host.innerHTML="";
  if(!history.length){host.innerHTML='<span class="history-empty">Пока нет завершённых раундов</span>';return;}
  history.forEach(item=>{const chip=document.createElement("span");chip.className="history-chip"+(item.multiplier<2?" low":"");chip.textContent=item.multiplier.toFixed(2)+"x";chip.title="Раунд #"+item.round;host.append(chip);});
 }
}
