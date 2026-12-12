export function bikeAudio(button){
 let ctx,enabled=true,active=false,voices=null,phase,round;
 const paid=new Set();
 try{enabled=localStorage.getItem("lucky-bike.sound")!=="off"}catch{}
 function icon(){
  button.classList.toggle("active",enabled);
  button.setAttribute("aria-pressed",String(enabled));
 }
 function voice(hz,volume,type="sine"){
  const osc=ctx.createOscillator(),gain=ctx.createGain();
  osc.type=type;osc.frequency.value=hz;gain.gain.value=volume;
  osc.connect(gain);gain.connect(ctx.destination);osc.start();
  return {osc,gain};
 }
 function chirp(from,to,duration,volume,type){
  if(!enabled||!ctx||document.hidden)return;
  const {osc,gain}=voice(from,volume,type),t=ctx.currentTime;
  osc.frequency.exponentialRampToValueAtTime(to,t+duration);
  gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
  osc.stop(t+duration+.01);
 }
 function stop(){
  if(!voices)return;
  for(const {osc,gain} of voices){
   gain.gain.setTargetAtTime(0,ctx.currentTime,.018);
   osc.stop(ctx.currentTime+.12);
  }
  voices=null;
 }
 function start(){
  if(!enabled||!ctx||!active||voices||document.hidden)return;
  const motor=voice(67,.065,"triangle"),bass=voice(34,.038);
  const siren=voice(730,.012),sweep=voice(.78,175);
  sweep.gain.disconnect();sweep.gain.connect(siren.osc.frequency);
  voices=[motor,bass,siren,sweep];
 }
 function unlock(){
  if(!enabled||document.hidden)return;
  try{
   ctx??=new (window.AudioContext||window.webkitAudioContext)();
   if(ctx.state==="suspended")ctx.resume().catch(()=>{});
   start();
  }catch{}
 }
 icon();
 document.addEventListener("pointerdown",unlock,{passive:true});
 button.addEventListener("click",()=>{
  enabled=!enabled;icon();
  try{localStorage.setItem("lucky-bike.sound",enabled?"on":"off")}catch{}
  if(enabled){unlock();chirp(420,830,.16,.045)}
  else{stop();ctx?.close().catch(()=>{});ctx=null}
 });
 document.addEventListener("visibilitychange",()=>{if(document.hidden)stop();else start()});
 window.addEventListener("pagehide",stop);
 window.addEventListener("pageshow",start);
 return (type,s)=>{
  if(round!==s.round){round=s.round;paid.clear()}
  if(phase!==s.phase){
   phase=s.phase;active=phase==="running";
   if(active)start();else stop();
  }
  if(voices){
   const f=72+Math.min(134,Math.log(s.multiplier)*75)+Math.sin(ctx.currentTime*12)*3;
   voices[0].osc.frequency.setTargetAtTime(f,ctx.currentTime,.06);
   voices[1].osc.frequency.setTargetAtTime(f*.5,ctx.currentTime,.06);
  }
  if(type==="bet")chirp(320,530,.11,.04);
  if(type==="crash"){chirp(1100,90,.32,.052,"triangle");chirp(165,30,.55,.13)}
  for(const b of s.bets)if(b.cashedOut&&!paid.has(b.slot)){
   paid.add(b.slot);chirp(590,1190,.32,.06);
  }
 };
}
