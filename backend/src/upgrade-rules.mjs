// Receipts use the original payout scale so saved rounds remain compatible.
// Pick the outcome first, then a point safely inside the corresponding arc.
export const chances = Object.freeze({2:40,3:25,5:16,10:7,30:1});
export const duration = 3200;
export const maxStake=1e9;
export const arcDegrees=x=>360/x;
export function roll({stake,x},balance,random){
  if(!Number.isInteger(x)||!Object.hasOwn(chances,x)||
     !Number.isSafeInteger(stake)||stake<1000||stake>maxStake||stake>balance){
    throw Object.assign(new Error("Проверьте ставку и баланс"),{status:400});
  }
  const win=random(100)<chances[x];
  const edge=arcDegrees(x)/2;
  const from=win?-edge:edge;
  const to=win?edge:360-edge;
  const angle=from+1.5+(to-from-3)*random(10000)/10000;
  return {x,stake,payout:win?stake*x:0,angle:(angle+360)%360};
}
