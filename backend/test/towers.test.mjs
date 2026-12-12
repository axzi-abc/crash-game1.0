import assert from "node:assert/strict";
import {start,move,view,payout,multiplier,layouts} from "../src/towers-rules.mjs";
for(const [mode,counts] of Object.entries(layouts)){
  const input={mode,stakeCents:1000,roundId:null};
  const make=()=>start(null,1000,input,"id",()=>0);
  assert.throws(()=>start(null,999,input,"id",()=>0));
  assert.throws(()=>start(make(),1000,{...input,roundId:"id"},"id2",()=>0));
  const lost=make();
  assert.throws(()=>move(lost,"finish",{floor:0,roundId:"id"}));
  move(lost,"pick",{floor:0,column:3,roundId:"id"});
  assert.equal(view(lost,0).payoutCents,0);
  assert.equal(lost.phase,"lost");
  for(let n=1;n<=9;n++){
    const r=make();
    for(let floor=0;floor<n;floor++){
      const state=view(r,0);
      assert.equal(state.history.length,floor);
      assert.ok(!("rows" in state));
      const pick={floor,column:0,roundId:"id"};
      move(r,"pick",pick);
      assert.throws(()=>move(r,"pick",pick));
    }
    const finish={floor:n,roundId:"id"};
    if(n<9)move(r,"finish",finish);
    else assert.equal(r.phase,"won");
    assert.throws(()=>move(r,"finish",finish));
    assert.ok(Math.abs(multiplier(counts,n)*counts.slice(0,n).reduce((a,c)=>a*c/4,1)-.88)<1e-12);
    assert.equal(view(r,0).payoutCents,Math.round(880/counts.slice(0,n).reduce((a,c)=>a*c/4,1)));
    assert.ok(Number.isSafeInteger(payout(1e9,counts,n)));
  }
}
console.log("Towers: 27 RTP and settlement scenarios passed");

for(const mode of Object.keys(layouts)){
  for(let target=1;target<=9;target++){
    const r=start(null,1000,{mode,target,stakeCents:1000,roundId:null},"auto",()=>0);
    for(let floor=0;floor<target;floor++){
      assert.equal(r.phase,"playing");
      move(r,"pick",{roundId:"auto",floor,column:0});
    }
    assert.equal(r.phase,target===9?"won":"finished");
    assert.equal(view(r,0).payoutCents,payout(1000,layouts[mode],target));
    assert.throws(()=>move(r,"finish",{roundId:"auto",floor:target}));
  }
}

for(const [mode,counts] of Object.entries(layouts)){
  const r=start(null,1000,{mode,stakeCents:1000,roundId:null},"id",()=>0);
  assert.deepEqual(view(r,0).counts,counts);
  assert.ok(multiplier(counts,9)<134);
  // Persisted rounds use the original safe counts, even after an upgrade.
  const legacy={easy:3,normal:2,hard:1}[mode];
  for(const row of r.rows)row.safe=[0,1,2].slice(0,legacy);
  for(let floor=0;floor<9;floor++)move(r,"pick",{roundId:"id",floor,column:0});
  assert.equal(view(r,0).payoutCents,Math.round(880*(4/legacy)**9));
}
