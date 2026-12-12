export const safeCount = Object.freeze({easy:3,normal:2,hard:1});
export const floors = 9;
export function multiplier(mode, floor) {
  return floor ? 88 * 4 ** floor / (100 * safeCount[mode] ** floor) : 0;
}
export function payout(stake, mode, floor) {
  // Round once, in cents. All intermediate integers stay below 2^53.
  return Math.round(stake * 88 * 4 ** floor / (100 * safeCount[mode] ** floor));
}
function check(ok, message, status = 409) {
  if (!ok) throw Object.assign(new Error(message), {status});
}
export function start(previous, balance, input, id, random) {
  const {mode,stakeCents,roundId,target=null} = input;
  check(target===null || (Number.isInteger(target)&&target>=1&&target<=floors),"Выберите этаж вывода",400);
  check(typeof mode === "string" && Object.hasOwn(safeCount,mode), "Выберите сложность",400);
  check(Number.isSafeInteger(stakeCents) && stakeCents >= 1000 && stakeCents <= 1e9,"Ставка от 10 до 10 000 000 ₵",400);
  check(roundId === (previous?.id ?? null) && previous?.phase !== "playing","Раунд изменился");
  check(balance >= stakeCents,"Недостаточно монет");
  const rows = Array.from({length:floors},()=>{
    const cols = [0,1,2,3];
    for(let i=0;i<safeCount[mode];i++){
      const j = i + random(4-i);
      [cols[i],cols[j]] = [cols[j],cols[i]];
    }
    return {safe:cols.slice(0,safeCount[mode]),choice:null};
  });
  return {id,mode,stakeCents,target,rows,floor:0,phase:"playing"};
}
export function move(r,action,{roundId,floor,column}) {
  check(r?.phase==="playing" && roundId===r.id && floor===r.floor,"Ход уже обработан или раунд изменился");
  if(action==="finish"){
    check(floor>0,"Сначала пройдите первый этаж");
    r.phase="finished";
  } else {
    check(action==="pick" && Number.isInteger(column) && column>=0 && column<4,"Выберите клетку",400);
    const row=r.rows[floor];
    row.choice=column;
    if(!row.safe.includes(column)) r.phase="lost";
    else if(++r.floor===floors) r.phase="won";
    else if(r.floor===r.target) r.phase="finished";
  }
}
export function view(r,balanceCents){
  if(!r) return {phase:"idle",balanceCents,roundId:null,floor:0,history:[],stakeCents:0,payoutCents:0};
  const {id,mode,stakeCents,phase,floor,rows}=r;
  const history=rows.slice(0,floor+Number(phase==="lost")).map(row=>({selected:row.choice,safe:row.safe}));
  return {roundId:id,target:r.target,mode,stakeCents,phase,floor,history,balanceCents,
    payoutCents:floor && phase!=="lost" ? payout(stakeCents,mode,floor) : 0};
}
