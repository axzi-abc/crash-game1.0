// One bounded canvas. All coordinates use a 600 x 388 artboard.
export function scenery(canvas,mode,sky,ship){
 const c=canvas.getContext("2d",{alpha:false});
 if(!c)return ()=>{};
 const motion=matchMedia("(prefers-reduced-motion: reduce)");
 const {sin,cos,PI}=Math, tau=2*PI;
 const mod=(a,n)=>((a%n)+n)%n;
 const ease=x=>1-Math.exp(-Math.max(0,x));
 const clamp=x=>Math.max(0,Math.min(1,x));
 const seed=i=>mod(sin(i*12.98)*4321,1);
 const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
 function dot(x,y,r,color){
  c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=color;c.fill();
 }
 function wash(top,bottom){
  const g=c.createLinearGradient(0,0,0,388);
  g.addColorStop(0,top);g.addColorStop(1,bottom);return g;
 }
 function polygon(points,color){
  c.beginPath();c.moveTo(...points[0]);
  for(let i=1;i<points.length;i++)c.lineTo(...points[i]);
  c.closePath();c.fillStyle=color;c.fill();
 }
 const ocean=wash("#02446e","#020c26"),night=wash("#0b1141","#a15b97");
 const sea=wash("#0ecaca","#03417c"),front=wash("#46ffec","#0569a2");
 const beam=c.createLinearGradient(355,0,600,0);
 beam.addColorStop(0,"#a9fffa69");beam.addColorStop(1,"#4efaff00");
 function photo(x,y,w=600,h=388){
  if(sky.naturalWidth)c.drawImage(sky,x,y,w,h);
 }
 function sprite(x,y,w,degrees,scale=1){
  if(!ship.naturalWidth||scale<=0)return;
  const h=w*ship.naturalHeight/ship.naturalWidth;
  c.save();c.translate(x,y);c.rotate(degrees*PI/180);c.scale(scale,scale);
  c.drawImage(ship,-w/2,-h/2,w,h);c.restore();
 }
 function stars(t,alpha){
  c.globalAlpha=alpha;
  for(let i=1;i<68;i++){
   const speed=5+i%11;
   dot(mod(i*157-t*speed,620)-10,mod(seed(i)*420+t*speed*.6,420)-16,i%4*.34+.65,"#eaffff");
  }
  c.globalAlpha=1;
 }
 function cloud(x,y,size){
  c.save();c.translate(x,y);c.scale(size,size);
  c.beginPath();
  for(let k=0;k<5;k++)c.ellipse(k*31,-sin(k*.8)*13,38,12+sin(k*.8)*15,0,0,tau);
  c.fillStyle="#fff6ec";c.fill();c.restore();
 }
 function flight(t,q,hot){
  const up=ease(t/5),l=hot?up*280:up*110;
  rect(0,0,600,388,night);
  photo(-30,l,660,426);
  if(l>0){
   const blend=c.createLinearGradient(0,l,0,l+120);
   blend.addColorStop(0,"#0b1141");blend.addColorStop(1,"#0b114100");
   rect(0,0,600,l+120,blend);
  }
  stars(t,hot?up*.9:.12);
  for(let i=0;i<8;i++){
   c.globalAlpha=.18+i%3*.08;
   cloud(mod(i*223-t*(hot?14:67),980)-220,mod(i*113+t*(hot?34:9),560)-75,.65+i%3*.29);
  }
  c.globalAlpha=1;
  if(!hot){
   for(let i=0;i<9;i++){
    const n=Math.floor(t*1.35)+i,x=(n-t*1.35)*112-155;
    const y=362-85*seed(n)+up*35;
    polygon([[x-115,400],[x,y],[x+108,400]],"#466183");
    polygon([[x-45,y+(400-y)*.39],[x,y],[x+45,y+(400-y)*.42],[x+10,y+17],[x-8,y+26]],"#e8f7ff");
   }
  }
  const x=hot?262+32*sin(t*.76):277+54*up+23*sin(t*.9);
  const y=hot?223-up*61+7*sin(1.7*t):233-up*42+27*sin(t*1.6);
  if(hot)sprite(x-105*q,y+204*q*q,174,6*sin(t)-48*q,1-q*.65);
  else sprite(x+146*q,y+240*q*q,298,8*cos(1.6*t)+285*q,1-.64*q);
  c.globalAlpha=.34;
  cloud(mod(680-t*98,1000)-235,hot?mod(t*59+316,580)-80:315,1.35);
  c.globalAlpha=1;
 }
 function deep(t,q){
  const depth=ease(t/6),y=161+70*depth+9*sin(t*1.4);
  photo(-34,-90*depth,675,480);
  c.globalAlpha=depth*.96;rect(0,0,600,388,ocean);c.globalAlpha=1;
  for(let side=0;side<2;side++){
   c.save();if(side){c.translate(600,0);c.scale(-1,1)}
   c.beginPath();c.moveTo(0,0);
   for(let j=0;j<=404;j+=8){
    const p=j+t*54+side*201;
    c.lineTo(39+24*sin(p*.022)+13*cos(p*.044)+6*sin(p*.19),j);
   }
   c.lineTo(0,400);c.fillStyle="#031a37bb";c.fill();c.restore();
  }
  for(let i=0;i<16;i++){
   const x=mod(61*i-t*(20+i%4*6),680)-40,h=mod(71*i-t*32,460)-34;
   c.save();c.translate(x,h);c.scale(.65,.65);
   c.globalAlpha=clamp(1-((depth-.51)/.22));
   if(c.globalAlpha){
    polygon([[-16,0],[4,-6],[14,-1],[22,-7],[22,7],[14,2],[4,6]],"#03334d99");
   }
   c.globalAlpha=clamp((depth-.53)/.22);
   if(c.globalAlpha){
    dot(0,0,4+sin(t*3+i),"#5effed99");dot(0,0,2,"#b8ffff");
   }
   c.restore();
  }
  const x=280+24*sin(t*.73),cy=y+220*q*q;
  polygon([[x+106,cy],[620,cy-68],[620,cy+81]],beam);
  sprite(x,cy,254,5+sin(t*1.4)*4+51*q);
  for(let i=0;i<27;i++){
   const z=mod(t*1.1+i*.37,3);
   dot(x-90-z*44+sin(i+z*4)*10,cy-z*101,1+i%4,"#bcffff8c");
  }
 }
 function orbit(t,q){
  const lift=ease(t/7);
  photo(-50,0,700,460);stars(t*2,.88);
  const px=u=>170+210*ease(u/4)+32*sin(u*.85);
  const py=u=>256-104*ease(u/5)+17*sin(u*1.35);
  const x=px(t),y=py(t);
  c.beginPath();
  for(let j=0;j<=48&&j*.055<=t;j++){
   const dt=j*.055,u=Math.max(0,t-dt);
   c.lineTo(px(u)-92-dt*172,py(u)+54+dt*(54+lift*28)+dt*dt*14);
  }
  c.lineCap="round";
  for(const [w,color] of [[17,"#aa5dff52"],[8,"#ed6adc99"],[3,"#ffe2ff"]]){
   c.lineWidth=w;c.strokeStyle=color;c.stroke();
  }
  if(!q&&t)polygon([[x-85,y+39],[x-157-12*sin(t*25),y+90],[x-75,y+64]],"#69eaff");
  sprite(x+210*q,y+218*q*q,241,4*sin(t*1.35)+235*q,1-q*.65);
 }

 function wave(t,q){
  photo(-40+28*cos(t*.28),0,680,402);
  const a=t*3.65, water=x=>259+19*sin(x*.017+a)+6*sin(x*.032+5*t);
  function layer(height,fill,foam){
   c.beginPath();c.moveTo(-6,400);
   for(let x=-6;x<=606;x+=6)c.lineTo(x,height(x));
   c.lineTo(606,400);c.fillStyle=fill;c.fill();
   c.strokeStyle=foam;c.lineWidth=3;c.stroke();
  }
  layer(x=>228+9*sin(x*.024+t*2),sea,"#9cffff99");
  layer(water,front,"#ccffff");
  const x=296+24*sin(t*1.25),jump=29*Math.max(0,cos(x*.017+a))**2;
  const pitch=6+3*(water(x+5)-water(x-5));
  const y=water(x)-44-jump+165*q*q;
  sprite(x+53*q,y,290,pitch+67*q);
  for(let i=0;i<42;i++){
   const k=mod(t*1.9+i*.137,1),sx=x-98-k*185;
   dot(sx,water(sx)-sin(k*PI)*(12+i%9*7)+i%7,1+i%5,"#dbffffbd");
  }
  layer(x=>water(x)+38+13*sin(.027*x+t*4)-119*q,sea,"#86ffee");
  for(let i=0;i<25;i++){
   const sx=mod(139*i-t*297,680)-50;
   rect(sx,water(sx)+54+i%7*10,8+i%6*6,2,"#87edff88");
  }
 }
 function drift(t,q){
  photo(-44+35*cos(t*.33),0,690,388);
  for(let layer=1;layer<=2;layer++){
   const d=t*layer*.91,w=78;
   for(let n=Math.floor(d);n<=Math.floor(d)+9;n++){
    const x=(n-d)*w,y=220-(36+seed(n+layer*31)*121)/layer;
    const neon=n%2?"#ff498e":"#69eaff";
    rect(x,y,w-3,230-y,layer===1?"#1b1648a8":"#0d1438ed");
    rect(x+2,y,3,226-y,neon);
    for(let i=0;i<6;i++)rect(x+11,y+6+i*5,13+seed(i+n)*41,1.6,neon+"88");
   }
  }
  rect(0,229,600,4,"#fe4787");
  rect(0,233,600,155,"#0a0c29aa");
  for(let i=0;i<5;i++){
   const x=mod(i*193-t*490,965)-160;
   polygon([[x,337],[x+127,337],[x+119,343],[x-10,343]],"#b8efffa8");
   rect(x,248,154,2,"#59efff");
  }
  const x=263+40*sin(t*1.35)+480*q*q,y=246+2*sin(t*19)+q*42;
  for(let i=0;i<16;i++){
   const z=mod(t*1.8+i*.19,1);
   dot(x-90-z*185,y+47-z*(22+q*59),4+z*(14+q*24),"#b9d1ff44");
  }
  sprite(x,y,304,1.6*sin(t*3)-25*q);
 }
 const draw={orbit,deep,wave,drift,sun:(t,q)=>flight(t,q,true),alpine:(t,q)=>flight(t,q,false)}[mode];
 let phase,start=0,end=0,raf=0,last=-Infinity;
 function frame(now){
  raf=0;
  if(document.hidden)return;
  const running=phase==="running",lost=phase==="crashed";
  const q=lost?(motion.matches?1:clamp((now-end)/1000)):0;
  const animate=!motion.matches&&(running||(lost&&q<1));
  if(animate)raf=requestAnimationFrame(frame);
  if(animate&&now-last<32)return;
  last=now;
  const t=motion.matches||(!running&&!lost)?0:Math.max(0,((lost?end:now)-start)/1000);
  rect(0,0,600,388,"#121633");
  draw(t,q);
 }
 function refresh(){
  cancelAnimationFrame(raf);last=-Infinity;frame(performance.now());
 }
 document.addEventListener("visibilitychange",refresh);
 motion.addEventListener("change",refresh);
 sky.onload=ship.onload=refresh;
 return (next,startedAt)=>{
  if(phase===next)return;
  if(next==="running")start=startedAt;
  if(next==="crashed")end=performance.now();
  phase=next;refresh();
 };
}
