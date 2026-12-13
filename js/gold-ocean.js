const $=id=>document.getElementById(id);
const sea=$("sea"),rig=$("rig"),fish=$("catch"),shark=$("shark");
const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
const light=reduced||navigator.hardwareConcurrency<=4||navigator.deviceMemory<=3;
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
  }else if(kind==="snap"){
    play(0,2300,.12,0,.25);play(135,39,.58,0,.14);play(0,340,.53,.04,.18);
  }else if(kind==="reel"){
    for(let i=0;i<7;i++)play(0,2300+i*160,.04,i*.049,.1);
  }else if(kind==="bite")play(530,840,.22);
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
for(let i=0;i<(reduced?0:light?4:11);i++){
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
  $("reef").style.transform="translateY("+(-s.level*6.81)+"%)";
  sea.classList.toggle("lost",!!s.level&&!s.factor);
  fish.className="sprite"+(s.gold?" gold":s.level%2?"":" blue");
}
function flash(){
  if(!light)void move($("burst"),[{opacity:0},{opacity:.78},{opacity:0}],440);
}
export function restore(s){
  locate(s);
  show(rig,s.active||!s.level);
  show(fish,s.active);
  show(shark,false);
}
export async function animate(s,action){
  if(action!=="take"){
    show(rig,true);show(fish,false);
    locate(s);sound(action);
    await move(rig,[{transform:action==="cast"?"translateY(-55vh)":"translateY(-5vh)"},{transform:"translateY(3vh)",offset:.78},{transform:"translateY(0)"}],action==="cast"?480:360);
    if(!s.factor){
      show(shark,true);
      await move(shark,[{transform:"translateX(110%) rotate(9deg)"},{transform:"translateX(0)"}],260,"ease-in");
      sound("snap");flash();
      void move(rig,[{transform:"rotate(14deg)"},{transform:"translate(-18px,-65vh)"}],195);
      await move(shark,[{transform:"translateX(0)"},{transform:"translateX(-170%) rotate(-12deg)"}],370,"ease-in");
      restore(s);return;
    }
    show(fish,true);
    await move(fish,[{transform:"translateX(175%) rotate(-12deg)"},{transform:"rotate(25deg)"}],270);
    sound("bite");
    await move(rig,[{transform:"translateY(0)"},{transform:"translateY(12px) rotate(-4deg)"},{transform:"translateY(-5px)"},{transform:"translateY(0)"}],210);
  }
  if(s.payout){
    sound("reel");
    await move(rig,[{transform:"translateY(0)"},{transform:"translateY(2vh)",offset:.24},{transform:"translateY(-75vh) rotate(-7deg)"}],480,"ease-in");
    flash();sound(s.gold?"gold":"paid");
  }
  restore(s);
}
