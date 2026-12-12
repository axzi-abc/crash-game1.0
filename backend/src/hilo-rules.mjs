export const initial=()=>({version:0,active:false,hand:[],wins:0,skips:3,x:1,payout:0});
export const rank=card=>card%13+1;
export function next(s,action){
  const n=rank(s.hand[0]);
  const count=action==="up"?14-n:n;
  // Apply the 12% margin once. Subsequent choices have fair conditional value.
  return (s.wins?s.x:.88)*13/count;
}
function check(ok){
  if(!ok)throw Object.assign(new Error("Проверьте раунд, ставку и цель"),{status:409});
}
export function step(prev,balance,input,random){
  const {action,version,stake,auto}=input;
  check(version===prev.version);
  if(!prev.active){
    check(action==="start"&&Number.isInteger(stake)&&stake%100===0&&stake>=1000&&stake<=1e9&&stake<=balance);
    check(Number.isInteger(auto)&&(auto===0||auto>=101&&auto<=100000));
    return {...initial(),version:version+1,stake,auto,active:true,hand:[random(52)]};
  }
  const s={...prev,version:version+1};
  if(action==="take")check(s.wins>0);
  else{
    check(["skip","up","down"].includes(action));
    const card=random(52);
    s.hand=[card,...prev.hand].slice(0,25);
    if(action==="skip"){
      check(s.skips>0);
      s.skips--;
      return s;
    }
    const a=rank(prev.hand[0]),b=rank(card);
    if(action==="up"?b<a:b>a)return {...s,active:false,payout:0};
    s.x=next(prev,action);
    s.wins++;
    if(s.x<1000&&(!s.auto||s.x*100+1e-8<s.auto))return s;
  }
  // Unbiased rounding to virtual cent precision.
  const gross=s.stake*s.x;
  return {...s,active:false,payout:Math.floor(gross)+(random(1e9)<(gross%1)*1e9?1:0)};
}
