import test from "node:test";
import assert from "node:assert/strict";
import {initial,step,depths,factors,odds,ladderFor} from "../src/gold-fish-rules.mjs";
const cast={action:"cast",stake:1100,auto:0,version:0};
const lucky=()=>1;
test("Gold Fish: exact expected value for every stopping depth, including gold",()=>{
  let s=initial();
  for(let i=0;i<depths.length;i++){
    const [hits,total]=odds(s);
    const input=i?{action:"dive",version:s.version}:cast;
    const loss=step(s,1100,input,()=>hits);
    assert.equal(loss.active,false);
    assert.equal(loss.payout,0);
    assert.throws(()=>step(loss,1100,{action:"take",version:loss.version},lucky));
    const gold=step(s,1100,input,()=>0);
    assert.equal(gold.active,i<depths.length-1);
    assert.equal(gold.payout,gold.active?0:22*factors[i]);
    const bank=gold.active?step(gold,0,{action:"take",version:gold.version},lucky):gold;
    assert.equal(bank.payout,22*factors[i]);
    if(gold.active){
      const [hit,all]=odds(gold);
      const dive={action:"dive",version:gold.version};
      const next=step(gold,0,dive,()=>0);
      assert.equal(next.gold,false);
      assert.equal(next.factor,2*factors[i+1]);
      assert.equal(next.factor*hit,all*gold.factor);
      const lost=step(gold,0,dive,()=>hit);
      assert.equal(lost.payout,0);
      assert.equal(lost.active,false);
      assert.equal(lost.goldLevel,0);
    }
    assert.throws(()=>step(gold,1100,input,lucky));
    const ordinary=step(s,1100,input,n=>n===25?24:hits-1);
    const paid=ordinary.active?step(ordinary,0,{action:"take",version:ordinary.version},lucky):ordinary;
    assert.equal(paid.payout,11*factors[i]);
    assert.equal(hits*(24*paid.payout+bank.payout),25*total*11*(s.factor||88));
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
async function clientFixture(accountApi,animate=()=>{}){
  const noop=()=>{};
  const el=()=>({
    value:"0",firstChild:{},setAttribute:noop,classList:{toggle(){}},add(){},append(a,b){this.firstChild=a;this.lastChild=b},
    querySelector:()=>el()
  });
  const nodes={},listeners={};
  const getElementById=id=>nodes[id]??=el();
  getElementById("stake").value="10";
  let next;
  const listen=(k,fn)=>listeners[k]=fn;
  const document={addEventListener:listen,getElementById,createElement:el,createTextNode:el,querySelector:el};
  const client=readFileSync(new URL("../../js/gold-fish.js",import.meta.url),"utf8").replace(/^import .*$/gm,"");
  vm.runInNewContext(client,{
    window:{Telegram:{WebApp:{ready:noop,expand:noop}},addEventListener:(k,fn)=>listeners[k]=fn},
    setTimeout(fn){assert.equal(next,undefined);next=fn;return fn},clearTimeout(){next=undefined},
    document,
    audio:noop,restore:noop,setModel:noop,animate,Option:class{},hasTelegramAccount:()=>true,
    initial,step,factors,depths,ladderFor,accountApi
  });
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  await flush();
  return {nodes,document,listeners,flush,pending:()=>!!next,
    async tick(){const fn=next;next=undefined;fn();await flush()},
    start(rounds,depth){
      nodes["series"+rounds].onclick();
      nodes.auto.value=String(depth);nodes.auto.onchange();
      nodes.play.onclick();nodes.play.onclick();
      return flush();
    }
  };
}
test("Gold Fish client: double taps, lost responses and offline reconnect",async()=>{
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
  const {nodes,listeners,flush}=await clientFixture(accountApi);
  nodes.play.onclick();nodes.play.onclick();await flush();
  assert.equal(posts,1);
  assert.equal(nodes.take.disabled,false);
  assert.equal(balance,9000);
  nodes.take.onclick();nodes.take.onclick();await flush();
  assert.equal(nodes.play.textContent,"Обновить");
  assert.equal(nodes.take.disabled,true);
  offline=false;listeners.online();await flush();
  assert.equal(posts,2);
  assert.equal(balance,10050);
  assert.equal(nodes.balance.textContent,"100,5 ₵");
  assert.equal(nodes.play.textContent,"Забросить");
});

async function simulate({balance=10000,random=lucky,drop=false,animate}={}){
  const moves=[];
  let state=initial();
  const ui=await clientFixture(async(path,opts)=>{
    if(opts.method==="POST"){
      const input=JSON.parse(opts.body);
      moves.push(input.action);
      state=step(state,balance,input,random);
      balance+=state.payout-(input.action==="cast"?state.stake:0);
      if(drop===true||drop===moves.length)throw new Error("response dropped");
    }
    return {state,balance};
  },animate);
  return {...ui,moves,balance:()=>balance};
}
test("Gold Fish series: every target, exact stakes, dives and automatic payouts",async()=>{
  for(let n=1;n<=depths.length;n++){
    const ui=await simulate();
    await ui.start(5,n);
    while(ui.pending()){assert.ok(ui.moves.length<5*n);await ui.tick()}
    assert.deepEqual(ui.moves,Array(5).fill(["cast",...Array(n-1).fill("dive")]).flat());
    assert.equal(ui.balance(),10000+5*(10*factors[n-1]-1000));
    assert.equal(ui.nodes.play.textContent,"Забросить");
  }
});
test("Gold Fish series: gold, sharks, insufficient funds and missing depth",async()=>{
  const ui=await simulate({random:()=>0});
  await ui.start(5,8);
  assert.equal(ui.balance(),9000);
  assert.equal(ui.nodes.factor.textContent,"×2,10");
  assert.match(ui.nodes.next.textContent,/×2,60/);
  for(let i=1;i<40;i++)await ui.tick();
  assert.equal(ui.moves.length,40);
  assert.equal(ui.moves.filter(m=>m==="cast").length,5);
  assert.equal(ui.balance(),10000+5*(20*factors[7]-1000));
  assert.equal(ui.pending(),false);
  const lost=await simulate({random:n=>n-1,balance:2000});
  await lost.start(10,0);
  assert.equal(lost.moves.length,0);
  await lost.start(10,4);
  await lost.tick();
  assert.equal(lost.balance(),0);
  assert.equal(lost.pending(),false);
  assert.equal(lost.nodes.play.disabled,true);
});
test("Gold Fish series: stop, background, offline and lost response leave a manual catch",async()=>{
  for(const event of ["stop","pagehide","offline","hidden","drop"]){
    const ui=await simulate({drop:event==="drop"});
    await ui.start(10,4);
    if(event==="stop")ui.nodes.take.onclick();
    else if(event==="hidden"){ui.document.hidden=true;ui.listeners.visibilitychange();ui.document.hidden=false}
    else if(event!=="drop")ui.listeners[event]();
    assert.equal(ui.pending(),false);
    assert.equal(ui.nodes.take.disabled,false);
    ui.nodes.take.onclick();await ui.flush();
    assert.deepEqual(ui.moves,["cast","take"]);
    assert.equal(ui.balance(),10050);
  }
  let finish;
  const ui=await simulate({animate:()=>new Promise(resolve=>{finish=resolve})});
  await ui.start(5,3);
  ui.nodes.take.onclick();
  finish();await ui.flush();
  assert.equal(ui.pending(),false);
  assert.equal(ui.nodes.take.disabled,false);
  assert.deepEqual(ui.moves,["cast"]);
});

test("Gold Fish series: stop between casts never debits the next stake",async()=>{
  const ui=await simulate();
  await ui.start(50,1);
  assert.equal(ui.pending(),true);
  ui.nodes.take.onclick();
  assert.equal(ui.pending(),false);
  assert.deepEqual(ui.moves,["cast"]);
  assert.equal(ui.balance(),10050);
});

test("Gold Fish: active rounds retain prices until the next cast",()=>{
  const existing={version:6,level:2,active:true,stake:1000,factor:140,auto:0,payout:0,gold:false};
  const next=step(existing,0,{action:"dive",version:6},lucky);
  assert.equal(next.factor,185);
  const bank=step(next,0,{action:"take",version:7},lucky);
  assert.equal(bank.payout,1850);
  assert.equal(step(bank,1850,{...cast,version:8},lucky).factor,105);
});

test("Gold Fish: mid-round gold, one auto payout and no stale bonus on next cast",async()=>{
  let catches=0,finish;
  const ui=await simulate({
    random:n=>n===25&&++catches===2?0:1,
    animate:s=>s.payout?new Promise(resolve=>{finish=resolve}):undefined
  });
  await ui.start(1,3);
  await ui.tick();
  assert.equal(ui.nodes.factor.textContent,"×2,60");
  assert.equal(ui.balance(),9000);
  await ui.tick();
  assert.equal(ui.nodes.balance.textContent,"90 ₵");
  assert.equal(ui.pending(),false);
  finish();await ui.flush();
  assert.equal(ui.nodes.balance.textContent,"124 ₵");
  assert.equal(ui.nodes.factor.textContent,"×3,40");
  assert.match(ui.nodes.status.textContent,/С бонусом · 34 ₵/);
  await ui.start(1,3);
  assert.equal(ui.nodes.factor.textContent,"×1,05");
  assert.equal(ui.balance(),11400);
});
test("Gold Fish: losing the response after a golden payout cannot replay the series",async()=>{
  const ui=await simulate({random:()=>0,drop:2});
  await ui.start(50,2);
  await ui.tick();
  ui.listeners.online();await ui.flush();
  assert.deepEqual(ui.moves,["cast","dive"]);
  assert.equal(ui.balance(),11600);
  assert.equal(ui.nodes.balance.textContent,"116 ₵");
  assert.equal(ui.pending(),false);
});
test("Gold Fish: 50 automated casts with gold at the target, then full stop",async()=>{
  let catches=0;
  const ui=await simulate({random:n=>n===25&&++catches%8===0?0:1});
  await ui.start(50,8);
  for(let i=1;i<400;i++)await ui.tick();
  assert.equal(ui.moves.filter(action=>action==="cast").length,50);
  assert.equal(ui.balance(),10000+50*(60000-1000));
  assert.equal(ui.pending(),false);
  assert.equal(ui.nodes.play.textContent,"Забросить");
});
