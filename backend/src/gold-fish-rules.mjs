// Multipliers in hundredths. Keep the agreed ladder for rounds already in progress.
export const depths = [5,15,30,50,80,120,180,250];
export const factors = [105,130,170,235,360,625,1250,3000];
const previous = [110,140,185,260,400,700,1400,3500];
export const initial = () => ({
  version:0, level:0, active:false, factor:0, payout:0, gold:false, goldLevel:0, ladder:2
});

export function ladderFor(state){
  const base=state.active && !state.ladder ? previous : factors;
  if(!state.active || !state.goldLevel)return base;
  return base.map((value,i)=>i+1>=state.goldLevel?2*value:value);
}

// Apply the margin once at cast. Before gold, 25 catches yield 26 units.
// After gold the displayed ladder already includes the one-time bonus.
export function odds(state){
  const level=state.active?state.level:0;
  const current=level?state.factor:88;
  const next=ladderFor(state)[level];
  return level&&state.goldLevel?[current,next]:[current*25,next*26];
}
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
    s={...initial(),stake,auto,active:true};
  }else{
    check(action==="dive" || action==="take");
    s={...prev};
  }
  s.version=version+1;
  if(action!=="take"){
    const [hits,total]=odds(s);
    s.level++;
    if(random(total)>=hits) return {...s,active:false,factor:0,gold:false,goldLevel:0};
    s.gold=!s.goldLevel && random(25)===0;
    if(s.gold)s.goldLevel=s.level;
    s.factor=ladderFor(s)[s.level-1];
    if(s.level<depths.length && s.level!==s.auto) return s;
  }
  return {...s,active:false,payout:s.stake/100*s.factor};
}
