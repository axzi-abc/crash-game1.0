import test from "node:test";
import assert from "node:assert/strict";
import {advance,initial,layoutFor,upgrade,settle} from "../src/frontier-rules.mjs";

const theme = "frontier";
const center = [1,2,3,6,7,8,11,12,13];
const play = (state,action) => advance(state,1000000,{version:state.version,action,amount:100000},()=>0,theme);

test("West has ten five-reel lines and triggers a series on BONUS",()=>{
  const {lines} = layoutFor(theme);
  assert.equal(new Set(lines.map(String)).size,10);
  assert.ok(lines.every(line=>line.length===5 && line.every(i=>i>=0 && i<3)));
  assert.equal(settle(Array(15).fill(0),1000).payout,20000);
  const r = play(initial(theme),"spin");
  assert.equal(r.grid.length,15);
  assert.equal(r.state.left,9);
});

test("West locks persist through the ninth spin and then clear",()=>{
  let {state} = play(initial(theme),"buy");
  for(let i=1;i<=9;i++){
    const r = play(state,"free");
    assert.deepEqual(r.grid.flatMap((s,j)=>s===-2?[j]:[]),center.slice(0,i));
    state = r.state;
  }
  assert.deepEqual(state.locks,{});
  assert.ok(state.grid.every(s=>s>=0));
});

test("West preserves the central square and progress across saved layouts",()=>{
  const old = {...initial(),cols:6,left:6,total:12,unit:500,earned:2000,locks:{7:2,14:5,21:3},grid:Array(30).fill(1)};
  for(const [i,x] of Object.entries(old.locks)) old.grid[i]=-x;
  const next = upgrade(old,theme);
  assert.deepEqual(next.locks,{1:2,7:5,13:3});
  assert.deepEqual(next.grid,next.grid.map((_,i)=>-next.locks[i]||1));
  assert.deepEqual([next.grid.length,next.left,next.earned,next.unit],[15,6,2000,500]);
  assert.deepEqual(upgrade(next,theme),next);
  const portrait = {...old,cols:5,grid:Array(30).fill(1),locks:{6:2,12:5,18:3}};
  for(const [i,x] of Object.entries(portrait.locks)) portrait.grid[i]=-x;
  assert.deepEqual(upgrade(portrait,theme),next);
  assert.deepEqual(upgrade({...next,cols:undefined},theme),next);
  assert.equal(play(next,"free").grid[7],-5);
});

for (const game of ["atlantis","nova"]) {
  test(game+" has a centered 3x3 lock zone on five reels",()=>{
    const {lines,middle} = layoutFor(game);
    assert.deepEqual(middle,[6,7,8,11,12,13,16,17,18]);
    assert.equal(new Set(lines.map(String)).size,10);
    assert.ok(lines.every(line=>line.length===5 && line.every(i=>i>=0 && i<5)));
    const spin = (state,action)=>advance(state,10000,{action,amount:1000,version:state.version},()=>0,game);
    let {state} = spin(initial(game),"spin");
    assert.equal(state.grid.length,25);
    assert.equal(state.left,9);
    for(let i=1;i<=9;i++){
      const r = spin(state,"free");
      assert.deepEqual(r.grid.flatMap((s,j)=>s===-2?[j]:[]),middle.slice(0,i));
      state = r.state;
    }
    assert.deepEqual(state.locks,{});
    assert.ok(state.grid.every(s=>s>=0));
    const old = {...initial(game),cols:6,left:4,earned:321,locks:{7:2,14:5,21:3},grid:Array(30).fill(1)};
    for(const [i,x] of Object.entries(old.locks)) old.grid[i]=-x;
    const saved = upgrade(old,game);
    assert.deepEqual(saved.locks,{6:2,12:5,18:3});
    assert.deepEqual(saved.grid,Array.from({length:25},(_,i)=>-saved.locks[i]||1));
    assert.deepEqual([saved.left,saved.earned],[4,321]);
    assert.deepEqual(upgrade(saved,game),saved);
    assert.equal(spin(saved,"free").grid[12],-5);
  });
}
