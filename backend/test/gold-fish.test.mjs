import test from "node:test";
import assert from "node:assert/strict";
import {initial,step,depths,factors,odds} from "../src/gold-fish-rules.mjs";
const cast={action:"cast",stake:1100,auto:0,version:0};
const lucky=()=>1;
test("Gold Fish: exact expected value for every stopping depth, including gold",()=>{
  let s=initial();
  for(let i=0;i<depths.length;i++){
    const [hits,total]=odds(i);
    const input=i?{action:"dive",version:s.version}:cast;
    const loss=step(s,1100,input,()=>hits);
    assert.equal(loss.active,false);
    assert.equal(loss.payout,0);
    assert.throws(()=>step(loss,1100,{action:"take",version:loss.version},lucky));
    const gold=step(s,1100,input,()=>0);
    assert.equal(gold.active,false);
    assert.equal(gold.payout,22*factors[i]);
    assert.throws(()=>step(gold,1100,input,lucky));
    const ordinary=step(s,1100,input,n=>n===25?24:hits-1);
    const paid=ordinary.active?step(ordinary,0,{action:"take",version:ordinary.version},lucky):ordinary;
    assert.equal(paid.payout,11*factors[i]);
    assert.equal(hits*(24*paid.payout+gold.payout),25*total*11*(s.factor||88));
    assert.equal(ordinary.active,i<depths.length-1);
    s=ordinary;
  }
});
test("Gold Fish: auto settlement, stale requests, forged payout, invalid actions",()=>{
  for(let auto=1;auto<=depths.length;auto++){
    let state=step(initial(),1100,{...cast,auto},lucky);
    assert.throws(()=>step(state,1100,cast,lucky));
    for(let i=1;i<auto;i++){
      assert.equal(state.active,true);
      assert.throws(()=>step(state,1100,{...cast,version:i},lucky));
      state=step(state,0,{action:"dive",version:i,auto:1,factor:50000,stake:9900},lucky);
    }
    assert.equal(state.payout,factors[auto-1]*11);
    assert.equal(state.active,false);
    assert.throws(()=>step(state,0,{action:"take",version:state.version},lucky));
  }
  for(const invalid of [{version:1},{action:"dive"},{stake:999},{stake:1099},{stake:1200},{stake:"1100"},{auto:-1},{auto:9},{auto:.5}])
    assert.throws(()=>step(initial(),1100,{...cast,...invalid},lucky));
});

import vm from "node:vm";
import {readFileSync} from "node:fs";
test("Gold Fish client: double taps, lost responses and offline reconnect",async()=>{
  const el=()=>({
    value:"0",classList:{toggle(){}},add(){},append(a,b){this.firstChild=a;this.lastChild=b},
    querySelector:()=>el()
  });
  const nodes={},listeners={};
  const getElementById=id=>nodes[id]??=el();
  getElementById("stake").value="10";
  let state=initial(),balance=10000,posts=0,offline=false;
  async function accountApi(path,opts){
    if(opts.method==="POST"){
      posts++;
      const input=JSON.parse(opts.body);
      state=step(state,balance,input,lucky);
      balance+=state.payout-(input.action==="cast"?state.stake:0);
      if(input.action==="take")offline=true;
      throw new Error("response dropped");
    }
    if(offline)throw new Error("offline");
    return {state,balance};
  }
  const client=readFileSync(new URL("../../js/gold-fish.js",import.meta.url),"utf8").replace(/^import .*$/gm,"");
  const noop=()=>{};
  vm.runInNewContext(client,{
    window:{Telegram:{WebApp:{ready:noop,expand:noop}},addEventListener:(k,fn)=>listeners[k]=fn},
    document:{getElementById,createElement:el,createTextNode:el,querySelector:el},
    audio:noop,restore:noop,animate:noop,Option:class{},hasTelegramAccount:()=>true,
    initial,step,factors,depths,odds,accountApi
  });
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  await flush();
  nodes.play.onclick();nodes.play.onclick();await flush();
  assert.equal(posts,1);
  assert.equal(nodes.take.disabled,false);
  assert.equal(balance,9000);
  nodes.take.onclick();nodes.take.onclick();await flush();
  assert.equal(nodes.play.textContent,"Обновить");
  assert.equal(nodes.take.disabled,true);
  offline=false;listeners.online();await flush();
  assert.equal(posts,2);
  assert.equal(balance,10100);
  assert.equal(nodes.balance.textContent,"101 ₵");
  assert.equal(nodes.play.textContent,"Забросить");
});
