// Factors in hundredths. A stake in whole coins makes each payout exact in cents.
export const depths = [5,15,30,50,80,120,180,250];
export const factors = [110,140,185,260,400,700,1400,3500];
export const initial = () => ({version:0, level:0, active:false, factor:0, payout:0, gold:false});

// Conditional on catching a fish, 24 ordinary outcomes + one double yield
// 26 units per 25 catches. Apply the 12% margin only on the first cast.
export const odds = level => [(level ? factors[level-1] : 88)*25, factors[level]*26];
function check(ok){
  if(!ok) throw Object.assign(new Error("Проверьте ставку и состояние раунда"),{status:409});
}
export function step(prev,balance,input,random){
  const {action,version,stake,auto}=input;
  check(version===prev.version);
  let s;
  if(!prev.active){
    check(action==="cast" && Number.isInteger(stake) && stake%100===0 &&
      stake>=1000 && stake<=1e9 && stake<=balance);
    check(Number.isInteger(auto) && auto>=0 && auto<=depths.length);
    s={...initial(),stake,auto};
  }else{
    check(action==="dive" || action==="take");
    s={...prev};
  }
  s.version=version+1;
  if(action!=="take"){
    const [hits,total]=odds(s.level);
    s.level++;
    if(random(total)>=hits) return {...s,active:false,factor:0};
    s.gold=random(25)===0;
    s.factor=factors[s.level-1]*(s.gold?2:1);
    if(!s.gold && s.level<depths.length && s.level!==s.auto) return {...s,active:true};
  }
  return {...s,active:false,payout:s.stake/100*s.factor};
}
