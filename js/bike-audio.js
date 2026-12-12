export function bikeAudio(button){
 let ctx,wave,enabled=true,active=false,voices=null,phase,round;
 const paid=new Set();
 try{enabled=localStorage.getItem("lucky-bike.sound")!=="off"}catch{}
 function icon(){
  button.classList.toggle("active",enabled);
  button.setAttribute("aria-pressed",String(enabled));
 }
 function voice(hz,volume,type="sine"){
  const osc=ctx.createOscillator(),gain=ctx.createGain();
  if(type==="exhaust")osc.setPeriodicWave(wave);else osc.type=type;osc.frequency.value=hz;gain.gain.value=volume;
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
  // Pulse-rich exhaust harmonics remain audible on small speakers.
  const harmonics=new Float32Array([0,.66,.85,1,.48,.56,.27,.39,.2,.17,.1,.13,.06,.09,.04,.05]);
  wave??=ctx.createPeriodicWave(new Float32Array(harmonics.length),harmonics);
  const motor=voice(46,.18,"exhaust"),bass=voice(92,.042,"triangle");
  const siren=voice(730,.006),sweep=voice(.78,175);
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
 document.addEventListener("touchend",unlock,{passive:true});
 document.addEventListener("keydown",unlock);
 button.addEventListener("click",()=>{
  enabled=!enabled;icon();
  try{localStorage.setItem("lucky-bike.sound",enabled?"on":"off")}catch{}
  if(enabled){unlock();chirp(420,830,.16,.045)}
  else{stop();ctx?.close().catch(()=>{});ctx=null;wave=null}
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
   const seconds=Math.max(0,(performance.now()-s.startedAt)/1000);
   const gear=Math.min(4,Math.floor(seconds/3.2));
   const ramp=seconds-gear*3.2;
   const rpm=46+gear*6+Math.min(1,ramp/3.2)*(48-gear*5);
   const f=rpm+Math.sin(ctx.currentTime*29)*1.1+Math.sin(ctx.currentTime*13)*.85;
   const t=ctx.currentTime;
   voices[0].osc.frequency.setTargetAtTime(f,t,.055);
   voices[1].osc.frequency.setTargetAtTime(f*2.013,t,.055);
   voices[0].gain.gain.setTargetAtTime((gear && ramp<.14) ? .055 : .18,t,.036);
  }
  if(type==="bet")chirp(320,530,.11,.04);
  if(type==="crash"){chirp(1100,90,.32,.052,"triangle");chirp(165,30,.55,.13)}
  for(const b of s.bets)if(b.cashedOut&&!paid.has(b.slot)){
   paid.add(b.slot);chirp(590,1190,.32,.06);
  }
 };
}
