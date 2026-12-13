// Orthographic projection of a reeded cylinder. Transform the two cap planes
// and extrude the visible semicircle along the projected cylinder axis.
export function createCoin(canvas) {
  const ctx = canvas.getContext("2d");
  const faces = ["heads","tails"].map(name => {
    const img = new Image();
    img.src = new URL("../assets/flip-"+name+".webp?v=313", import.meta.url);
    return img;
  });
  const tau = Math.PI*2;
  // Rings of vertices in model space. Each tooth has two sloping sides
  // and a flat crest. The core fills the gaps at grazing angles.
  const half = .157, teeth = 64;
  const ring = Array.from({length:teeth*4+1},(_,i)=>{
    const a = i*tau/(teeth*4);
    const r = i%4 < 2 ? .969 : 1;
    return [r*Math.cos(a),r*Math.sin(a)];
  });
  const gold = ['#351300','#542000','#803707','#ad5713','#d08727','#e7a53f',
    '#ffc457','#ffdb83','#ffe7a7','#fff2c0','#fffbe1'];
  function drawEdge(c,s,cy,sy,nx,ny,nz) {
    const sign = nz<0 ? -1 : 1;
    const dx = half*nx*sign, dy = half*ny*sign;
    // The front half of the wall lies opposite the near cap's displacement.
    ctx.save();
    ctx.rotate(Math.atan2(dx,-dy));
    const depth = Math.hypot(dx,dy), k = Math.abs(nz);
    ctx.fillStyle = '#562501';
    ctx.beginPath();
    ctx.ellipse(0,-depth,1,k,0,0,Math.PI);
    ctx.ellipse(0,depth,1,k,0,Math.PI,0,true);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // Rotate each vertex around X and Y, cull the rear half and shade
    // individual facets with a warm key and a narrow reflected strip.
    let x0=cy*ring[0][0], y0=0;
    for(let i=1;i<ring.length;i++){
      const [u,v]=ring[i];
      const x1=cy*u+sy*s*v, y1=c*v;
      const z=cy*s*v-sy*u;
      if(z>0){
        const light=.5+.5*(x1*.7-y1*.65);
        const sheen=Math.exp(-100*(light-.46)**2);
        const facet=i%4;
        const level=facet===1?0:facet===2?2:facet===3?4:0;
        ctx.fillStyle=gold[Math.min(10,level+Math.floor(light*4+sheen*5))];
        ctx.beginPath();
        ctx.moveTo(x0-dx,y0-dy);
        ctx.lineTo(x1-dx,y1-dy);
        ctx.lineTo(x1+dx,y1+dy);
        ctx.lineTo(x0+dx,y0+dy);
        ctx.closePath();
        ctx.fill();
      }
      x0=x1; y0=y1;
    }
  }
  let pose = [0,0,0,0,0];
  function draw(h,theta,tilt,roll,x) {
    pose = [h,theta,tilt,roll,x];
    const pitch = theta + .32, yaw = .56+tilt;
    const c = Math.cos(pitch), s = Math.sin(pitch);
    const nx = Math.sin(yaw)*c, ny = -s, nz = Math.cos(yaw)*c;
    const side = nz<0 ? -half : half;
    const radius = canvas.width/2.1;
    canvas.style.transform = 'translate('+x+'px,'+(-h)+'px) scale('+(1+h/620)+')';
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.save();
    ctx.translate(canvas.width/2,canvas.height/2);
    ctx.scale(radius,radius);
    ctx.rotate(roll);
    drawEdge(c,s,Math.cos(yaw),Math.sin(yaw),nx,ny,nz);
    // Back artwork is mounted upside down so it reads upright after a half turn.
    ctx.transform(Math.cos(yaw),0,Math.sin(yaw)*s,c,nx*side,ny*side);
    if(nz<0) ctx.scale(1,-1);
    ctx.beginPath();
    ctx.arc(0,0,1,0,tau);
    ctx.clip();
    const img = faces[Number(nz<0)];
    if(img.naturalWidth) ctx.drawImage(img,-1,-1,2,2);
    else {
      ctx.fillStyle = nz<0?'#ab69ea':'#ffc559';
      ctx.fillRect(-1,-1,2,2);
      ctx.fillStyle='#301324';
      ctx.font='1px serif';
      ctx.textAlign='center';
      ctx.fillText(nz<0?'✦':'♛',0,.32);
    }
    const p = 1.65*s*(nz<0?-1:1);
    const light = ctx.createLinearGradient(-1+p,-.6,1+p,.6);
    for(const [stop,alpha] of [[0,0],[.36,0],[.49,.26],[.53,.39],[.7,0],[1,0]])
      light.addColorStop(stop,'rgba(255,251,214,'+alpha+')');
    ctx.fillStyle=light;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  faces.forEach(img=>img.onload=()=>draw(...pose));
  new ResizeObserver(()=>{
    const size = Math.min(640,Math.ceil(canvas.clientWidth*Math.min(devicePixelRatio,3)));
    if(size && canvas.width!==size) {
      canvas.width=canvas.height=size;
      draw(...pose);
    }
  }).observe(canvas);
  canvas.drawPose=draw;
  draw(...pose);
}
