const $=id=>document.getElementById(id);
const sea=$("sea"),rig=$("rig"),fish=$("catch"),shark=$("shark");
const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
const light=reduced||navigator.hardwareConcurrency<=4||navigator.deviceMemory<=3;
sea.classList.toggle("lite",light);
const school=sea.querySelectorAll(".school");
const impact=$("impact");
const bubbles=Array.from({length:reduced?0:light?3:8},(_,i)=>{
  const el=document.createElement("i");
  impact.append(el);
  const a=i*2.4,r=22+i*5;
  return {el,x:Math.cos(a)*r,y:Math.sin(a)*r};
});
let ctx,noise,muted=false;
try{muted=localStorage.getItem("goldFish.mute")==="1"}catch{}
export function audio(){
  if(muted)return;
  try{
    ctx??=new (window.AudioContext||window.webkitAudioContext)();
    ctx.resume().catch(()=>{});
  }catch{}
}
function sound(kind){
  if(!ctx||muted||document.hidden)return;
  const now=ctx.currentTime;
  function play(start,end,duration,delay=0,level=.05){
    const t=now+delay,g=ctx.createGain();
    let src;
    if(start){
      src=ctx.createOscillator();
      src.frequency.setValueAtTime(start,t);
      src.frequency.exponentialRampToValueAtTime(end,t+duration);
      src.connect(g);
    }else{
      if(!noise){
        noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.6),ctx.sampleRate);
        const data=noise.getChannelData(0);
        for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      }
      src=ctx.createBufferSource();
      src.buffer=noise;
      const filter=ctx.createBiquadFilter();
      filter.type="bandpass";filter.frequency.value=end;
      src.connect(filter).connect(g);
    }
    g.gain.setValueAtTime(.0001,t);
    g.gain.exponentialRampToValueAtTime(level,t+.008);
    g.gain.exponentialRampToValueAtTime(.0001,t+duration);
    g.connect(ctx.destination);
    src.start(t);src.stop(t+duration);
  }
  if(kind==="cast"||kind==="dive"){
    play(0,kind==="cast"?1800:530,.48,0,.15);
    [260,390,310,490].forEach((hz,i)=>play(hz,hz*2,.13,i*.07));
  }else if(kind==="rush"){
    play(0,460,.39,0,.15);play(61,124,.28,0,.07);
  }else if(kind==="snap"){
    play(0,2300,.12,0,.25);play(135,39,.58,0,.14);play(0,340,.53,.04,.18);
  }else if(kind==="reel"){
    for(let i=0;i<7;i++)play(0,2300+i*160,.04,i*.049,.1);
  }else if(kind==="bite"){play(0,1450,.09,0,.09);play(350,770,.18,.04)}
  else (kind==="gold"?[659,831,988,1319,1661]:[523,659,784,1047]).forEach((hz,i)=>play(hz,hz,.48,.075*i));
}
$("sound").setAttribute("aria-pressed",String(!muted));
$("sound").onclick=()=>{
  muted=!muted;
  if(muted){ctx?.close().catch(()=>{});ctx=null}
  else{audio();sound("bite")}
  $("sound").setAttribute("aria-pressed",String(!muted));
  try{localStorage.setItem("goldFish.mute",muted?"1":"0")}catch{}
};
for(let i=0;i<(reduced?0:light?3:8);i++){
  const el=document.createElement("i");
  el.style.cssText="left:"+((i*37+9)%100)+"%;width:"+(4+i%4*2)+"px;aspect-ratio:1;animation-duration:"+(5+i%5)+"s;animation-delay:-"+(i*.77)+"s";
  $("foam").append(el);
}
document.addEventListener("visibilitychange",()=>{
  sea.classList.toggle("paused",document.hidden);
  if(document.hidden)ctx?.suspend().catch(()=>{});
  else if(!muted)ctx?.resume().catch(()=>{});
});
const show=(node,visible)=>node.style.visibility=visible?"visible":"hidden";
const move=(node,frames,duration,easing="ease-out")=>{
  if(reduced||document.hidden||!node.animate)return Promise.resolve();
  return node.animate(frames,{duration,easing}).finished.catch(()=>{});
};
function locate(s){
  sea.classList.toggle("deep",s.level>=4);
  $("reef").style.transform="translateY("+(-s.level*6.81)+"%)";
  sea.classList.toggle("lost",!!s.level&&!s.factor);
}
const models=["","blue","reef butterfly","reef parrot","reef puffer","reef betta","reef mahi","reef angler"];
export function setModel(node,index,gold=false){
  const name="sprite "+(gold?"gold":models[index]||"");
  if(node.className!==name)node.className=name;
}
function species(s){
  setModel(fish,s.level-1,s.gold);
}
function flash(){
  if(!light)void move($("burst"),[{opacity:0},{opacity:.78},{opacity:0}],440);
}
export function restore(s){
  locate(s);species(s);
  rig.style.animationPlayState=s.active||!s.level?"":"paused";
  show(rig,s.active||!s.level);
  show(fish,s.active);
  show(shark,false);
}
function spray(power){
  for(const {el,x,y} of bubbles){
    void move(el,[
      {opacity:0,transform:"scale(.25)"},
      {opacity:.92,transform:"translate("+x*.58*power+"px,"+y*.6*power+"px)",offset:.27},
      {opacity:0,transform:"translate("+x*power+"px,"+(y-43)*power+"px) scale(.5)"}
    ],410);
  }
}
async function attack(){
  sound("rush");
  show(shark,true);
  // A shadow rises from the background before the final acceleration.
  if(light)for(const node of school)void move(node,[{opacity:1},{opacity:0,offset:.3},{opacity:0,offset:.8},{opacity:1}],850);
  if(!light)school.forEach((node,i)=>void move(node,[
    {opacity:1},{opacity:0,transform:i?"translate(-145%,40%)":"translate(150%,-65%)",offset:.32},
    {opacity:0,offset:.71},{opacity:1}
  ],870));
  await move(shark,[
    {transform:"translate(72%,32%) rotate(16deg) scale(.36)",opacity:.2},
    {transform:"translate(45%,11%) rotate(13deg) scale(.7)",opacity:.88,offset:.63},
    {transform:"translate(0,0) rotate(3deg) scale(1.09)",opacity:1}
  ],380,"linear");
  sound("snap");flash();spray(1.6);
  show(fish,false);
  void move(rig,[
    {transform:"none"},{transform:"translate(-17px,19px) rotate(12deg)",offset:.29},
    {transform:"translate(8px,-68vh) rotate(-8deg)"}
  ],260,"ease-in");
  await move(shark,[
    {transform:"translate(0,0) rotate(3deg) scale(1.09)"},
    {transform:"translate(-12%,5%) rotate(-9deg) scale(1.13)",offset:.26},
    {transform:"translate(-73%,13%) rotate(4deg) scale(1.07)",offset:.66},
    {transform:"translate(-181%,-23%) rotate(12deg) scale(.91)"}
  ],475,"linear");
}
async function bite(s){
  species(s);
  show(fish,true);
  await move(fish,[
    {transform:"translate(171%,-38%) rotate(-12deg) scale(.72)"},
    {transform:"translate(28%,8%) rotate(8deg) scale(.95)",offset:.52},
    {transform:"translate(14%,2%) rotate(4deg)",offset:.74},
    {transform:"rotate(16deg)"}
  ],365,"linear");
  sound(s.gold&&s.active?"gold":"bite");spray(.78);
  if(s.gold)flash();
  void move(fish,[
    {transform:"rotate(16deg)"},{transform:"rotate(-6deg)",offset:.2},
    {transform:"rotate(39deg)",offset:.48},{transform:"rotate(18deg)",offset:.76},
    {transform:"rotate(25deg)"}
  ],305);
  await move(rig,[
    {transform:"none"},{transform:"translate(10px,14px) rotate(-4deg)",offset:.23},
    {transform:"translate(-4px,-10px) rotate(2deg)",offset:.49},
    {transform:"translate(1px,4px)",offset:.77},{transform:"none"}
  ],305,"linear");
}
export async function animate(s,action){
  if(reduced||document.hidden||!rig.animate){
    restore(s);
    sound(!s.factor?"snap":s.gold?"gold":s.payout?"paid":"bite");
    return;
  }
  rig.style.animationPlayState="paused";
  if(action!=="take"){
    const cast=action==="cast";
    show(rig,true);
    if(cast)show(fish,false);
    locate(s);sound(action);
    // Keep the previous catch until the shark strikes or the fish is released.
    if(!cast&&s.factor)void move(fish,[
      {transform:"rotate(25deg)"},{transform:"translate(-200%,42%) rotate(-18deg)",opacity:0}
    ],265,"ease-in");
    await move(rig,[
      {transform:cast?"translateY(-55vh)":"translateY(-4vh)"},
      {transform:"translateY(2vh)",offset:.76},{transform:"none"}
    ],cast?370:265);
    if(!s.factor){
      await attack();
      restore(s);return;
    }
    await bite(s);
  }
  if(s.payout){
    sound("reel");spray(1);
    await move(rig,[{transform:"none"},{transform:"translateY(2vh)",offset:.24},{transform:"translateY(-75vh) rotate(-7deg)"}],480,"ease-in");
    flash();sound(s.gold?"gold":"paid");
  }
  restore(s);
}
