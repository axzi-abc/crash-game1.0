export function motor(canvas){
 const c=canvas.getContext("2d",{alpha:false});
 const plate=document.createElement("canvas");
 const image=new Image(),fan=document.createElement("canvas"),f=fan.getContext("2d");
 const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
 const lite=reduced||navigator.hardwareConcurrency<=4||navigator.deviceMemory<=3;
 const tau=Math.PI*2;
 let w,h,state,last=-100,frame=0,impact,turn=0;
 const closed=new Set();
 const debris=Array.from({length:lite?24:62},(_,i)=>{
  const a=i*2.4,v=.3+Math.random();
  return {x:v*Math.cos(a),y:v*Math.sin(a)-.4,size:Math.random()*6+2};
 });
 // Rasterize the turbine once, including the machined hub.
 fan.width=fan.height=220;
 f.translate(110,110);
 f.fillStyle="#090909";f.beginPath();f.arc(0,0,110,0,tau);f.fill();
 for(let i=0;i<11;i++){
  const metal=f.createLinearGradient(0,-29,0,39);
  for(const [at,color] of [[0,"#242027"],[.25,"#b7b3b0"],[.38,"#ffefdf"],[.52,"#827470"],[1,"#100e10"]])metal.addColorStop(at,color);
  f.fillStyle=metal;f.beginPath();f.moveTo(0,0);f.quadraticCurveTo(53,-43,107,-13);
  f.quadraticCurveTo(75,-8,44,28);f.closePath();f.fill();f.rotate(tau/11);
 }
 const hub=f.createRadialGradient(-7,-8,2,0,0,30);
 hub.addColorStop(0,"#fff");hub.addColorStop(.58,"#625852");hub.addColorStop(.72,"#d4c7b7");hub.addColorStop(1,"#141414");
 f.fillStyle=hub;f.beginPath();f.arc(0,0,30,0,tau);f.fill();
 function queue(){if(!frame&&state&&w&&h&&!document.hidden)frame=requestAnimationFrame(draw)}
 function resize(){
  w=canvas.clientWidth;h=canvas.clientHeight;
  const scale=Math.min(devicePixelRatio||1,lite?1:1.75);
  canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
  c.setTransform(scale,0,0,scale,0,0);queue();
 }
 function glow(x,y,r,center,edge){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,center);g.addColorStop(.42,edge);g.addColorStop(1,"#f50a0000");
  c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
 }
 function burst(t,x,y){
  const p=Math.min(1,t/.85);
  c.save();
  if(t<.54&&!reduced){
   c.globalAlpha=1-t/.54;
   glow(x,y,Math.min(w,h)*(.19+t*2.7),"#ffffed","#ff8a13");
  }
  for(let i=0;i<debris.length;i++){
   const d=debris[i];
   c.globalAlpha=1;
   if(i%4===0){
    if(t<.19)continue;
    const dx=x+d.x*w*.55,dy=y+(d.y+.4)*h*.53;
    c.fillStyle="#090706ed";
    c.beginPath();c.ellipse(dx,dy,d.size*2,d.size*3,d.x,0,tau);c.fill();
    c.fillRect(dx-2,dy,4,Math.min(.9,t-.19)*d.size*6);
    for(let j=1;j<=4;j++){
     c.beginPath();c.arc(dx+Math.cos(i+j)*j*10,dy+Math.sin(j)*25,d.size/j,0,tau);c.fill();
    }
   }else if(!reduced&&p<1){
    const dx=x+d.x*w*p,dy=y+h*(d.y*p+1.12*p*p);
    c.save();c.translate(dx,dy);
    if(i%3===0){
     c.rotate(i+p*15);c.fillStyle="#807872";c.fillRect(-d.size,-4,2*d.size,8);
     c.fillStyle="#eee2cf";c.fillRect(-d.size,-4,2*d.size,2);
    }else{
     c.rotate(Math.atan2(d.y+2.24*p,d.x));c.fillStyle=i%2?"#ff7b18":"#fff6aa";
     c.fillRect(0,0,d.size*2,1.8);
    }
    c.restore();
   }
   c.globalAlpha=1;
  }
  c.restore();
 }
 function draw(now){
  frame=0;if(document.hidden||!w||!h)return;
  const broken=state.phase==="crashed",live=state.phase==="running";
  const t=broken?Math.max(0,(now-impact)/1000):0;
  if(live||broken&&t<1.17)queue();
  if(frame&&now-last<(lite?32:16))return;
  const dt=Math.min(60,now-last);last=now;
  const heat=broken?Math.max(0,1-t*3):live?1-.86*Math.exp(-Math.log(state.multiplier)*.89):.085;
  const x=w/2,y=h*.545,iw=Math.min(w*1.03,h*1.12),ih=iw/1.5;
  c.fillStyle="#0c0909";c.fillRect(0,0,w,h);
  glow(x,y,w*.67,"#ff8125","#84260677");
  c.save();c.translate(x,y);
  if(!reduced&&(live||broken)){
   const amp=broken?Math.max(0,1-t*2.8)*9:heat*1.65;
   c.translate(amp*Math.sin(now*.127),amp*Math.cos(now*.17));
  }
  if(plate.width&&image.naturalWidth)c.drawImage(plate,-iw/2,-ih*.443,iw,ih);
  const r=iw*.095;
  if(!reduced)turn+=dt*(.002+heat*.012);
  c.save();c.rotate(turn);c.drawImage(fan,-r,-r,r*2,r*2);c.restore();
  if(heat>.4){
   c.globalAlpha=(heat-.4)*.68;
   glow(0,0,r*2.3,"#ff571100","#ff4000");
  }
  c.restore();
  const barY=h-23,barW=(w-32)/40;
  c.fillStyle="#09090bf0";c.fillRect(0,h-50,w,50);
  for(let i=0;i<40;i++){
   c.fillStyle=i<heat*40?(i>30?"#ff3928":i>21?"#ff8736":"#ffd28c"):"#383331";
   c.fillRect(16+i*barW,barY,barW-2,10);
  }
  c.fillStyle="#f1decc";c.font="bold 11px monospace";c.textAlign="left";
  c.fillText(Math.round(heat*1000)*10+" RPM",16,barY-7);
  c.textAlign="right";c.fillStyle=heat>.76?"#ff6347":"#ffba75";
  c.fillText(Math.round(64+heat*74)+" °C",w-16,barY-7);
  if(broken)burst(t,x,y);
 }
 image.onload=()=>{
  // Blend the edges once instead of applying an alpha mask on every frame.
  plate.width=image.naturalWidth;plate.height=image.naturalHeight;
  const p=plate.getContext("2d");
  p.drawImage(image,0,0);
  p.globalCompositeOperation="destination-in";
  for(const [x,y,fade] of [[plate.width,0,.085],[0,plate.height,.13]]){
   const mask=p.createLinearGradient(0,0,x,y);
   mask.addColorStop(0,"transparent");mask.addColorStop(fade,"black");
   mask.addColorStop(1-fade,"black");mask.addColorStop(1,"transparent");
   p.fillStyle=mask;p.fillRect(0,0,plate.width,plate.height);
  }
  queue();
 };image.src="./assets/overheat.jpg";
 new ResizeObserver(resize).observe(canvas);resize();
 document.addEventListener("visibilitychange",queue);
 return (s,onSale)=>{
  const changed=state?.phase!==s.phase||state?.round!==s.round;
  if(state?.round!==s.round)closed.clear();
  if(changed&&s.phase==="crashed")impact=performance.now();
  state=s;
  for(const bet of s.bets)if(bet.cashedOut&&!closed.has(bet.slot)){closed.add(bet.slot);onSale(bet)}
  if(changed||s.phase==="running")queue();
 };
}
