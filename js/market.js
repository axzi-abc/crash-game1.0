// Fixed-size backdrop and candle buffer. Only the visible time window is drawn.
export function market(canvas){
 const ctx=canvas.getContext("2d",{alpha:false});
 const bg=document.createElement("canvas"),g=bg.getContext("2d");
 const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
 let lite=reduced||navigator.hardwareConcurrency<=4||navigator.deviceMemory<=3;
 const noise=i=>{const z=Math.sin(i*12.9898+5)*43758.5453;return z-Math.floor(z)};
 const data=Float32Array.from({length:512},(_,i)=>noise(i)*2-1);
 // Cache the periodic component; linear drift continues across buffer wraps.
 const offsets=Float32Array.from(data,(v,i)=>Math.sin(i*.68)*1.6+Math.sin(i*.29)*1.9+v*1.7);
 const curve=i=>i*.72+offsets[i&511];
 const avg=Float32Array.from(data,(_,i)=>(curve(i)+curve(i-1)+curve(i-2)+curve(i-3)+curve(i-4))/5-i*.72);
 const wick=i=>.32+Math.abs(data[(i+97)&511])*1.15;
 // Each open candle visits both extremes before settling at its close.
 function sample(i,t){
  const a=curve(i),b=curve(i+1),dir=b>a?1:-1;
  const first=a-dir*wick(i),second=b+dir*wick(i+1);
  if(t<.2)return a+(first-a)*t*5;
  if(t<.76)return first+(second-first)*(t-.2)/.56;
  return second+(b-second)*(t-.76)/.24;
 }
 let slow=0;
 let w,h,scale,current,frame=0,last=-100,fall,peak=0,origin=0,soldAt=-1e5;
 const marks=[];
 const halo=document.createElement("canvas");
 halo.width=halo.height=80;
 const hc=halo.getContext("2d"),glow=hc.createRadialGradient(40,40,0,40,40,40);
 glow.addColorStop(0,"#82ffcca0");glow.addColorStop(.28,"#36ffac44");glow.addColorStop(1,"#36ffac00");
 hc.fillStyle=glow;hc.fillRect(0,0,80,80);
 function resize(){
  w=canvas.clientWidth;h=canvas.clientHeight;
  if(!w||!h)return;
  canvas.classList.toggle("lite",lite);
  scale=Math.min(devicePixelRatio||1,lite?1:1.75);
  canvas.width=bg.width=Math.round(w*scale);canvas.height=bg.height=Math.round(h*scale);
  for(const c of [ctx,g])c.setTransform(scale,0,0,scale,0,0);
  const grad=g.createLinearGradient(0,0,0,h);
  grad.addColorStop(0,"#0a111d");grad.addColorStop(.63,"#112d3b");grad.addColorStop(1,"#08111c");
  g.fillStyle=grad;g.fillRect(0,0,w,h);
  const haze=g.createRadialGradient(w*.72,h*.54,0,w*.72,h*.54,w*.63);
  haze.addColorStop(0,"#16899566");haze.addColorStop(1,"#12254100");
  g.fillStyle=haze;g.fillRect(0,0,w,h);
  for(let i=1;i<95;i++){
   g.fillStyle=i%4?"#daeaff49":"#85c4ff29";
   g.fillRect(noise(i)*w,noise(i+55)*h*.52,1,1);
  }
  for(let layer=0;layer<2;layer++){
   for(let x=0,i=0;x<w;i++){
    const width=14+noise(i+layer)*30,y=h*(.26+noise(i*8+layer)*.43+layer*.21);
    g.fillStyle=layer?"#091726":"#0d2032";
    g.fillRect(x,y,width,h-y);g.fillRect(x+width/2,y-14,1,16);
    g.fillStyle="#468ba633";g.fillRect(x,y,width*.28,h-y);
    g.fillStyle="#8bd6ef48";g.fillRect(x,y,width,1);
    if(i%3===0){
     g.fillStyle="#0d1e2b";g.fillRect(x+width*.2,y-6,width*.6,6);
     g.fillStyle="#ff847bba";g.fillRect(x+width/2-1,y-15,2,2);
     g.fillStyle="#63ebde63";g.fillRect(x+width-2,y,1,h*.14);
    }
    for(let k=x+3;k<x+width-2;k+=5)for(let l=y+5;l<h;l+=7){
     if(noise(k*l)<.69)continue;
     g.fillStyle=noise(k+l)<.3?"#ffcd7957":"#88cfff40";g.fillRect(k,l,2,3);
    }
    x+=width+2;
   }
  }
  const shade=g.createLinearGradient(0,h*.66,0,h);
  shade.addColorStop(0,"#07101d00");shade.addColorStop(1,"#050d19ed");
  g.fillStyle=shade;g.fillRect(0,h*.66,w,h*.34);
  g.fillStyle="#99caff13";
  for(let x=0;x<w;x+=w/8)g.fillRect(x,0,1,h);
  for(let i=1;i<9;i++)g.fillRect(0,h*i/9,w,1);
  schedule();
 }
 const clamp=x=>Math.min(1,Math.max(0,x));
 function schedule(){
  if(!frame&&!document.hidden&&current&&w&&h)frame=requestAnimationFrame(draw);
 }
 function draw(now){
  frame=0;
  if(document.hidden||!w||!h)return;
  const live=current.phase==="running",broken=current.phase==="crashed";
  const age=broken?now-fall:0;
  if(live||broken&&age<1250||now-soldAt<1100)schedule();
  if(frame&&now-last<(lite?32:16))return;
  const begin=performance.now();
  last=now;
  const step=Math.max(9,w/36),unit=h/53;
  const time=broken?peak:live?Math.max(0,now-current.startedAt):0;
  const u=origin+time/340,n=Math.floor(u),fraction=u-n;
  const ref=u*.72,base=h*(.44-.06*clamp((current.multiplier-1)/5));
  const y=i=>base+(ref-curve(i))*unit;
  const x=i=>w*.79+(i-u)*step;
  const endY=base+(ref-sample(n,fraction))*unit;
  const drop=clamp((age-95)/345)**2;
  const floor=h*.91,tip=endY+(floor-endY)*drop;
  const green=current.multiplier>=10?"#ffce67":"#46edb0",red="#ff536d";
  ctx.drawImage(bg,0,0,w,h);
  ctx.font="10px ui-monospace,monospace";
  ctx.textAlign="center";
  const left=n-Math.ceil(w*.79/step);
  ctx.strokeStyle="#f8c573a8";ctx.lineWidth=1.15;ctx.beginPath();
  for(let i=left;i<=n;i++)ctx.lineTo(x(i),base+(ref-i*.72-avg[i&511])*unit);
  ctx.lineTo(x(n)+step*fraction,base+(ref-u*.72-avg[n&511]*(1-fraction)-avg[(n+1)&511]*fraction)*unit);
  ctx.stroke();ctx.lineWidth=1;
  for(let i=left;i<=n;i++){
   const a=x(i),b=y(i),c=i===n?endY:y(i+1);
   const color=b>=c?green:red;
   ctx.fillStyle=color;
   const up=y(i+1)<b;
   const first=b+(up?1:-1)*unit*wick(i),second=y(i+1)+(up?-1:1)*unit*wick(i+1);
   const p=i<n||fraction>=.2?first:c,q=i<n||fraction>=.76?second:c;
   const top=Math.min(b,c,p,q),bottom=Math.max(b,c,p,q);
   ctx.fillRect(a-.5,top,1,bottom-top);
   ctx.fillRect(a-step*.32,Math.min(b,c),step*.64,Math.max(1.7,Math.abs(b-c)));
   ctx.globalAlpha=.29;
   const v=Math.min(h*.13,h*.013+Math.abs(b-c)*.62+wick(i)*h*.018)*(i===n?fraction:1);
   ctx.fillRect(a-step*.32,h-v-17,step*.64,v);
   ctx.globalAlpha=1;
   if(i%6===0){ctx.fillStyle="#7a90a9";ctx.fillText(Math.round((i-origin)*.34)+"с",a,h-5)}
  }
  const lastX=x(n)+(broken?step*clamp(age/95):0);
  ctx.fillStyle=broken?red:green;
  if(broken){
   // Sell-off, then a short shock front spreading from the impact.
   if(drop>0){
    ctx.globalAlpha=.17*drop;
    ctx.fillRect(lastX-step*1.3,endY,step*2.6,tip-endY);
    ctx.globalAlpha=1;
    ctx.fillRect(lastX-step*.38,h-17-h*.18*drop,step*.76,h*.18*drop);
   }
   ctx.fillRect(lastX-step*.45,endY-2,step*.9,tip-endY+4);
   ctx.fillRect(lastX-.6,endY-8,1.2,tip-endY+16);
   ctx.fillStyle="rgba(255,35,68,"+(.15*drop)+")";ctx.fillRect(0,0,w,h);
   const t=clamp((age-405)/530);
   if(t>0&&t<1&&!reduced){
    ctx.globalAlpha=.9*(1-t);
    ctx.strokeStyle="#ff99a3";ctx.lineWidth=2;
    ctx.beginPath();ctx.ellipse(lastX,floor,w*t,h*.38*t,0,0,Math.PI*2);ctx.stroke();ctx.lineWidth=1;
    ctx.fillStyle="#ff405a";ctx.globalAlpha=.24*(1-t);
    ctx.fillRect(0,floor*(1-t),w,Math.max(1,12*(1-t)));
    ctx.globalAlpha=1;
   }
   if(t>0&&t<1&&!lite){
    ctx.fillStyle="#ff7592";ctx.globalAlpha=1-t;
    for(let i=0;i<18;i++)ctx.fillRect(lastX+data[i]*t*w*.48,tip-h*((.6+noise(i))*t*1.8-1.6*t*t),3,5);
    ctx.globalAlpha=1;
   }
  }
  const ink=broken?red:green;
  ctx.strokeStyle=ink;ctx.globalAlpha=.55;ctx.setLineDash([4,4]);
  ctx.beginPath();ctx.moveTo(0,tip);ctx.lineTo(w,tip);ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=1;
  if(live){
   const radius=14+Math.min(16,current.multiplier*2)+(lite?0:3*Math.sin(now/210));
   ctx.drawImage(halo,lastX-radius,tip-radius,2*radius,2*radius);
  }
  ctx.fillStyle=ink;
  ctx.beginPath();ctx.arc(lastX,tip,3,0,7);ctx.fill();
  const price=((current.multiplier||1)*100*(1-drop)).toFixed(2);
  const box=price.length*6.2+10;
  ctx.fillRect(w-box,tip-9,box,18);ctx.fillStyle="#061b19";ctx.fillText(price,w-box/2,tip+3.5);
  for(const mark of marks){
   const i=origin+Math.log(Math.max(1,mark.at))/.000075/340;
   const j=Math.floor(i),px=Math.max(34,x(i)),py=i<u-26?h*.72:base+(ref-sample(j,i-j))*unit;
   const label=mark.slot+" · "+mark.at.toFixed(2)+"×";
   const width=ctx.measureText(label).width+8,mid=Math.max(width/2+2,Math.min(px,w-width/2-2));
   const top=py+(mark.slot===1?-31:12);
   ctx.fillStyle="#ffe19c";ctx.fillRect(mid-width/2,top,width,16);ctx.fillRect(px-2,py-2,5,5);
   ctx.fillStyle="#142222";ctx.fillText(label,mid,top+11);
  }
  const wave=(now-soldAt)/900;
  if(wave>=0&&wave<1&&!broken){
   ctx.globalAlpha=.52*(1-wave);ctx.strokeStyle=green;ctx.lineWidth=4;
   ctx.beginPath();ctx.arc(lastX,tip,w*wave,0,7);ctx.stroke();ctx.lineWidth=1;ctx.globalAlpha=1;
  }
  if(!lite){
   slow=performance.now()-begin>15?slow+1:Math.max(0,slow-1);
   if(slow>=3){lite=true;resize()}
  }
 }
 new ResizeObserver(resize).observe(canvas);resize();
 document.addEventListener("visibilitychange",schedule);
 return (s,onSale)=>{
  const reset=!current||current.round!==s.round;
  if(reset){marks.length=0;origin=60+(s.round*41)%400;soldAt=-1e5}
  if(s.phase==="crashed"&&current?.phase!=="crashed"){
   fall=performance.now();peak=Math.log(Math.max(1,s.multiplier))/.000075;
  }
  for(const b of s.bets)if(b.cashedOut&&!marks.some(m=>m.slot===b.slot)){
   marks.push(b);soldAt=performance.now();onSale(b);
  }
  const changed=reset||current.phase!==s.phase;
  current=s;
  if(changed||s.phase==="running"||performance.now()-soldAt<900)schedule();
 };
}
