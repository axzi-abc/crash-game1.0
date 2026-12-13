import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {groups} from '../src/catalog.mjs';
const src=f=>readFileSync(new URL('../src/'+f,import.meta.url),'utf8');

test('isolated PostgreSQL: receipts, targets, history, adjustment and game settlements',async t=>{
 const {PGlite}=await import(process.env.PGLITE_PATH||'@electric-sql/pglite');
 const db=new PGlite();
 t.after(()=>db.close());
 const schema=src('db.js').split('await pool.query(`')[1].split('`);')[0];
 await db.exec(schema);
 await db.exec(schema);
 const id='123456';
 await db.exec("INSERT INTO users(telegram_id,first_name,balance_cents) VALUES(123456,'Test',10000000)");
 const query=async(sql,args)=>{const r=await db.query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows}};
 const pool={query,connect:async()=>({query,release(){}})};
 const balance=async()=>Number((await query("SELECT balance_cents FROM users WHERE telegram_id=123456")).rows[0].balance_cents);
 globalThis.testPool=pool;
 t.after(()=>delete globalThis.testPool);
 async function moduleFor(file,source=src(file)){
   const code=source.replace(/import\s*\{\s*pool\s*\}\s*from "\.\/db.js";/,'const pool=globalThis.testPool;')
     .replace(/"\.\/([^"]+.mjs)"/g,(_,p)=>JSON.stringify(new URL('../src/'+p,import.meta.url).href));
   return import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
 }
 const {limboRound,settleLimbos}=await moduleFor('limbo.js');
 const {hiloRound}=await moduleFor('hilo.js');
 const startBalance=await balance();
 const spin={version:0,stake:1000,target:200,turbo:false};
 const l=await limboRound(id,spin);
 assert.equal(l.balance,startBalance-1000);
 assert.equal(l.round.duration,1800);
 await assert.rejects(limboRound(id,spin));
 assert.equal((await limboRound(id)).pending,true);
 await query("UPDATE limbo_rounds SET due_at=now()-interval '10 seconds'");
 await settleLimbos();await settleLimbos();
 assert.equal((await limboRound(id)).recent.length,1);
 assert.equal(await balance(),startBalance-1000+l.round.payout);
 const h=await hiloRound(id,{version:0,stake:1000,action:"start",auto:0});
 assert.equal(h.balance,startBalance-2000+l.round.payout);
 const move={action:h.state.hand[0]%13<6?"up":"down",version:1};
 const turn=await hiloRound(id,move);
 await assert.rejects(hiloRound(id,move));
 assert.deepEqual((await hiloRound(id)).state,turn.state);
 let paid=0;
 if(turn.state.active){
   const take={action:"take",version:2};
   paid=(await hiloRound(id,take)).state.payout;
   await assert.rejects(hiloRound(id,take));
 }
 assert.equal(await balance(),h.balance+paid);
 assert.equal((await query("SELECT * FROM game_history WHERE game IN ('hilo','limbo')")).rows.length,2);
 const {goldFishRound}=await moduleFor("gold-fish.js");
 for(const auto of [0,1]){
   const before=await goldFishRound(id);
   const cast={action:"cast",version:before.state.version,stake:1200,auto};
   let r=await goldFishRound(id,cast);
   await assert.rejects(goldFishRound(id,cast));
   assert.deepEqual(await goldFishRound(id),r);
   if(auto)assert.equal(r.state.active,false);
   if(r.state.active){
     assert.equal(r.balance,before.balance-1200);
     const take={action:"take",version:r.state.version};
     r=await goldFishRound(id,take);
     await assert.rejects(goldFishRound(id,take));
   }
   assert.equal(await balance(),before.balance-1200+r.state.payout);
 }
 // Force a gold catch and successful dive only in the isolated test module.
 const fixture=src("gold-fish.js").replace('import {randomInt} from "node:crypto";','const randomInt=()=>0;');
 const {goldFishRound:catchGold}=await moduleFor("gold-fish.js",fixture);
 for(const auto of [0,2]){
   const before=await goldFishRound(id);
   const count=async()=>Number((await query("SELECT count(*) AS n FROM game_history WHERE game='gold_fish'")).rows[0].n);
   const prior=await count();
   const caught=await catchGold(id,{action:"cast",version:before.state.version,stake:1000,auto});
   assert.equal(caught.state.gold,true);
   assert.equal(caught.state.active,true);
   assert.equal(await balance(),before.balance-1000);
   assert.equal(await count(),prior);
   assert.deepEqual(await goldFishRound(id),caught);
   const move={action:auto?"dive":"take",version:caught.state.version};
   const end=await catchGold(id,move);
   assert.equal(end.state.payout,auto?2600:2100);
   await assert.rejects(goldFishRound(id,move));
   assert.equal(await balance(),before.balance-1000+end.state.payout);
   assert.equal(await count(),prior+1);
 }
 const {upgradeRound,settleUpgrades}=await moduleFor('upgrade.js');
 const upgradeStart=await balance();
 const bet={version:0,x:3,stake:1000};
 await assert.rejects(upgradeRound(id,{...bet,x:4}));
 await assert.rejects(upgradeRound(id,{...bet,stake:upgradeStart+100}));
 const receipt=await upgradeRound(id,bet);
 assert.equal(receipt.balance,upgradeStart-1000);
 assert.equal((await upgradeRound(id)).pending,true);
 await assert.rejects(upgradeRound(id,bet));
 await assert.rejects(upgradeRound(id,{...bet,version:1}));
 await query("UPDATE upgrade_rounds SET due_at=now()-interval '10 seconds'");
 await settleUpgrades();
 await settleUpgrades();
 assert.equal((await upgradeRound(id)).balance,upgradeStart-1000+receipt.round.payout);
 await assert.rejects(upgradeRound(id,bet));
 const second=await upgradeRound(id,{...bet,version:1});
 await query("UPDATE upgrade_rounds SET due_at=now()-interval '1 second'");
 assert.equal((await upgradeRound(id)).pending,false);
 await upgradeRound(id);
 assert.equal(await balance(),upgradeStart-2000+receipt.round.payout+second.round.payout);
 assert.equal((await query("SELECT * FROM game_history WHERE game='upgrade'")).rows.length,2);
 const {perfectStack}=await moduleFor('perfect-stack.js');
 const stackBefore=await balance();
 let stackState=await perfectStack(id,'start',{stakeCents:1000});
 assert.equal(stackState.balanceCents,stackBefore-1000);
 await assert.rejects(perfectStack(id,'start',{stakeCents:1000}));
 let forced=stackState.round;
 forced.startedAt=Date.now()+10000;forced.phase=.5;forced.speed=.6;
 await query("UPDATE perfect_stack_rounds SET state=$2 WHERE telegram_id=$1",[id,JSON.stringify(forced)]);
 const placed=await perfectStack(id,'place');
 assert.equal(placed.success,true);
 assert.equal(placed.round.level,1);
 assert.equal(placed.placed.width,100);
 const collected=await perfectStack(id,'cashout');
 assert.equal(collected.payoutCents,1220);
 assert.equal(await balance(),stackBefore-1000+1220);
 assert.equal((await query("SELECT * FROM game_history WHERE game='perfect_stack'")).rows.length,1);
 const stackLossBefore=await balance();
 stackState=await perfectStack(id,'start',{stakeCents:1000});
 forced=stackState.round;
 forced.width=10;forced.center=50;forced.startedAt=Date.now()+10000;forced.phase=0;
 await query("UPDATE perfect_stack_rounds SET state=$2 WHERE telegram_id=$1",[id,JSON.stringify(forced)]);
 const failedStack=await perfectStack(id,'place');
 assert.equal(failedStack.success,false);
 assert.equal(failedStack.balanceCents,stackLossBefore-1000);
 assert.equal((await query("SELECT * FROM game_history WHERE game='perfect_stack'")).rows.length,2);
 const game=await moduleFor('games.js');
 const stakeCents=1000;
 for(const [a,b,crash,expected] of [[2,2,3,4000],[2,4,3,2000],[4,2,3,2000],[2,2,2,0],[1.5,2,3,3500]]){
   const start=await balance();
   const r=await game.placeCrashBet(id,{slot:1,stakeCents,startsInMs:10000,target:a});
   const roundKey=r.roundKey;
   await assert.rejects(game.placeCrashBet(id,{slot:1,stakeCents,startsInMs:10000}));
   await game.placeCrashBet(id,{slot:2,roundKey,stakeCents,startsInMs:10000,target:b});
   await query("UPDATE active_crash_games SET crash_at=$1,starts_at=now()-interval '30 seconds'",[crash]);
   await game.settleDueCrashes();
   await game.settleDueCrashes();
   const receipt=await game.getCrashState(id,roundKey);
   assert.equal(receipt.bets.length,2);
   assert.equal(receipt.balanceCents,start-2000+expected);
   await assert.rejects(game.cashOutCrash(id,{slot:1,roundKey}));
   assert.equal(await balance(),start-2000+expected);
 }
 const {roundKey}=await game.placeCrashBet(id,{slot:1,stakeCents,startsInMs:10000,target:5});
 await game.placeCrashBet(id,{slot:2,roundKey,stakeCents,startsInMs:10000,target:3});
 await query("UPDATE active_crash_games SET crash_at=6,starts_at=now()-interval '1 second'");
 const first=await game.cashOutCrash(id,{roundKey,slot:1});
 assert.equal(first.outcome,'win');
 assert.equal((await game.getCrashState(id,roundKey)).bets[0].payoutCents,first.payoutCents);
 await query("UPDATE active_crash_games SET starts_at=now()-interval '20 seconds'");
 await game.settleDueCrashes();
 assert.equal(await balance(),first.balanceCents+3000);
 for(const risk of ['low','medium','high'])for(const ballCount of [1,3,5,10]){
   const before=await balance();
   const r=await game.playPlinko(id,{risk,ballCount,stakeCents:ballCount*1000});
   assert.equal(r.balls.length,ballCount);
   assert.equal(await balance(),before-r.stakeCents+r.balls.reduce((n,x)=>n+x.payoutCents,0));
 }
 for(const [fn,choice] of [['playCoinFlip','heads'],['playCoinFlip','tails'],['playDice'],['playRoulette','green'],['playRoulette','red'],['playRoulette','black'],['playAltr']]){
   const r=await game[fn](id,{stakeCents,choice});assert.equal(r.balanceCents,await balance());
 }
 for(const [buy,spin] of [['buySlotsBonus','playSlots'],['buyFruitSlotsBonus','playFruitSlots'],['buySakuraSlotsBonus','playSakuraSlots'],['buySakuraXBonus','playSakuraXSlots']]){
   let r=await game[buy](id,{priceCents:100000}),count=0;
   while(r.freeSpins>0){assert.ok(++count<100);r=await game[spin](id,{stakeCents,expectedFree:r.freeSpins});assert.equal(r.balanceCents,await balance())}
   assert.ok(count>=5);
   const endBalance=await balance();
   await assert.rejects(game[spin](id,{stakeCents,expectedFree:1}));
   assert.equal(await balance(),endBalance);
 }

 for(const priceCents of [100000,200000,500000,800000]){
   const before=await balance();
   const pack=await game.buySakuraXBonus(id,{priceCents});
   assert.equal(pack.balanceCents,before-priceCents);
   await assert.rejects(game.buySakuraXBonus(id,{priceCents}));
   let units=0,paid=0;
   for(let remaining=pack.freeSpins;remaining>0;remaining--){
     const spin=await game.playSakuraXSlots(id,{stakeCents,expectedFree:remaining});
     units+=spin.unitCents;
     paid+=spin.payoutCents;
     assert.equal(spin.stakeCents,0);
     assert.equal(spin.freeSpins,remaining-1);
     if(remaining===1)assert.deepEqual(spin.xMarkers,[]);
   }
   assert.equal(units,priceCents);
   assert.equal(await balance(),before-priceCents+paid);
 }

 // Targets can be changed while an autoplay bet is already accepted.
 const active=await game.placeCrashBet(id,{slot:1,stakeCents,startsInMs:10000});
 await game.placeCrashBet(id,{slot:2,roundKey:active.roundKey,stakeCents,startsInMs:10000});
 let changed=await game.updateCrashTarget(id,{slot:1,roundKey:active.roundKey,target:2});
 assert.equal(changed.bets[0].target,2);
 changed=await game.updateCrashTarget(id,{slot:2,roundKey:active.roundKey,target:2});
 assert.equal(changed.bets[1].target,2);
 changed=await game.updateCrashTarget(id,{slot:1,roundKey:active.roundKey,target:null});
 assert.equal(changed.bets[0].target,null);
 await query("UPDATE active_crash_games SET crash_at=6,starts_at=now()-interval '10 seconds'");
 const pre=await balance();
 changed=await game.updateCrashTarget(id,{slot:1,roundKey:active.roundKey,target:1.5});
 assert.equal(changed.bets[0].cashedOut,true);
 assert.ok(changed.bets[0].cashoutMultiplier>=2.11);
 assert.ok(changed.bets[0].payoutCents>1500);
 assert.equal(changed.bets[1].cashedOut,true);
 assert.equal(changed.bets[1].payoutCents,2000);
 assert.equal(await balance(),pre+changed.bets[0].payoutCents+2000);
 const finalBalance=await balance();
 await game.updateCrashTarget(id,{slot:1,roundKey:active.roundKey,target:1.5});
 assert.equal(await balance(),finalBalance);
 // Enabling after a crash cannot turn a lost bet into a winner.
 const lost=await game.placeCrashBet(id,{slot:1,stakeCents,startsInMs:10000});
 await query("UPDATE active_crash_games SET crash_at=1.1,starts_at=now()-interval '10 seconds'");
 changed=await game.updateCrashTarget(id,{slot:1,roundKey:lost.roundKey,target:1.01});
 assert.equal(changed.outcome,"loss");
 const {doors}=await moduleFor("doors.js");
 for(const mode of ["doors","bridge"]){
   for(const path of ["finish","lost","won"]){
     const prior=await doors(id,"state");
     let r=await doors(id,"start",{roundId:prior.roundId,mode,stakeCents});
     const {roundId}=r;
     await query("UPDATE doors_rounds SET round=jsonb_set(round,'{safe}','[0,0,0,0,0,0]'::jsonb) WHERE telegram_id=$1",[id]);
     r=await doors(id,"pick",{roundId,step:0,side:path==="lost"?1:0});
     await assert.rejects(doors(id,"pick",{roundId,step:0,side:1}));
     if(path==="finish")r=await doors(id,"finish",{roundId,step:1});
     if(path==="won")for(let step=1;step<6;step++)r=await doors(id,"pick",{roundId,step,side:0});
     assert.equal(r.phase,path==="finish"?"finished":path);
     assert.equal(r.balanceCents,await balance());
   }
 }
 for(const bombs of [1,24]){
   const prev=await game.handleMines(id,"state");
   const started=await game.handleMines(id,"start",{stakeCents,bombs,roundId:prev.board?.id||null});
   const roundId=started.board.id;
   const {board}= (await query("SELECT board FROM mines_rounds WHERE telegram_id=$1",[id])).rows[0];
   const cell=Array.from({length:25},(_,i)=>i).find(i=>!board.mines.includes(i));
   let result=await game.handleMines(id,"pick",{roundId,cell});
   if(bombs===1){
     await game.handleMines(id,"pick",{roundId,cell});
     result=await game.handleMines(id,"cashout",{roundId});
   }
   await assert.rejects(game.handleMines(id,"cashout",{roundId}));
   assert.equal(result.balanceCents,await balance());
 }
 const {playFrontier}=await moduleFor('frontier.js');
 for(const theme of ['frontier','nova','atlantis']){
   let r=await playFrontier(id,theme,{action:'buy',version:0,amount:100000});
   await assert.rejects(playFrontier(id,theme,{action:'buy',version:0,amount:100000}));
   const before=await balance();
   while(r.state.left)r=await playFrontier(id,theme,{action:'free',version:r.state.version});
   assert.equal(await balance(),before+r.state.earned);
 }
 const route=(path)=>{
   const code=src('server.js').split('("/api/'+path+'"')[1].split('async (req, res, next) => {')[1].split('\n});')[0];
   return new Function('pool','groups','return async(req,res,next)=>{'+code+'}')(pool,groups);
 };
 const invoke=async(path,body={},query={})=>{
   let data;
   await route(path)({telegramUser:{id},body,query},{json:v=>data=v,status(){return this}},e=>{throw e});
   return data;
 };
 const op={operationId:crypto.randomUUID(),telegramId:id,wallet:'virtual',amountCents:123,reason:'fixture'};
 const before=await balance();
 await invoke('admin/balances/adjust',op);await invoke('admin/balances/adjust',op);
 await assert.rejects(invoke('admin/balances/adjust',{...op,amountCents:124}));
 assert.equal(await balance(),before+123);
 assert.equal((await query('SELECT * FROM balance_ledger')).rows.length,1);
 await db.exec("INSERT INTO game_history(telegram_id,game,stake_cents,payout_cents,multiplier,outcome) SELECT 123456,'dice',1000,0,0,'loss' FROM generate_series(1,65)");
 const ids=new Set();let cursor;
 do{
   const r=await invoke('history',{}, {limit:20,cursor});
   for(const item of r.items){assert.ok(!ids.has(item.id));ids.add(item.id)}
   cursor=r.nextCursor;
 }while(cursor);
 assert.equal(ids.size,(await query('SELECT id FROM game_history')).rows.length);
 assert.equal((await invoke('history',{}, {group:'gold_fish',limit:8})).items.length,4);
 assert.equal((await invoke('history',{}, {group:'plinko',limit:8})).items.length,8);
});
