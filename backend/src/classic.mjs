import {randomInt} from 'node:crypto';

// One paying horizontal row at most. Weights per 10,000 tickets.
export const prizes = [
  // symbol, payout, paid, free
  ['cherry',1,2620,2600],
  ['lemon',2,1200,1200],
  ['grape',3,500,600],
  ['melon',4,300,350],
  ['seven',12,13,50]
];
export const bonusTickets=100;
export const spins=()=>randomInt(9,13);
const fruit=()=>prizes[randomInt(prizes.length)][0];

export function locks(saved){
  // Old 5-column saves used the inner three columns. Keep the highest X per row.
  const rows=new Map();
  for(const m of saved){
    const row=Math.floor(m.index/(m.classic?3:5));
    if(row<0||row>2||![2,3,5].includes(m.value)||rows.get(row)?.value>=m.value)continue;
    rows.set(row,{index:row*3+(m.classic?m.index%3:m.index%5-1),value:m.value,classic:true});
  }
  return [...rows.values()];
}

export function deal(unit,free,saved,ticket=randomInt(10000),row=randomInt(3)){
  const markers=free?locks(saved):[];
  const available=[0,1,2].filter(r=>!markers.some(m=>Math.floor(m.index/3)===r));
  if(free&&available.length&&randomInt(100)<38){
    markers.push({classic:true,index:3*available[randomInt(available.length)]+randomInt(3),value:randomInt(4)?2:3});
  }
  const scatter=!free&&ticket<bonusTickets;
  if(!free)ticket-=bonusTickets;
  const prize=scatter?null:prizes.find(p=>(ticket-=p[free?3:2])<0);
  const x=markers.find(m=>Math.floor(m.index/3)===row)?.value||1;
  // A locked row multiplies the award and divides its frequency equally.
  const win=prize&&randomInt(x)===0;
  const grid=Array.from({length:3},(_,r)=>{
    const lock=markers.find(m=>Math.floor(m.index/3)===r);
    const cells=[fruit(),fruit(),fruit()];
    if(win&&r===row)cells.fill(prize[0]);
    else {
      const [a,b]=[0,1,2].filter(c=>c!==lock?.index%3);
      if(cells.every(v=>v===cells[a])||lock&&cells[a]===cells[b])
        cells[b]=prizes.filter(p=>p[0]!==cells[a])[randomInt(4)][0];
    }
    if(lock)cells[lock.index%3]='x'+lock.value;
    return cells;
  });
  if(!free){
    const positions=Array.from({length:9},(_,i)=>i).filter(i=>!win||Math.floor(i/3)!==row);
    const count=scatter?3:randomInt(10)<3?randomInt(1,3):0;
    for(let i=0;i<count;i++){
      const index=positions.splice(randomInt(positions.length),1)[0];
      grid[Math.floor(index/3)][index%3]='bonus';
    }
  }
  const multiplier=win?prize[1]*x:0;
  return {grid,markers,awardedFreeSpins:scatter?spins():0,winRow:win?row:null,
    jackpot:!!win&&prize[0]==='seven',multiplier,payoutCents:unit*multiplier};
}
