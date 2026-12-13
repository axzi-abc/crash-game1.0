// Orthographic projection of a reeded cylinder. Transform the two cap planes
// and extrude the visible semicircle along the projected cylinder axis.
export function createCoin(canvas) {
  const ctx = canvas.getContext("2d");
  const faces = ["heads","tails"].map(name => {
    const img = new Image();
    img.src = new URL("../assets/flip-"+name+".webp", import.meta.url);
    return img;
  });
  const tau = Math.PI*2;
  const reed = Array.from({length:145}, (_,i) => [Math.cos(i*tau/144),Math.sin(i*tau/144)]);
  let pose = [0,0,0,0,0];
  const gradient = (colors) => {
    const g = ctx.createLinearGradient(-1,0,1,0);
    colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
    return g;
  };
  function draw(h,theta,tilt,roll,x) {
    pose = [h,theta,tilt,roll,x];
    const pitch = theta - .18, yaw = .24+tilt;
    const c = Math.cos(pitch), s = Math.sin(pitch);
    const nx = Math.sin(yaw)*c, ny = -s, nz = Math.cos(yaw)*c;
    const angle = Math.atan2(-nx,ny), depth = .093*Math.hypot(nx,ny);
    const radius = canvas.width/2.1;
    canvas.style.transform = 'translate('+x+'px,'+(-h)+'px) scale('+(1+h/620)+')';
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.save();
    ctx.translate(canvas.width/2,canvas.height/2);
    ctx.scale(radius,radius);
    ctx.rotate(roll);
    ctx.save();
    ctx.rotate(nz < 0 ? angle + Math.PI : angle);
    const edge = gradient(['#532206','#ffe9a1','#b56311','#ffd96c','#7d3905','#fffbd0','#d98918','#582708','#ffcb62']);
    ctx.fillStyle = edge;
    const k = Math.abs(nz);
    ctx.beginPath();
    ctx.ellipse(0,-depth,1,k,0,0,Math.PI);
    ctx.ellipse(0,depth,1,k,0,Math.PI,0,true);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#401200ac';
    for (const [u,v] of reed) {
      if(v>0) ctx.fillRect(u-.009*v,v*k-depth,.018*v,2*depth);
    }
    ctx.restore();
    // Back artwork is mounted upside down so it reads upright after a half turn.
    ctx.transform(Math.cos(yaw),0,Math.sin(yaw)*s,c,nx*.093*Math.sign(nz),ny*.093*Math.sign(nz));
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
    const p = 1.65*s;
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
