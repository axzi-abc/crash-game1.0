// Target and result are hundredths. Whole-coin stakes avoid payout rounding.
export function roll({stake,target,turbo},balance,random){
  if(!Number.isInteger(target)||target<110||target>100000||
    !Number.isSafeInteger(stake)||stake%100||stake<1000||stake>1e9||stake>balance||
    typeof turbo!=="boolean"){
    throw Object.assign(new Error("Проверьте цель, ставку и баланс"),{status:400});
  }
  // Exactly 88 million tickets qualify out of target * 1 million.
  const ticket=random(target*1e6)+1;
  const result=Math.min(100000,Math.max(100,Math.floor(88e6*target/ticket)));
  const payout=result>=target?stake/100*target:0;
  return {stake,target,result,payout,duration:turbo?900:1800};
}
export function history(previous,round){
  return [{result:round.result,won:round.payout>0},...previous].slice(0,15);
}
