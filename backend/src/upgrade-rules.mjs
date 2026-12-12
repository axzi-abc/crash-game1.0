// Receipts use the original payout scale so saved rounds remain compatible.
// Pick the outcome first, then a point safely inside the corresponding arc.
export const chances = Object.freeze({2:40,3:25,5:16,10:7,30:1});
export const duration = 3200;
export const maxStake=1e9;
export function roll({stake,x},balance,random){
  if(!Number.isInteger(x)||!Object.hasOwn(chances,x)||
     !Number.isSafeInteger(stake)||stake<1000||stake>maxStake||stake>balance){
    throw Object.assign(new Error("Проверьте ставку и баланс"),{status:400});
  }
  const win=random(100)<chances[x];
  const edge=180/x;
  const from=win?-edge:edge;
  const to=win?edge:360-edge;
  const angle=from+1.5+(to-from-3)*random(10000)/10000;
  return {x,stake,payout:win?stake*x:0,angle:(angle+360)%360};
}

export const arcDegrees=x=>360*chances[x]/100;

// Map the receipt to the visible arc, retaining the relative landing position.
export function dialAngle({x,angle,payout}){
  const edge=180/x, visible=arcDegrees(x)/2;
  const signed=angle>180?angle-360:angle;
  const distance=Math.abs(signed);
  const position=payout ? distance*visible/edge :
    visible+(distance-edge)*(180-visible)/(180-edge);
  return (360+Math.sign(signed)*position)%360;
}
