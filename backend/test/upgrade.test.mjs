import test from "node:test";
import assert from "node:assert/strict";
import {roll,arcDegrees,dialAngle} from "../src/upgrade-rules.mjs";

for(const [x,expected] of [[2,40],[3,25],[5,16],[10,7],[30,1]]){
  test("Upgrade ×"+x+" payout, odds and pointer",()=>{
    for(const offset of [0,5000,9999]){
      let wins=0;
      for(let ticket=0;ticket<100;ticket++){
        const r=roll({x,stake:1234},1234,n=>n===100?ticket:offset);
        assert.ok(r.angle>=0&&r.angle<360);
        const inside=Math.min(r.angle,360-r.angle)<180/x;
        assert.equal(arcDegrees(x),360*expected/100);
        const shown=dialAngle(r);
        assert.equal(Math.min(shown,360-shown)<arcDegrees(x)/2,inside);
        if(inside)wins++;
        assert.equal(r.payout,inside?x*1234:0);
      }
      assert.equal(wins,expected);
    }
  });
}
test("Upgrade rejects malformed multipliers, fractional or excessive stakes",()=>{
  for(const [x,stake] of [[2,0],[2,1000.5],[3,-1000],[5,1e9+1],[4,1000],["2",1000]]){
    assert.throws(()=>roll({x,stake},1e10,()=>0),{status:400});
  }
});
