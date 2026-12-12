import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prizes,bonusTickets,deal,locks} from '../src/classic.mjs';

test('Classic: all 10,000 paid tickets, 88% including bonus and 88% purchased',()=>{
  let paid=0,awards=0;
  for(let i=0;i<10000;i++){
    const r=deal(100,false,[],i);
    paid+=r.payoutCents;
    assert.equal(r.grid.flat().length,9);
    const wins=r.grid.filter(row=>row.every(x=>x===row[0])&&row[0]!=='bonus');
    assert.equal(wins.length,Number(r.multiplier>0));
    if(r.awardedFreeSpins){
      assert.ok(r.awardedFreeSpins>=9&&r.awardedFreeSpins<=12);
      assert.equal(r.grid.flat().filter(x=>x==='bonus').length,3);
      awards++;
    }
    assert.equal(r.jackpot,r.multiplier===12);
  }
  assert.equal(awards,bonusTickets);
  for(const x of [1,2,3,5]){
    const free=prizes.reduce((sum,[,pay,,weight])=>sum+pay*x*weight/x,0);
    assert.equal(free,8800);
    assert.equal(paid/100+awards*10.5*free/10000,8800);
  }
});
test('Classic: persistent X, conversion, displayed lines and cap',()=>{
  assert.deepEqual(locks([{index:2,value:2},{index:3,value:3},{index:11,value:5}]),[{index:2,value:3,classic:true},{index:6,value:5,classic:true}]);
  let saved=[];
  for(let i=0;i<3000;i++){
    const r=deal(100,true,saved);
    for(const m of saved)assert.equal(r.grid[Math.floor(m.index/3)][m.index%3],'x'+m.value);
    const wins=r.grid.filter(row=>new Set(row.filter(v=>!v.startsWith('x'))).size===1);
    assert.equal(wins.length,Number(r.payoutCents>0));
    assert.ok(r.payoutCents<=3600);
    saved=r.markers;
  }
});
