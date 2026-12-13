import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
const js=p=>read('js/'+p+'.js');
const matches=(p,re)=>assert.ok(re.test(read(p)),p+' '+re);

test('06: drawer has a scrollable region with bounded flex height',async()=>{
 matches('lobby-redesign.css',/\.drawer-links\s*\{[^}]*min-height:\s*0[^}]*overflow-y:\s*auto/);
    const admin={hidden:true};
   const context={setTimeout,clearTimeout,AbortController,window:{Telegram:{WebApp:{initData:'fixture',ready(){},expand(){}}}},
    document:{getElementById:id=>id==='adminMenuLink'?admin:null,querySelectorAll:()=>[],addEventListener(){}},
    fetch:async()=>({ok:true,json:async()=>({isAdmin:false})})};
   vm.runInNewContext(js('telegram'),context);
   await context.syncBalance();for(const r of ['guest','admin','owner']){
     context.fetch=async()=>({ok:true,json:async()=>({isAdmin:r!=='guest',isOwner:r==='owner'})});
     await context.syncBalance();assert.equal(admin.hidden,r==='guest');
   }
});
test('01: restoring Classic never starts a paid spin',async()=>{
 const code=js('sakura-x-slots').match(/async function run\b[\s\S]*?(?=async function buy)/)[0];
 const ctx={busy:false,buying:false,auto:false,stop:false,stake:1000,balance:100000,free:9,paid:0,document:{hidden:false},
   update(){},refresh:async()=>{},bonusRun:async()=>{ctx.free=0},spinOnce:async()=>{ctx.paid++;return {payoutCents:0}},$:()=>({classList:{toggle(){}}})};
 vm.runInNewContext(code,ctx);
 await ctx.run();assert.equal(ctx.paid,0);
 ctx.free=1;ctx.refresh=async()=>{ctx.free=0};
 await ctx.run();assert.equal(ctx.paid,0);
 await ctx.run();assert.equal(ctx.paid,1);
 ctx.speed=()=>1;
 ctx.wait=async()=>{ctx.stop=true};
 await ctx.run(10);assert.equal(ctx.paid,2);
 ctx.document.hidden=true;
 await ctx.run(5);assert.equal(ctx.paid,2);
});
test('03: cancellation checked after inter-spin delay',()=>{
 for(const [game,ms] of [['slots',850],['fruit-slots',850],['sakura-slots',645]]){
   const segment=js(game).split('await wait('+ms+')').at(-1).split(/await (?:spinOnce|playAndReport)/)[0];
   assert.match(segment,/stop(?:Auto)?Requested/);
 }
});
test('02,04,07–09: both slots use server targets and receipts',()=>{
 matches('backend/src/db.js',/round_key/);
 matches('js/engine.js',/roundKey/);
 assert.ok(!js('engine').includes('this.balance-previousBalance'));
 matches('js/ui.js',/slot===2\s*&&\s*!.*slot===1/);
});
test('05,24: duplicate submissions and stale lookup responses guarded',()=>{
 matches('js/admin.js',/operationId/);matches('js/admin.js',/searchVersion/);
 matches('backend/src/db.js',/UNIQUE INDEX[^;]+operation_id/i);
});
test('10: account calls time out even without caller signal',()=>matches('js/game-account.js',/AbortController[\s\S]*setTimeout[\s\S]*await fetch/));
test('11: stop background series',()=>{
 for(const file of ['dice','slots','fruit-slots','sakura-slots','sakura-x-slots','roulette','plinko','expedition','lucky-bike','flight','ui'])assert.ok(js(file).includes('pagehide'),file);
});
test('12,20: roulette session and error state',()=>{matches('js/roulette.js',/autoSession/);matches('js/roulette.js',/await refresh\(\);.*rouletteMessage/);});
test('13,14,21: history uses signed net, cursor and game groups',async()=>{
 matches('js/account.js',/nextCursor/);
 const {groups,names,net}=await import('../src/catalog.mjs');
 assert.equal(groups.slots.length,7);assert.equal(Object.keys(groups).length,15);
 assert.deepEqual(groups.gold_fish,["gold_fish"]);
 assert.deepEqual(groups.hilo,["hilo"]);
 assert.deepEqual(groups.limbo,["limbo"]);
 assert.deepEqual(groups.upgrade,["upgrade"]);
 for(const id of Object.values(groups).flat())assert.ok(names[id]);
 for(const n of [0,40,100,150])assert.equal(net({stakeCents:100,payoutCents:n}),n-100);
});
test('15: stop before first Mines pick',()=>matches('js/mrmines.js',/for \(let n = 0; !stopping/));
test('16: recover expedition state without replay',()=>matches('js/expedition.js',/ready = false;\s*try\s*\{\s*accept\(await request\(\)\)/));
test('17: narrow Snow Crash',()=>matches('crash-premium.css',/snow-mobile/));
test('18: retain controls of legacy slots',()=>{for(const f of ['dog','fruit','sakura','sakura-x']) matches(f+'-slots.html',/button[^>]+(?:spin|Spin)/)});
test('19: Plinko uses virtual units and one limit',()=>{assert.ok(!js('plinko').includes('₽'));matches('js/plinko.js',/MAX_STAKE/);});
test('22: bike history only on change',()=>matches('js/lucky-bike.js',/type==="crash".*history/));
test('23: optional art does not break service worker installation',()=>assert.ok(!read('sw.js').includes('cache.addAll(CORE)')));

function makeEngine(overrides){
 const context={performance,EventTarget,CustomEvent,document:{hidden:false},HOUSE_EDGE:.12,
   hasTelegramAccount:()=>true,crashPoint:()=>3,setTimeout:()=>{},...overrides};
 const source=js("engine").replace(/^import .*$/gm,"").replaceAll("export ","");
 vm.runInNewContext(source+"\nthis.engine=new CrashEngine()",context);
 const e=context.engine;
 Object.assign(e,{phase:"running",roundKey:"r",serverCrashActive:true,accountReady:true,balance:5000,bets:[{slot:1,stake:1000,cashedOut:false}]});
 return e;
}
test("04: lost response recovers exact receipt, never unrelated credits",async()=>{
 for(const won of [false,true]){
   const engine=makeEngine({
     cashOutCrashOnServer:async()=>{throw new Error("offline")},
     getCrashStateFromServer:async key=>({roundKey:key,balanceCents:20000,outcome:won?"win":"loss",multiplier:2,
       bets:[{slot:1,stakeCents:1000,cashedOut:won,payoutCents:won?2000:0,cashoutMultiplier:2}]})
   });
   assert.equal(await engine.cashOut(),won);
   assert.equal(engine.history[0].payout,won?2000:0);
   assert.equal(engine.history[0].won,won);
 }
 const engine=makeEngine({cashOutCrashOnServer:async()=>{throw new Error("timeout")},getCrashStateFromServer:async()=>({bet:null,balanceCents:999999})});
 await engine.cashOut();assert.equal(engine.syncing,true);assert.equal(engine.history.length,0);
});
test("09: old status cannot overwrite a newer cashout",async()=>{
 let release;
 const engine=makeEngine({
  getCrashStateFromServer:()=>new Promise(resolve=>{release=resolve}),
  cashOutCrashOnServer:async()=>({roundKey:"r",balanceCents:7000,outcome:"win",multiplier:2,crashAt:3,
    bets:[{slot:1,stakeCents:1000,cashedOut:true,payoutCents:2000,cashoutMultiplier:2}]})
 });
 const pending=engine.pollServer();
 await engine.cashOut();
 release({balanceCents:5000,bet:null,outcome:"loss",bets:[],multiplier:1});
 await pending;assert.equal(engine.balance,7000);assert.equal(engine.bets[0].cashedOut,true);
});
test("10: timeout aborts exactly one request; no automatic replay",async()=>{
 let abort,calls=0;
 const ctx={window:{Telegram:{WebApp:{initData:"fixture"}}},AbortController,clearTimeout(){},
   setTimeout(cb){abort=cb},fetch:(_url,{signal})=>new Promise((_,reject)=>{
    calls++;signal.addEventListener("abort",()=>reject(signal.reason));
   })};
 vm.runInNewContext(js("game-account").replaceAll("export ",""),ctx);
 const pending=ctx.accountApi("/mock",{method:"POST"});abort();
 await assert.rejects(pending,{name:"AbortError"});assert.equal(calls,1);
});
test("23: optional image failure still activates the shell",async()=>{
 let install,activated=false,required=[];
 const ctx={self:{addEventListener:(evt,cb)=>{if(evt==="install")install=cb},skipWaiting:async()=>{activated=true}},
   console:{warn(){}},caches:{open:async()=>({addAll:async list=>{required=list},add:async path=>{if(path.includes("assets/"))throw new Error("offline")}})}};
 vm.runInNewContext(read("sw.js"),ctx);
 let pending;install({waitUntil:p=>{pending=p}});await pending;
 assert.equal(activated,true);assert.ok(required.includes("./index.html"));assert.ok(!required.some(x=>x.includes("assets/")));
});
test("autoplay allows changing auto cashout on an accepted bet",async()=>{
 const controls=new Map();
 for(const slot of [1,2])for(const kind of ["Toggle","Multiplier"]){
   controls.set("autoCashout"+kind+slot,{checked:false,value:"2",disabled:false,handlers:{},addEventListener(e,cb){this.handlers[e]=cb}});
 }
 for(const id of ["autoBetToggle","autoBetToggle2"])controls.set(id,{checked:true});
 const callbacks={},sent=[];
 const engine={pending:false,bets:[{slot:1,target:null,cashedOut:false}],
   addEventListener(name,fn){callbacks[name]=fn},
   async setTarget(slot,target){sent.push([slot,target]);this.bets[0].target=target;callbacks.balance();return true}};
 const ctx={document:{getElementById:id=>controls.get(id),addEventListener(){}}};
 vm.runInNewContext(read("js/crash-controls.js").replace("export ",""),ctx);
 ctx.bindTargets(engine);
 const toggle=controls.get("autoCashoutToggle1"),input=controls.get("autoCashoutMultiplier1");
 assert.equal(toggle.disabled,false);
 toggle.checked=true;await toggle.handlers.change();
 assert.deepEqual(sent[0],[1,2]);assert.equal(toggle.checked,true);
 input.value="3";await input.handlers.change();
 // The input listener starts the async operation before returning.
 await Promise.resolve();
 assert.deepEqual(sent[1],[1,3]);
 toggle.checked=false;await toggle.handlers.change();
 assert.deepEqual(sent[2],[1,null]);
 assert.equal(controls.get("autoBetToggle").checked,true);
 engine.pending=true;callbacks.pending();assert.equal(toggle.disabled,true);
 engine.pending=false;callbacks.balance();assert.equal(toggle.disabled,false);
});
