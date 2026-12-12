import test from "node:test";
import assert from "node:assert/strict";
import {initial,step,next} from "../src/hilo-rules.mjs";
import {roll,history} from "../src/limbo-rules.mjs";
test("Limbo exact threshold across all target hundredths",()=>{
  for(let target=110;target<=100000;target++){
    const run=n=>roll({target,stake:1300,turbo:true},1300,max=>{
      assert.equal(max,target*1e6);return n;
    });
    assert.equal(run(87999999).payout,target*13);
    assert.equal(run(88000000).payout,0);
  }
  let h=[];
  for(let i=0;i<20;i++)h=history(h,{result:i,payout:i});
  assert.equal(h.length,15);assert.equal(h[0].result,19);
  for(const target of [109,100001,200.3])assert.throws(()=>roll({target,stake:1300,turbo:true},1300,()=>0));
});
test("Hilo inclusive ranks, 88% initial return and fair continuation",()=>{
  for(let a=0;a<52;a++)for(const action of ["up","down"]){
    for(const wins of [0,1]){
      const s={...initial(),wins,x:wins?2:1,hand:[a],active:true,stake:1000,auto:0};
      let sum=0;
      for(let b=0;b<52;b++){
        const r=step(s,0,{action,version:0},()=>b);
        assert.equal(r.active,action==="up"?b%13>=a%13:b%13<=a%13);
        if(r.active){assert.equal(r.x,next(s,action));sum+=r.x}
      }
      assert.ok(Math.abs(sum/52-(wins?2:.88))<1e-10);
    }
  }
});
test("Hilo skip cap, automatic payout and replay",()=>{
  let s=step(initial(),1000,{action:"start",version:0,stake:1000,auto:150},()=>6);
  for(let i=0;i<3;i++)s=step(s,0,{action:"skip",version:s.version},()=>6);
  assert.throws(()=>step(s,0,{action:"skip",version:s.version},()=>0));
  const result=step(s,0,{action:"up",version:s.version},()=>6);
  assert.ok(result.payout>1500&&!result.active);
  assert.throws(()=>step(result,0,{action:"take",version:s.version},()=>0));
});
