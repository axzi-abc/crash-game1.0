const TAU=Math.PI*2;
const frame=(coin,height,theta,tilt,roll)=>{coin.style.transform=`translate3d(0,${-height}px,0) rotateX(${theta}rad) rotateY(${tilt}rad) rotateZ(${roll}rad)`;};
export function runCoinPhysics(coin,{resultPromise,duration=3500,reducedMotion=false}={}){
 return new Promise((resolve,reject)=>{
  if(!coin)return reject(new Error("3D-модель монеты не найдена."));
  const start=performance.now();let last=start,theta=0,height=0,vy=0,tilt=0,roll=0,omega=17.5,target=null,apiResult=null,failed=null,settled=false,settleAt=Infinity;
  const total=reducedMotion?Math.min(duration,1900):duration,gravity=1550,restitution=.34,angularDamping=1.1;
  resultPromise.then(result=>{if(!result||!["heads","tails"].includes(result.side))throw new Error("Сервер вернул неизвестную сторону монеты.");apiResult=result;const turns=9+Math.floor(Math.random()*4);target=turns*TAU+(result.side==="tails"?Math.PI:0);settleAt=Math.max(start+total*.78,performance.now());}).catch(error=>{failed=error;});
  function tick(now){
   const elapsed=now-start,t=Math.min(1,elapsed/total),dt=Math.min(.032,Math.max(0,(now-last)/1000));last=now;
   if(failed){reject(failed);return;}
   if(target===null||now<settleAt){
    vy-=gravity*dt;height+=vy*dt;
    if(height<0){height=0;if(vy< -65)vy=-vy*restitution;else vy=0;}
    omega*=Math.exp(-angularDamping*dt*.48);theta+=omega*dt;
    if(target===null&&t>=.78)omega=Math.max(2.4,omega);
    const fade=Math.min(1,t*3);tilt=(Math.sin(elapsed*.009)*.22+Math.sin(elapsed*.014)*.12)*(1-fade*.7);roll=Math.sin(elapsed*.011)*.13*(1-fade*.65);
   }else{
    const settleT=Math.min(1,(now-settleAt)/720),error=target-theta,torque=54*error-15*omega;
    omega+=torque*dt;theta+=omega*dt;height+=(0-height)*Math.min(1,dt*13);
    height+=Math.max(0,Math.sin(settleT*Math.PI*2))*5*(1-settleT)*dt*4;
    tilt+=(0-tilt)*Math.min(1,dt*10);roll+=(0-roll)*Math.min(1,dt*10);
    if(settleT>.965){theta=target;omega=0;height=0;tilt=0;roll=0;settled=true;}
   }
   frame(coin,height,theta,tilt,roll);
   if(settled&&apiResult){frame(coin,0,target,0,0);resolve(apiResult);return;}
   requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
 });
}