// One bounded canvas. All coordinates use a 600 x 388 artboard.
export function scenery(canvas, mode, { stillAt } = {}){
 const still = Number.isFinite(stillAt);
 const c=canvas.getContext("2d",{alpha:false});
 if(!c)return ()=>{};
 const ship = new Image();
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
 const skies={
  sun:["#57368f","#ffad64"],alpine:["#124594","#cbfaff"],deep:["#2bdfe6","#053179"],
  wave:["#1284d5","#a4ffe2"],orbit:["#160d44","#873ac0"],drift:["#080b30","#e73a9c"]
 };
 const sky=wash(...skies[mode]),road=wash("#993879","#080e28");
 function horizon(t,y,color,speed,height){
  // Sample a continuous silhouette in world space, never tile a bitmap.
  c.beginPath();c.moveTo(-10,400);
  for(let x=-10;x<=610;x+=10){
   const u=x+t*speed;
   c.lineTo(x,y+height*(.56*sin(u*.018)+.32*sin(u*.047)+.12*sin(u*.091)));
  }
  c.lineTo(610,400);c.fillStyle=color;c.fill();
 }
 // Reuse a soft, precomputed light across the moving sky.
 const glow = c.createRadialGradient(0,0,0,0,0,180);
 glow.addColorStop(0,"#fff9bdcc");
 glow.addColorStop(.38,"#ffb65c69");
 glow.addColorStop(1,"#ff876000");
 function sun(x,y,r){
  c.save();
  c.translate(x,y);
  rect(-180,-180,360,360,glow);
  dot(0,0,r,"#fff4ce");
  c.restore();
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
 function gusts(t, speed, color, span=388){
  c.beginPath();
  for(let i=0;i<14;i++){
   const x=mod(i*193-t*(speed+i%5*11),810)-120;
   const y=mod(i*97+t*13,span)+13;
   const length=23+i%6*11;
   c.moveTo(x,y);c.quadraticCurveTo(x+length*.55,y+9*sin(i+t),x+length,y-4);
  }
  c.strokeStyle=color;c.lineWidth=1.6;c.stroke();
 }
 function birds(t, y, speed, color){
  c.beginPath();
  for(let i=0;i<7;i++){
   const x=mod(i*26+t*speed+105,860)-120;
   const h=y+11*sin(i*1.6+t)+i*4,wing=4+4*sin(t*7+i);
   c.moveTo(x-7,h-wing);c.quadraticCurveTo(x-3,h-2,x,h);
   c.quadraticCurveTo(x+4,h-4,x+8,h-wing);
  }
  c.strokeStyle=color;c.lineWidth=1.8;c.stroke();
 }
 function flight(t,q,hot){
  const up=ease(t/5),l=hot?up*280:up*110;
  if(hot){
   c.globalAlpha=up;rect(0,0,600,388,night);c.globalAlpha=1;
   stars(t,up*.86);
  }
  sun(477+12*sin(t*.4),119+l*.6,hot?52:39);
  horizon(t,213+l,hot?"#b14978":"#599cdb",hot?15:43,63);
  horizon(t,277+l,hot?"#712959":"#3762ab",hot?38:81,73);
  if(hot)horizon(t,330+l,"#431f56",58,48);
  if(hot){
   // A scattering of warm windows in the canyon below the balloon.
   for(let i=0;i<36;i++){
    const x=mod(i*113-t*38,644)-22;
    const y=321+l+29*sin(i*8);
    rect(x,y,11,45,"#512548");
    rect(x+2,y+5,3,4,"#ffe096");
   }
  }
  birds(t, 148+l*.9, hot?32:59, hot?"#ffc3acb0":"#334b85a8");
  gusts(t, hot?79:179, "#e5faff68");
  if(!hot){
   for(let i=0;i<16;i++){
    const x=mod(i*101-t*(125+i%5*13),670)-25;
    dot(x,mod(i*83+t*22,430)-16,.7+i%4*.5,"#f5fcffaf");
   }
  }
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
    polygon([[x,y],[x+108,400],[x+20,400],[x+13,y+57],[x-11,y+34]],"#2b456b");
    polygon([[x-45,y+(400-y)*.39],[x,y],[x+45,y+(400-y)*.42],[x+10,y+17],[x-8,y+26]],"#e8f7ff");
   }
  }
  const x=hot?262+32*sin(t*.76):277+54*up+23*sin(t*.9);
  const y=hot?218-up*40+7*sin(1.7*t):233-up*42+27*sin(t*1.6);
  if(hot)sprite(x-105*q,y+204*q*q,148,6*sin(t)-48*q,1-q*.65);
  else {
   c.save();c.translate(x+146*q,y+240*q*q);
   c.rotate((8*cos(1.6*t)+285*q)*PI/180);c.scale(1-.64*q,1-.64*q);
   sprite(0,0,298,0);c.restore();
  }
  c.globalAlpha=.34;
  cloud(mod(680-t*98,1000)-235,hot?mod(t*59+316,580)-80:315,1.35);
  c.globalAlpha=1;
 }
 function deep(t,q){
  const depth=ease(t/6),y=161+70*depth+9*sin(t*1.4);
  for(let i=0;i<6;i++){
   const x=i*122+32*sin(t*.6+i);
   polygon([[x,0],[x+38,0],[x-44,388],[x-170,388]],"#afffff29");
  }
  horizon(t,335-570*depth,"#09498345",14,78);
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
    const flick=4*sin(t*9+i);
    polygon([[-18,0],[-8,-7],[4,-8],[13,-2],[23,-7+flick],[22,7+flick],[13,3],[2,8],[-9,6]],i%3?"#267e9b":"#eec18c");
    dot(-10,-1,1.5,"#062b45");
   }
   c.globalAlpha=clamp((depth-.53)/.22);
   if(c.globalAlpha){
    dot(0,0,4+sin(t*3+i),"#5effed99");dot(0,0,2,"#b8ffff");
   }
   c.restore();
  }
  c.lineWidth=1.35;
  c.strokeStyle="#c1fbff87";
  c.beginPath();
  for(let i=0;i<22;i++){
   const y=mod(i*47-t*(29+i%5*7),438)-24;
   const x=mod(i*113+t*11,650)-25+7*sin(t*1.9+i);
   const r=2+i%4*1.2;
   c.moveTo(x+r,y);c.arc(x,y,r,0,tau);
  }
  c.stroke();
  c.beginPath();
  for(let i=0;i<9;i++){
   const x=mod(i*83+t*23,740)-65;
   const y=mod(i*114-t*64,530)-65;
   c.moveTo(x,y+24);c.quadraticCurveTo(x+17*sin(t*2+i),y,x+4,y-15);
  }
  c.strokeStyle="#3ea699a0";c.lineWidth=2.5;c.stroke();
  // Bioluminescent jellyfish drift up at different depths.
  for(let i=0;i<4;i++){
   const height=mod(i*125-t*(27+i*4),530)-85;
   const left=87+i*143+19*sin(t*.9+i);
   const size=10+i*2+2*sin(3*t+i);
   c.beginPath();
   c.ellipse(left,height,size,size*.84,0,PI,tau);
   c.fillStyle="#a4fcff6e";c.fill();
   c.beginPath();
   for(let leg=-1;leg<=1;leg++){
    const origin=left+leg*size*.6;
    c.moveTo(origin,height);
    c.bezierCurveTo(origin-8,height+9,origin+10,height+17,origin+5*sin(t*3+i),height+26);
   }
   c.strokeStyle="#acffff99";c.lineWidth=1.3;c.stroke();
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
  stars(t*2,.88);
  gusts(t, 130, "#c8abff38");
  const meteor=mod(t,5.7)/5.7;
  if(meteor<.36){
   const x=690-1400*meteor, y=75+330*meteor;
   polygon([[x,y],[x+139,y-48],[x+20,y+4]],"#f9d1ff7f");
   dot(x+10,y,3,"#fff4fc");
  }
  const ax=475-168*lift,ay=102+252*lift;
  c.save();c.translate(ax,ay);c.rotate(-.27);
  dot(0,0,71,"#eb85ff33");dot(0,0,61,"#f286cc");
  c.beginPath();c.arc(0,-14,62,.24,PI-.24);c.fillStyle="#b956b7";c.fill();
  c.beginPath();c.ellipse(0,0,99,16,0,0,tau);c.lineWidth=7;c.strokeStyle="#ffce87";c.stroke();
  c.restore();
  for(let i=1;i<=9;i++){
   const mx=mod(i*187-t*57,700)-50,my=mod(i*73+t*26,490)-50;
   dot(mx,my,5+i,"#492472");dot(mx-3,my-3,2+i*.45,"#9662c1");
  }
  // Atmospheric limb and moving cloud bands.
  const limb=815+lift*130;
  dot(221,limb,512,"#94cdff36");
  dot(221,limb,503,"#76eeff");
  dot(221,limb,499,"#3567be");
  dot(221,limb+13,503,"#213a85");
  const px=u=>170+210*ease(u/4)+32*sin(u*.85);
  const py=u=>256-104*ease(u/5)+17*sin(u*1.35);
  const x=px(t),y=py(t);
  c.beginPath();
  for(let j=0;j<=48&&j*.055<=t;j++){
   const dt=j*.055,u=Math.max(0,t-dt);
   c.lineTo(px(u)-83-dt*172,py(u)+54+dt*(54+lift*28)+dt*dt*14);
  }
  c.lineCap="round";
  for(const [w,color] of [[17,"#aa5dff52"],[8,"#ed6adc99"],[3,"#ffe2ff"]]){
   c.lineWidth=w;c.strokeStyle=color;c.stroke();
  }
  if(!q&&t)polygon([[x-85,y+39],[x-157-12*sin(t*25),y+90],[x-75,y+64]],"#69eaff");
  sprite(x+210*q,y+218*q*q,241,4*sin(t*1.35)+235*q,1-q*.65);
 }

 function wave(t,q){
  sun(453,119,47);
  for(let i=0;i<5;i++)cloud(mod(221*i-t*25,947)-205,75+i%3*32,.73);
  horizon(t,177,"#4cb6bb",21,50);
  horizon(t,202,"#176687",57,34);
  rect(0,222,600,166,sea);
  birds(t, 137, 54, "#dafff0cf");
  gusts(t, 97, "#d5ffff52", 224);
  const a=t*3.65, water=x=>259+19*sin(x*.017+a)+6*sin(x*.032+5*t);
  function layer(height,fill,foam){
   c.beginPath();c.moveTo(-6,400);
   for(let x=-6;x<=606;x+=6)c.lineTo(x,height(x));
   c.lineTo(606,400);c.fillStyle=fill;c.fill();
   c.strokeStyle=foam;c.lineWidth=3;c.stroke();
  }
  layer(x=>228+9*sin(x*.024+t*2),sea,"#9cffff99");
  const sailX=mod(521-t*24,700)-48;
  const sailY=227+8*sin(sailX*.024+t*2);
  polygon([[sailX,sailY-44],[sailX-23,sailY-5],[sailX,sailY-5]],"#fff2d6");
  polygon([[sailX+3,sailY-37],[sailX+18,sailY-5],[sailX+3,sailY-5]],"#ff7958");
  polygon([[sailX-27,sailY-3],[sailX+24,sailY-3],[sailX+15,sailY+5],[sailX-20,sailY+5]],"#143955");
  layer(water,front,"#ccffff");
  c.beginPath();
  for(let i=0;i<25;i++){
   const x=mod(i*83-t*113,715)-70, y=water(x)+10+i%6*12;
   c.moveTo(x,y);c.quadraticCurveTo(x+15,y+3,x+29+i%5*4,y-2);
  }
  c.strokeStyle="#dafff8a0";c.lineWidth=1.5;c.stroke();
  const x=296+24*sin(t*1.25),jump=23*Math.max(0,cos(x*.017+a))**2;
  const pitch=-3+.32*(water(x+69)-water(x-69))+4*sin(a+x*.017);
  const y=water(x)-22-jump+165*q*q;
  sprite(x+53*q,y,345,pitch+67*q);
  for(let i=0;i<34;i++){
   const k=mod(t*1.9+i*.137,1),sx=x-132-k*168;
   dot(sx,water(sx)-sin(k*PI)*(12+i%9*7)+i%7,1+i%5,"#dbffffbd");
  }
  layer(x=>water(x)+18+10*sin(.027*x+t*4)-119*q,sea,"#86ffee");
  for(let i=0;i<25;i++){
   const sx=mod(139*i-t*297,680)-50;
   rect(sx,water(sx)+54+i%7*10,8+i%6*6,2,"#87edff88");
  }
 }
 function drift(t,q){
  stars(t,.65);
  const moon=446-39*sin(t*.24);
  sun(moon,109,48);
  horizon(t,160,"#482465",18,32);
  // Distant broadcast tower, lit decks and aviation beacon.
  const tower=mod(218-t*12,780)-80;
  c.save();
  c.translate(tower,0);
  polygon([[-37,203],[-9,116],[0,38],[10,116],[37,203],[0,145]],"#ff745b");
  for(let i=0;i<7;i++){
   const y=77+i*16,w=5+i*2.7;
   rect(-w,y,2*w,3,"#ffe9c2");
  }
  rect(-19,109,38,10,"#281942");rect(-20,110,40,4,"#ffaf72");
  dot(0,39,3+sin(t*5),"#ff5576");c.restore();
  for(let layer=1;layer<=2;layer++){
   const w=layer===1?46:72;
   const offset=t*(layer===1?35:102);
   for(let n=Math.floor(offset/w);n*w-offset<600;n++){
    const x=n*w-offset;
    const y=layer===1?100+seed(n+19)*70:151+seed(n+73)*52;
    const neon=n%2?"#ff498e":"#69eaff";
    rect(x,y,w-2,230-y,layer===1?"#211845":"#0b112d");
    rect(x,y,5,230-y,"#36285c");
    rect(x+1,y,w-4,2,neon);
    if(n%3===0)rect(x+11,y-15,2,15,"#34214a");
    for(let row=0;row*10<214-y;row++){
     const ty=y+7+row*10;
     rect(x+8,ty,w-15,4,neon+"35");
     rect(x+8+(n+row+90)%3*8,ty,7,4,neon+"be");
    }
    if(layer===2 && n%2){
     rect(x+34,y-12,25,55,neon);
     rect(x+36,y-10,21,51,"#181349");
     c.fillStyle=neon;c.font="bold 15px sans-serif";
     c.fillText("東",x+39,y+10);c.fillText("京",x+39,y+30);
    }
   }
  }
  // Express train passing behind the track barrier.
  const train=mod(t*220+290,1550)-820;
  for(let car=0;car<6;car++){
   const left=train+car*124;
   rect(left,201,121,22,"#7374b5");
   rect(left,205,121,10,"#20244b");
   for(let j=0;j<7;j++)rect(left+5+j*16,206,11,7,"#ffdb98");
   rect(left,217,121,3,"#36c6fb");
  }
  rect(0,222,600,8,"#101831");
  for(let i=0;i<3;i++){
   const x=mod(i*277-t*192,831)-110;
   rect(x,103,4,126,"#14132b");
   rect(x,103,46,5,"#201432");
   rect(x+6,108,38,3,"#d1ffff");
   polygon([[x+7,111],[x+43,111],[x+97,228],[x-33,228]],"#80ecff17");
  }
  rect(0,229,600,4,"#fe4787");
  rect(0,233,600,155,road);
  for(let i=0;i<5;i++){
   const x=mod(i*193-t*490,965)-160;
   polygon([[x,337],[x+127,337],[x+119,343],[x-10,343]],"#b8efffa8");
   rect(x,248,154,2,"#59efff");
  }
  c.beginPath();
  for(let i=0;i<44;i++){
   const x=mod(i*169-t*193,776)-78;
   const y=mod(i*71+t*(230+i%4*49),480)-40;
   c.moveTo(x,y);c.lineTo(x-8-i%4*3,y+15+i%3*3);
  }
  c.lineWidth=1.2;c.strokeStyle="#a5dfff61";c.stroke();
  for(let i=0;i<8;i++){
   const x=mod(i*131-t*340,860)-130;
   polygon([[x,299],[x+19,299],[x+86,363],[x+37,359]],i%2?"#f350b639":"#56eefa30");
  }
  const x=263+40*sin(t*1.35)+480*q*q,y=254+1.4*sin(t*16)+q*42;
  for(let i=0;i<16;i++){
   const z=mod(t*1.8+i*.19,1);
   dot(x-90-z*185,y+47-z*(22+q*59),4+z*(14+q*24),"#b9d1ff44");
  }
  c.beginPath();c.ellipse(x,y+46,162,10,0,0,tau);c.fillStyle="#080a22";c.fill();
  polygon([[x+141,y+15],[605,y+5],[605,y+61]],"#45efff45");
  c.save();
  c.translate(x,y+100);c.scale(1,-.38);c.globalAlpha=.22;
  sprite(0,75,324,0);
  c.restore();
  sprite(x,y,324,.65*sin(t*3)-25*q);
 }
 const draw={orbit,deep,wave,drift,sun:(t,q)=>flight(t,q,true),alpine:(t,q)=>flight(t,q,false)}[mode];
 function paint(t,q){
  c.setTransform(canvas.width/600,0,0,canvas.height/388,0,0);
  rect(0,0,600,388,sky);
  draw(t,q);
 }
 if(still)paint(stillAt,0);
 ship.onload = () => { if(still)paint(stillAt,0);else refresh(); };
 if(mode==="drift"||mode==="wave")ship.onerror=()=>{
  ship.onerror=null;
  ship.src="./assets/"+mode+"-ship.png";
 };
  const models = {drift:"drift-gt3.png", wave:"wave-offshore.png"};
 ship.src = "./assets/" + (models[mode] || mode+"-ship.png");
 if(still)return ()=>{};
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
  paint(t,q);
 }
 function refresh(){
  cancelAnimationFrame(raf);last=-Infinity;frame(performance.now());
 }
 document.addEventListener("visibilitychange",refresh);
 motion.addEventListener("change",refresh);

 return (next,startedAt)=>{
  if(phase===next)return;
  if(next==="running")start=startedAt;
  if(next==="crashed")end=performance.now();
  phase=next;refresh();
 };
}
