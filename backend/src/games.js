import { randomUUID, randomInt } from "node:crypto";
import { pool } from "./db.js";

import { startBoard, move, publicBoard } from "./mines-rules.mjs";

const EDGE = 0.12;
const GROWTH_RATE = 0.000075;
const MAX_MULTIPLIER = 10000;
const MIN_STAKE = 1000;
const MAX_STAKE = 1000000000;

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function crashPoint() {
  const random = randomInt(0, 0x100000000) / 0x100000000;
  const raw = (1 - EDGE) / (1 - random);
  return Math.min(MAX_MULTIPLIER, Math.max(1, Math.ceil(raw * 100) / 100));
}

async function transaction(telegramId, work) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      "SELECT * FROM users WHERE telegram_id = $1 FOR UPDATE",
      [String(telegramId)]
    );
    if (!result.rowCount) fail(404, "Аккаунт не найден. Перезапустите Mini App.");
    const value = await work(client, result.rows[0]);
    await client.query("COMMIT");
    return value;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

function validateStake(value) {
  const stake = Number(value);
  if (!Number.isSafeInteger(stake) || stake < MIN_STAKE || stake > MAX_STAKE) {
    fail(400, "Ставка должна быть от 10 до 10 000 000 виртуальных монет.");
  }
  return stake;
}

async function settleCrashLoss(client,telegramId,game){
 const stakes=[Number(game.stake_cents),game.stake2_cents===null?0:Number(game.stake2_cents)],cashed=[!!game.cashed_out1,!!game.cashed_out2];
 for(let i=0;i<2;i++)if(stakes[i]>0&&!cashed[i])await client.query("INSERT INTO game_history (telegram_id,game,stake_cents,payout_cents,multiplier,outcome) VALUES ($1,'crash',$2,0,$3,'loss')",[String(telegramId),stakes[i],game.crash_at]);
 await client.query("DELETE FROM active_crash_games WHERE telegram_id=$1",[String(telegramId)]);
}
export async function playCoinFlip(telegramId, input) {
  const stake = validateStake(input.stakeCents);
  const choice = String(input.choice || "");
  if (!["heads", "tails"].includes(choice)) fail(400, "Выберите орла или решку.");
  return transaction(telegramId, async (client, user) => {
    if (stake > Number(user.balance_cents)) fail(409, "Недостаточно виртуальных монет.");
    const side = randomInt(0, 2) === 0 ? "heads" : "tails";
    const win = side === choice;
    // Fair 50/50 outcome with a 1.76x gross payout (12% house edge, 88% RTP).
    const multiplier = win ? 1.76 : 0;
    const payout = win ? Math.floor(stake * multiplier) : 0;
    const updated = await client.query(
      "UPDATE users SET balance_cents = balance_cents - $2 + $3 WHERE telegram_id = $1 RETURNING balance_cents",
      [String(telegramId), stake, payout]
    );
    await client.query(
      "INSERT INTO game_history (telegram_id, game, stake_cents, payout_cents, multiplier, outcome) VALUES ($1, 'coin_flip', $2, $3, $4, $5)",
      [String(telegramId), stake, payout, multiplier, win ? "win" : "loss"]
    );
    return {
      side, choice, win, stakeCents: stake, payoutCents: payout, multiplier,
      balanceCents: Number(updated.rows[0].balance_cents)
    };
  });
}

export async function playDice(telegramId,input){
 const stake=validateStake(input.stakeCents),PAYOUT_MULTIPLIERS={4:1.47,5:1.76,6:2.05};
 return transaction(telegramId,async(client,user)=>{const roll=randomInt(1,7),multiplier=PAYOUT_MULTIPLIERS[roll]||0,win=multiplier>0,payout=win?Math.round(stake*multiplier):0;if(stake>Number(user.balance_cents))fail(409,"Недостаточно средств.");const updated=await client.query("UPDATE users SET balance_cents=balance_cents-$2+$3 WHERE telegram_id=$1 RETURNING balance_cents",[String(telegramId),stake,payout]);await client.query("INSERT INTO game_history (telegram_id,game,stake_cents,payout_cents,multiplier,outcome) VALUES ($1,'dice',$2,$3,$4,$5)",[String(telegramId),stake,payout,multiplier,win?"win":"loss"]);return {roll,win,stakeCents:stake,payoutCents:payout,creditedPayoutCents:payout,multiplier,balanceCents:Number(updated.rows[0].balance_cents)};});
}
export async function placeCrashBet(telegramId,input){
 const stake=validateStake(input.stakeCents),startsInMs=Number(input.startsInMs);if(!Number.isInteger(startsInMs)||startsInMs<0||startsInMs>10000)fail(400,"Некорректное время начала раунда.");
 return transaction(telegramId,async(client,user)=>{
  const active=await client.query("SELECT * FROM active_crash_games WHERE telegram_id=$1 FOR UPDATE",[String(telegramId)]);
  if(active.rowCount){const game=active.rows[0],startsAt=new Date(game.starts_at).getTime(),crashAtMs=startsAt+Math.log(Number(game.crash_at))/GROWTH_RATE;if(Date.now()>=crashAtMs)await settleCrashLoss(client,telegramId,game);else{if(Date.now()>=startsAt)fail(409,"Вторую ставку можно добавить только до начала раунда.");if(game.stake2_cents!==null)fail(409,"Обе ставки на этот раунд уже размещены.");if(stake>Number(user.balance_cents))fail(409,"Недостаточно средств.");await client.query("UPDATE active_crash_games SET stake2_cents=$2 WHERE telegram_id=$1",[String(telegramId),stake]);const updated=await client.query("UPDATE users SET balance_cents=balance_cents-$2 WHERE telegram_id=$1 RETURNING balance_cents",[String(telegramId),stake]);return {slot:2,stakeCents:stake,startsAt,balanceCents:Number(updated.rows[0].balance_cents)};}}
  if(stake>Number(user.balance_cents))fail(409,"Недостаточно средств.");const crashAt=crashPoint();const inserted=await client.query("INSERT INTO active_crash_games (telegram_id,stake_cents,crash_at,starts_at) VALUES ($1,$2,$3,NOW()+($4*INTERVAL '1 millisecond')) RETURNING starts_at",[String(telegramId),stake,crashAt,startsInMs]);const updated=await client.query("UPDATE users SET balance_cents=balance_cents-$2 WHERE telegram_id=$1 RETURNING balance_cents",[String(telegramId),stake]);return {slot:1,stakeCents:stake,startsAt:new Date(inserted.rows[0].starts_at).getTime(),serverNow:Date.now(),balanceCents:Number(updated.rows[0].balance_cents)};
 });
}
export async function getCrashState(telegramId){
 return transaction(telegramId,async(client,user)=>{const result=await client.query("SELECT * FROM active_crash_games WHERE telegram_id=$1 FOR UPDATE",[String(telegramId)]),balanceCents=Number(user.balance_cents);if(!result.rowCount)return {bet:null,bets:[],balanceCents};const game=result.rows[0],startsAt=new Date(game.starts_at).getTime(),serverNow=Date.now(),elapsedMs=Math.max(0,serverNow-startsAt),crashAt=Number(game.crash_at);if(serverNow>=startsAt+Math.log(crashAt)/GROWTH_RATE){await settleCrashLoss(client,telegramId,game);return {bet:null,bets:[],balanceCents,outcome:"loss",multiplier:crashAt};}const multiplier=Math.min(crashAt,Math.exp(elapsedMs*GROWTH_RATE));const bets=[{slot:1,stakeCents:Number(game.stake_cents),cashedOut:!!game.cashed_out1,payoutCents:Number(game.payout1_cents||0),cashoutMultiplier:game.cashout1_multiplier===null?null:Number(game.cashout1_multiplier)}];if(game.stake2_cents!==null)bets.push({slot:2,stakeCents:Number(game.stake2_cents),cashedOut:!!game.cashed_out2,payoutCents:Number(game.payout2_cents||0),cashoutMultiplier:game.cashout2_multiplier===null?null:Number(game.cashout2_multiplier)});return {bet:{...bets[0],startsAt,phase:serverNow<startsAt?"countdown":"running",elapsedMs,multiplier},bets:bets.map(b=>({...b,startsAt,phase:serverNow<startsAt?"countdown":"running",elapsedMs,multiplier})),balanceCents,serverNow};});
}
export async function cashOutCrash(telegramId,input={}){
 const slot=Number(input.slot||1);if(![1,2].includes(slot))fail(400,"Некорректный номер ставки.");
 const requestedTarget=Number(input.targetMultiplier),hasTarget=Number.isFinite(requestedTarget)&&requestedTarget>=1.01&&requestedTarget<=10000;
 return transaction(telegramId,async(client,user)=>{
  const result=await client.query("SELECT * FROM active_crash_games WHERE telegram_id=$1 FOR UPDATE",[String(telegramId)]);
  if(!result.rowCount)fail(409,"Активная ставка не найдена.");
  const game=result.rows[0],startsAt=new Date(game.starts_at).getTime(),now=Date.now();
  if(now<startsAt)fail(409,"Раунд ещё не начался.");
  const stake=slot===1?Number(game.stake_cents):(game.stake2_cents===null?0:Number(game.stake2_cents)),cashed=slot===1?game.cashed_out1:game.cashed_out2;
  if(!stake)fail(409,"Вторая ставка не размещена.");if(cashed)fail(409,"Эта ставка уже выведена.");
  const multiplier=Math.exp((now-startsAt)*GROWTH_RATE),crashAt=Number(game.crash_at);
  let finalMultiplier;
  if(hasTarget){
   const targetAt=startsAt+Math.log(requestedTarget)/GROWTH_RATE;
   if(now<targetAt)fail(409,"Целевой множитель ещё не достигнут.");
   if(requestedTarget>=crashAt){await settleCrashLoss(client,telegramId,game);return {outcome:"loss",multiplier:crashAt,crashAt,payoutCents:0,balanceCents:Number(user.balance_cents)};}
   // Credit the configured target, not the later multiplier at which the HTTP request arrived.
   finalMultiplier=Math.round(requestedTarget*100)/100;
  }else{
   if(multiplier>=crashAt){await settleCrashLoss(client,telegramId,game);return {outcome:"loss",multiplier:crashAt,crashAt,payoutCents:0,balanceCents:Number(user.balance_cents)};}
   finalMultiplier=Math.floor(multiplier*100)/100;
  }
  const payout=Math.floor(stake*finalMultiplier),updated=await client.query("UPDATE users SET balance_cents=balance_cents+$2 WHERE telegram_id=$1 RETURNING balance_cents",[String(telegramId),payout]);
  const flag=slot===1?"cashed_out1":"cashed_out2",payoutCol=slot===1?"payout1_cents":"payout2_cents",multCol=slot===1?"cashout1_multiplier":"cashout2_multiplier";
  await client.query("UPDATE active_crash_games SET "+flag+"=TRUE,"+payoutCol+"=$2,"+multCol+"=$3 WHERE telegram_id=$1",[String(telegramId),payout,finalMultiplier]);
  await client.query("INSERT INTO game_history (telegram_id,game,stake_cents,payout_cents,multiplier,outcome) VALUES ($1,'crash',$2,$3,$4,'win')",[String(telegramId),stake,payout,finalMultiplier]);
  const stillOpen=slot===1?game.stake2_cents!==null&&!game.cashed_out2:!game.cashed_out1;
  if(!stillOpen)await client.query("DELETE FROM active_crash_games WHERE telegram_id=$1",[String(telegramId)]);
  return {outcome:"win",slot,multiplier:finalMultiplier,crashAt,payoutCents:payout,balanceCents:Number(updated.rows[0].balance_cents)};
 });
}
const ROULETTE_RED = new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
export async function playRoulette(telegramId, input) {
 const stake=validateStake(input.stakeCents), choice=String(input.choice||"");
 if(!["red","black","green"].includes(choice)) fail(400,"Выберите красное, чёрное или зеро.");
 return transaction(telegramId,async(client,user)=>{
  if(stake>Number(user.balance_cents)) fail(409,"Недостаточно средств.");
  const pocket=randomInt(0,37), color=pocket===0?"green":ROULETTE_RED.has(pocket)?"red":"black";
  const win=color===choice, multiplier=choice==="green"?32.56:1.8088888889, payout=win?Math.floor(stake*multiplier):0;
  const updated=await client.query("UPDATE users SET balance_cents=balance_cents-$2+$3 WHERE telegram_id=$1 RETURNING balance_cents",[String(telegramId),stake,payout]);
  await client.query("INSERT INTO game_history (telegram_id,game,stake_cents,payout_cents,multiplier,outcome,pocket) VALUES ($1,'roulette',$2,$3,$4,$5,$6)",[String(telegramId),stake,payout,win?multiplier:0,win?"win":"loss",pocket]);
  return {pocket,color,choice,win,stakeCents:stake,payoutCents:payout,multiplier:win?multiplier:0,balanceCents:Number(updated.rows[0].balance_cents)};
 });
}

// EXP outcome frequency is determined by the weights below (~52.17%); monetary RTP is 88%.
const ALTR_OUTCOMES = [
  { type: "exp", multiplier: 0, weight: 545456 },
  { type: "multiplier", multiplier: 1.01, weight: 100000 },
  { type: "multiplier", multiplier: 1.05, weight: 80000 },
  { type: "multiplier", multiplier: 1.1, weight: 83211 },
  { type: "multiplier", multiplier: 1.25, weight: 65199 },
  { type: "multiplier", multiplier: 1.5, weight: 53099 },
  { type: "multiplier", multiplier: 2, weight: 46766 },
  { type: "multiplier", multiplier: 3, weight: 22955 },
  { type: "multiplier", multiplier: 5, weight: 27654 },
  { type: "multiplier", multiplier: 7.5, weight: 12676 },
  { type: "multiplier", multiplier: 10, weight: 8067 },
  { type: "multiplier", multiplier: 15, weight: 351 },
  { type: "multiplier", multiplier: 25, weight: 20 },
  { type: "multiplier", multiplier: 50, weight: 1 },
  { type: "multiplier", multiplier: 100, weight: 1 }
];
const ALTR_TOTAL_WEIGHT = ALTR_OUTCOMES.reduce((sum, item) => sum + item.weight, 0);

function drawAltrOutcome() {
  let ticket = randomInt(0, ALTR_TOTAL_WEIGHT);
  for (const outcome of ALTR_OUTCOMES) {
    if (ticket < outcome.weight) return outcome;
    ticket -= outcome.weight;
  }
  return ALTR_OUTCOMES[0];
}

export async function getAltrState(telegramId) {
  return transaction(telegramId, async (_client, user) => ({
    balanceCents: Number(user.balance_cents),
    totalExp: Number(user.altr_exp || 0)
  }));
}

export async function playAltr(telegramId, input) {
  const stake = validateStake(input.stakeCents);
  return transaction(telegramId, async (client, user) => {
    if (stake > Number(user.balance_cents)) fail(409, "Недостаточно виртуальных монет.");
    const outcome = drawAltrOutcome();
    const expAdded = outcome.type === "exp" ? 10 : 0;
    const payout = outcome.type === "exp" ? 0 : Math.round(stake * outcome.multiplier);
    const updated = await client.query(
      "UPDATE users SET balance_cents = balance_cents - $2 + $3, altr_exp = altr_exp + $4 WHERE telegram_id = $1 RETURNING balance_cents, altr_exp",
      [String(telegramId), stake, payout, expAdded]
    );
    await client.query(
      "INSERT INTO game_history (telegram_id, game, stake_cents, payout_cents, multiplier, outcome) VALUES ($1, 'altr', $2, $3, $4, $5)",
      [String(telegramId), stake, payout, outcome.multiplier || 0, expAdded ? "loss" : "win"]
    );
    return {
      type: outcome.type,
      multiplier: outcome.multiplier || 0,
      expAdded,
      totalExp: Number(updated.rows[0].altr_exp),
      stakeCents: stake,
      payoutCents: payout,
      balanceCents: Number(updated.rows[0].balance_cents)
    };
  });
}

// Symmetric 8-step binomial board. Each displayed 2-decimal table has exactly 88% theoretical RTP.
const PLINKO_MULTIPLIERS={low:[3.28,1.35,1,.81,.72,.81,1,1.35,3.28],medium:[9.32,2.52,1.26,.63,.36,.63,1.26,2.52,9.32],high:[17.79,3.92,1.38,.35,.15,.35,1.38,3.92,17.79]};
const PLINKO_BALL_COUNTS=new Set([1,3,5,10]);
export async function playPlinko(telegramId,input) {
 const stake=validateStake(input.stakeCents),risk=String(input.risk||"medium");
 const ballCount=Number(input.ballCount||1);
 if(!Object.hasOwn(PLINKO_MULTIPLIERS,risk)) fail(400,"Некорректный уровень риска.");
 if(!PLINKO_BALL_COUNTS.has(ballCount)) fail(400,"Количество шариков должно быть 1, 3, 5 или 10.");
 if(stake%ballCount!==0) fail(400,"Общая ставка должна поровну делиться между шариками.");
 const ballStake=stake/ballCount;
 validateStake(ballStake);
 return transaction(telegramId,async(client,user)=>{
  if(stake>Number(user.balance_cents)) fail(409,"Недостаточно средств.");
  const balls=Array.from({length:ballCount},()=>{
   const path=Array.from({length:8},()=>randomInt(0,2));
   const slot=path.reduce((sum,step)=>sum+step,0);
   const multiplier=PLINKO_MULTIPLIERS[risk][slot];
   const payout=Math.floor(ballStake*multiplier);
   return {path,slot,multiplier,payoutCents:payout,stakeCents:ballStake,win:payout>=ballStake};
  });
  const payout=balls.reduce((sum,ball)=>sum+ball.payoutCents,0);
  const multiplier=payout/stake;
  const win=payout>=stake;
  const updated=await client.query("UPDATE users SET balance_cents=balance_cents-$2+$3 WHERE telegram_id=$1 RETURNING balance_cents",[String(telegramId),stake,payout]);
  await client.query("INSERT INTO game_history (telegram_id,game,stake_cents,payout_cents,multiplier,outcome) VALUES ($1,'plinko',$2,$3,$4,$5)",[String(telegramId),stake,payout,multiplier,win?"win":"loss"]);
  return {
   balls,ballCount,risk,stakeCents:stake,ballStakeCents:ballStake,
   payoutCents:payout,multiplier,win,balanceCents:Number(updated.rows[0].balance_cents),
   path:balls[0].path,slot:balls[0].slot
  };
 });
}


const SLOT_SYMBOLS = [
  // Original 5x3 symbol distribution.
  { id: "corgi", weight: 233, pay: [0.075689,1.211019,3.027548,6.811984,13.623968] },
  { id: "husky", weight: 198, pay: [0.075689,1.513774,3.557369,7.947315,15.894629] },
  { id: "golden", weight: 178, pay: [0.075689,1.816529,4.087190,9.082645,18.165291] },
  { id: "shiba", weight: 158, pay: [0.075689,1.892218,4.541323,10.217976,20.435952] },
  { id: "bulldog", weight: 139, pay: [0.075689,2.270661,5.071144,12.110194,24.220387] },
  { id: "wild", weight: 74, pay: [0,0,3.784436,11.353307,30.275484] },
  { id: "scatter", weight: 20, pay: [0,0,0,0,0] }
];
// Purchased five-spin bonuses use an adjusted virtual spin stake to return 88% of their purchase price.
const DOG_PURCHASED_BONUS_STAKE_SCALE = 0.88 / 0.8540424;
const SLOT_LINES = [[1,1,1,1,1],[0,0,0,0,0],[2,2,2,2,2],[0,1,2,1,0],[2,1,0,1,2]];
function weightedSlotSymbol() {
  const total = SLOT_SYMBOLS.reduce((sum, item) => sum + item.weight, 0);
  let roll = randomInt(0, total);
  for (const item of SLOT_SYMBOLS) { roll -= item.weight; if (roll < 0) return item.id; }
  return SLOT_SYMBOLS[0].id;
}
export async function buySlotsBonus(telegramId, input) {
  const priceCents = Number(input.priceCents);
  const allowedPrices = new Set([100000, 200000, 500000, 800000]);
  if (!allowedPrices.has(priceCents)) fail(400, "Выберите один из доступных пакетов бонуса.");
  return transaction(telegramId, async (client, user) => {
    if (Number(user.slots_free_spins || 0) > 0) fail(409, "Сначала завершите текущую бонусную серию.");
    if (priceCents > Number(user.balance_cents)) fail(409, "Недостаточно виртуальных монет для покупки бонуса.");
    const spins = 5;
    const spinStakeCents = Math.round(priceCents / spins * DOG_PURCHASED_BONUS_STAKE_SCALE);
    const updated = await client.query(
      "UPDATE users SET balance_cents = balance_cents - $2, slots_free_spins = $3, slots_free_spin_bet_cents = $4, slots_pending_payout_cents = 0 WHERE telegram_id = $1 RETURNING balance_cents, slots_free_spins",
      [String(telegramId), priceCents, spins, spinStakeCents]
    );
    return {
      purchased: true, bonusPriceCents: priceCents, freeSpins: Number(updated.rows[0].slots_free_spins),
      bonusSpinStakeCents: spinStakeCents, balanceCents: Number(updated.rows[0].balance_cents)
    };
  });
}
export async function playSlots(telegramId, input) {
  return transaction(telegramId, async (client, user) => {
    const freeBefore = Number(user.slots_free_spins || 0);
    const isFreeSpin = freeBefore > 0;
    const stake = isFreeSpin ? 0 : validateStake(input.stakeCents);
    if (!isFreeSpin && stake > Number(user.balance_cents)) fail(409, "Недостаточно виртуальных монет.");
    const grid = Array.from({ length: 3 }, () => Array.from({ length: 5 }, weightedSlotSymbol));
    const freeSpinStake = Number(user.slots_free_spin_bet_cents || 1000);
    const spinStake = isFreeSpin ? freeSpinStake : stake;
    const perLine = spinStake / SLOT_LINES.length;
    const wins = [];
    let payout = 0;
    for (let lineIndex = 0; lineIndex < SLOT_LINES.length; lineIndex++) {
      const line = SLOT_LINES[lineIndex];
      const symbols = line.map((row, reel) => grid[row][reel]);
      const firstNonWild = symbols.find(symbol => symbol !== "wild" && symbol !== "scatter");
      if (!firstNonWild) continue;
      let count = 0;
      for (const symbol of symbols) {
        if (symbol === firstNonWild || symbol === "wild") count++;
        else break;
      }
      if (count < 2) continue;
      const definition = SLOT_SYMBOLS.find(item => item.id === firstNonWild);
      const multiplier = definition.pay[count - 1];
      if (!multiplier) continue;
      const linePayout = Math.floor(perLine * multiplier);
      payout += linePayout;
      wins.push({ line: lineIndex + 1, symbol: firstNonWild, count, multiplier, payoutCents: linePayout });
    }
    const scatterCount = grid.flat().filter(symbol => symbol === "scatter").length;
    // Like Fruit Slots, the bonus cannot retrigger during a free-spin series.
    const awardedFreeSpins = !isFreeSpin && scatterCount >= 3 ? 10 : 0;
    const freeAfter = Math.min(50, Math.max(0, freeBefore - (isFreeSpin ? 1 : 0)) + awardedFreeSpins);
    // Credit every spin immediately; migrate any legacy pending amount on this result.
    const pendingBefore = Number(user.slots_pending_payout_cents || 0);
    const balanceCredit = pendingBefore + payout;
    const bonusFinished = isFreeSpin && freeAfter === 0;
    const updated = await client.query(
      "UPDATE users SET balance_cents = balance_cents - $2 + $3, slots_free_spins = $4, slots_free_spin_bet_cents = $5, slots_pending_payout_cents = 0 WHERE telegram_id = $1 RETURNING balance_cents, slots_free_spins",
      [String(telegramId), stake, balanceCredit, freeAfter, awardedFreeSpins > 0 ? stake : (freeAfter > 0 ? freeSpinStake : 1000)]
    );
    await client.query(
      "INSERT INTO game_history (telegram_id, game, stake_cents, payout_cents, multiplier, outcome) VALUES ($1, 'slots', $2, $3, $4, $5)",
      [String(telegramId), stake, payout, spinStake > 0 ? payout / spinStake : null, payout > 0 ? "win" : "loss"]
    );
    return {
      grid, wins, scatterCount, awardedFreeSpins, freeSpins: Number(updated.rows[0].slots_free_spins),
      isFreeSpin, stakeCents: stake, payoutCents: payout, multiplier: spinStake > 0 ? payout / spinStake : 0,
      balanceCents: Number(updated.rows[0].balance_cents), pendingPayoutCents: 0, bonusFinished,
      creditedPayoutCents: balanceCredit
    };
  });
}


const FRUIT_SLOT_SYMBOLS = [
  { id: "apple", weight: 21, pay: [0.104045,1.456635,3.745633,8.323629,18.728166] },
  { id: "lemon", weight: 19, pay: [0.104045,1.664726,4.161815,9.364083,20.809073] },
  { id: "grapes", weight: 16, pay: [0.104045,1.872817,4.577996,10.404537,22.889980] },
  { id: "cherries", weight: 14, pay: [0.104045,2.080907,5.202268,11.444990,24.970888] },
  { id: "watermelon", weight: 11, pay: [0.104045,2.288998,5.826540,12.485444,27.051795] },
  { id: "pineapple", weight: 10, pay: [0.104045,2.393043,6.242722,13.525897,29.132702] },
  { id: "wild", weight: 7, pay: [0,0,3.745633,10.404537,24.970888] },
  { id: "scatter", weight: 4, pay: [0,0,0,0,0] }
];
const FRUIT_SLOT_TOTAL_WEIGHT = FRUIT_SLOT_SYMBOLS.reduce((sum, symbol) => sum + symbol.weight, 0);
const FRUIT_PURCHASED_BONUS_STAKE_SCALE = 0.88 / 0.80270845;
const FRUIT_SLOT_LINES = [[1,1,1,1,1],[0,0,0,0,0],[2,2,2,2,2],[0,1,2,1,0],[2,1,0,1,2]];
function weightedFruitSlotSymbol() {
  let roll = randomInt(0, FRUIT_SLOT_TOTAL_WEIGHT);
  for (const item of FRUIT_SLOT_SYMBOLS) {
    roll -= item.weight;
    if (roll < 0) return item.id;
  }
  return "apple";
}
export async function buyFruitSlotsBonus(telegramId, input) {
  const priceCents = Number(input.priceCents);
  const allowedPrices = new Set([100000, 200000, 500000, 800000]);
  if (!allowedPrices.has(priceCents)) fail(400, "Выберите один из доступных пакетов бонуса.");
  return transaction(telegramId, async (client, user) => {
    if (Number(user.fruit_slots_free_spins || 0) > 0) {
      fail(409, "Сначала завершите текущую бонусную серию.");
    }
    const balance = Number(user.balance_cents);
    if (priceCents > balance) fail(409, "Недостаточно виртуальных монет для покупки бонуса.");
    const spins = 5;
    const spinStakeCents = Math.round(priceCents / spins * FRUIT_PURCHASED_BONUS_STAKE_SCALE);
    const updated = await client.query(
      "UPDATE users SET balance_cents = balance_cents - $2, fruit_slots_free_spins = $3, fruit_slots_free_spin_bet_cents = $4, fruit_slots_pending_payout_cents = 0 WHERE telegram_id = $1 RETURNING balance_cents, fruit_slots_free_spins",
      [String(telegramId), priceCents, spins, spinStakeCents]
    );
    return {
      purchased: true,
      bonusPriceCents: priceCents,
      freeSpins: Number(updated.rows[0].fruit_slots_free_spins),
      bonusSpinStakeCents: spinStakeCents,
      balanceCents: Number(updated.rows[0].balance_cents)
    };
  });
}

export async function playFruitSlots(telegramId, input) {
  return transaction(telegramId, async (client, user) => {
    const freeBefore = Number(user.fruit_slots_free_spins || 0);
    const isFreeSpin = freeBefore > 0;
    const stake = isFreeSpin ? 0 : validateStake(input.stakeCents);
    if (!isFreeSpin && stake > Number(user.balance_cents)) fail(409, "Недостаточно виртуальных монет.");

    const grid = Array.from({ length: 3 }, () => Array.from({ length: 5 }, weightedFruitSlotSymbol));
    const spinStake = isFreeSpin ? Number(user.fruit_slots_free_spin_bet_cents || 1000) : stake;
    const perLine = spinStake / FRUIT_SLOT_LINES.length;
    const wins = [];
    let payout = 0;
    for (let lineIndex = 0; lineIndex < FRUIT_SLOT_LINES.length; lineIndex++) {
      const line = FRUIT_SLOT_LINES[lineIndex];
      const symbols = line.map((row, reel) => grid[row][reel]);
      const firstSymbol = symbols.find(symbol => symbol !== "wild" && symbol !== "scatter");
      if (!firstSymbol) continue;
      let count = 0;
      for (const symbol of symbols) {
        if (symbol === firstSymbol || symbol === "wild") count++;
        else break;
      }
      if (count < 2) continue;
      const definition = FRUIT_SLOT_SYMBOLS.find(item => item.id === firstSymbol);
      const multiplier = definition.pay[count - 1];
      if (!multiplier) continue;
      const linePayout = Math.floor(perLine * multiplier);
      payout += linePayout;
      wins.push({ line: lineIndex + 1, symbol: firstSymbol, count, multiplier, payoutCents: linePayout });
    }

    const scatterCount = grid.flat().filter(symbol => symbol === "scatter").length;
    // The bonus is awarded only on paid spins; it cannot retrigger during its 5-spin series.
    const awardedFreeSpins = !isFreeSpin && scatterCount >= 3 ? 5 : 0;
    const freeAfter = Math.max(0, freeBefore - (isFreeSpin ? 1 : 0)) + awardedFreeSpins;
    // Credit every result immediately, including each free-spin payout.
    // Carry forward any legacy pending amount once, then keep the pending field at zero.
    const pendingBefore = Number(user.fruit_slots_pending_payout_cents || 0);
    const balanceCredit = pendingBefore + payout;
    const updated = await client.query(
      "UPDATE users SET balance_cents = balance_cents - $2 + $3, fruit_slots_free_spins = $4, fruit_slots_free_spin_bet_cents = $5, fruit_slots_pending_payout_cents = 0 WHERE telegram_id = $1 RETURNING balance_cents, fruit_slots_free_spins",
      [String(telegramId), stake, balanceCredit, freeAfter, awardedFreeSpins > 0 ? stake : (freeAfter > 0 ? spinStake : 1000)]
    );
    const bonusFinished = isFreeSpin && freeAfter === 0;
    await client.query(
      "INSERT INTO game_history (telegram_id, game, stake_cents, payout_cents, multiplier, outcome) VALUES ($1, 'fruit_slots', $2, $3, $4, $5)",
      [String(telegramId), stake, payout, stake > 0 ? payout / stake : null, payout > 0 ? "win" : "loss"]
    );
    return {
      grid, wins, scatterCount, awardedFreeSpins, freeSpins: Number(updated.rows[0].fruit_slots_free_spins),
      isFreeSpin, stakeCents: stake, payoutCents: payout,
      multiplier: spinStake > 0 ? payout / spinStake : 0,
      balanceCents: Number(updated.rows[0].balance_cents),
      pendingPayoutCents: 0,
      bonusFinished, creditedPayoutCents: balanceCredit
    };
  });
}


// SAKURA SLOTS — 6x6 adjacent-cluster cascade game.
const SAKURA_SYMBOLS = [
  { id: "sakura", weight: 21, value: 0.18 },
  { id: "fan", weight: 20, value: 0.22 },
  { id: "koi", weight: 17, value: 0.28 },
  { id: "temari", weight: 15, value: 0.34 },
  { id: "crane", weight: 12, value: 0.46 },
  { id: "mask", weight: 8, value: 0.62 },
  { id: "torii", weight: 4, value: 0.78 },
  { id: "bonus", weight: 3, value: 0 }
];
const SAKURA_TOTAL_WEIGHT = SAKURA_SYMBOLS.reduce((sum, item) => sum + item.weight, 0);
// Calibrated to ~88% across a paid spin and any five earned bonus spins.
const SAKURA_PAYOUT_SCALE = 0.663;
// Bonus purchases do not award new free spins; normalize their standalone return to ~88%.
const SAKURA_PURCHASED_BONUS_STAKE_SCALE = 0.88 / (0.90725 * SAKURA_PAYOUT_SCALE);
const SAKURA_CLUSTER_MIN = 5;
function sakuraSymbol() {
  let ticket = randomInt(0, SAKURA_TOTAL_WEIGHT);
  for (const item of SAKURA_SYMBOLS) {
    ticket -= item.weight;
    if (ticket < 0) return item.id;
  }
  return "sakura";
}
function sakuraClusters(grid) {
  const rows = 6, cols = 6, seen = new Set(), groups = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const id = grid[r][c], key = r * cols + c;
    if (seen.has(key) || id === "wild" || id === "bonus") continue;
    const stack = [[r,c]], cells = [];
    seen.add(key);
    while (stack.length) {
      const [y,x] = stack.pop(); cells.push([y,x]);
      for (let dy=-1; dy<=1; dy++) for (let dx=-1; dx<=1; dx++) {
        if (!dy && !dx) continue;
        const ny=y+dy,nx=x+dx,nk=ny*cols+nx;
        if (ny<0||ny>=rows||nx<0||nx>=cols||seen.has(nk)) continue;
        if (grid[ny][nx]===id) { seen.add(nk); stack.push([ny,nx]); }
      }
    }
    if (cells.length >= SAKURA_CLUSTER_MIN) groups.push({symbol:id,cells,count:cells.length});
  }
  return groups;
}
function cascadeSakura(startGrid, spinStake) {
  let grid = startGrid.map(row => [...row]), totalPayout = 0, cascade = 0;
  const steps = [];
  while (cascade < 12) {
    const groups = sakuraClusters(grid);
    if (!groups.length) break;
    cascade++;
    const cleared = new Set(groups.flatMap(group => group.cells.map(([r,c]) => r*6+c)));
    const multiplier = Math.min(8, 1 + (cascade - 1) * 0.35);
    const groupWins = groups.map(group => {
      const base = SAKURA_SYMBOLS.find(item => item.id === group.symbol)?.value || 0;
      const sizeFactor = group.count >= 12 ? 2.4 : group.count >= 9 ? 1.65 : group.count >= 7 ? 1.25 : 1;
      const payoutCents = Math.floor(spinStake * base * sizeFactor * multiplier * SAKURA_PAYOUT_SCALE);
      return { symbol: group.symbol, count: group.count, cells: group.cells, multiplier: base * sizeFactor * multiplier * SAKURA_PAYOUT_SCALE, payoutCents };
    });
    const stepPayout = groupWins.reduce((sum, win) => sum + win.payoutCents, 0);
    totalPayout += stepPayout;
    const next = Array.from({length:6},()=>Array(6).fill(null));
    for (let c=0;c<6;c++) {
      const survivors=[];
      for(let r=5;r>=0;r--) if(!cleared.has(r*6+c)) survivors.push(grid[r][c]);
      for(let r=5,i=0;r>=0;r--,i++) next[r][c]=i<survivors.length?survivors[i]:sakuraSymbol();
    }
    steps.push({cascade,groups:groupWins,cleared:[...cleared],grid:next.map(row=>[...row]),payoutCents:stepPayout,multiplier});
    grid=next;
  }
  return {grid,steps,totalPayout,cascades:steps.length};
}
export async function buySakuraSlotsBonus(telegramId,input) {
  const priceCents=Number(input.priceCents),allowedPrices=new Set([100000,200000,500000,800000]);
  if(!allowedPrices.has(priceCents)) fail(400,"Выберите один из доступных пакетов бонуса.");
  return transaction(telegramId,async(client,user)=>{
    if(Number(user.sakura_slots_free_spins||0)>0) fail(409,"Сначала завершите текущую бонусную серию.");
    if(priceCents>Number(user.balance_cents)) fail(409,"Недостаточно виртуальных монет для покупки бонуса.");
    const spins=5,spinStakeCents=Math.round(priceCents/spins * SAKURA_PURCHASED_BONUS_STAKE_SCALE);
    const updated=await client.query(
      "UPDATE users SET balance_cents=balance_cents-$2,sakura_slots_free_spins=$3,sakura_slots_free_spin_bet_cents=$4 WHERE telegram_id=$1 RETURNING balance_cents,sakura_slots_free_spins",
      [String(telegramId),priceCents,spins,spinStakeCents]
    );
    return {purchased:true,bonusPriceCents:priceCents,freeSpins:Number(updated.rows[0].sakura_slots_free_spins),bonusSpinStakeCents:spinStakeCents,balanceCents:Number(updated.rows[0].balance_cents)};
  });
}
export async function playSakuraSlots(telegramId,input) {
  return transaction(telegramId,async(client,user)=>{
    const freeBefore=Number(user.sakura_slots_free_spins||0),isFreeSpin=freeBefore>0;
    const stake=isFreeSpin?0:validateStake(input.stakeCents);
    if(!isFreeSpin&&stake>Number(user.balance_cents)) fail(409,"Недостаточно виртуальных монет.");
    const spinStake=isFreeSpin?Number(user.sakura_slots_free_spin_bet_cents||1000):stake;
    const initial=Array.from({length:6},()=>Array.from({length:6},sakuraSymbol));
    const bonusCount=initial.flat().filter(id=>id==="bonus").length;
    const cascade=cascadeSakura(initial,spinStake);
    const awardedFreeSpins=!isFreeSpin&&bonusCount>=3?5:0;
    const freeAfter=Math.max(0,freeBefore-(isFreeSpin?1:0))+awardedFreeSpins;
    const updated=await client.query(
      "UPDATE users SET balance_cents=balance_cents-$2+$3,sakura_slots_free_spins=$4,sakura_slots_free_spin_bet_cents=$5 WHERE telegram_id=$1 RETURNING balance_cents,sakura_slots_free_spins",
      [String(telegramId),stake,cascade.totalPayout,freeAfter,awardedFreeSpins>0?stake:(freeAfter>0?spinStake:1000)]
    );
    await client.query(
      "INSERT INTO game_history (telegram_id,game,stake_cents,payout_cents,multiplier,outcome) VALUES ($1,'sakura_slots',$2,$3,$4,$5)",
      [String(telegramId),stake,cascade.totalPayout,spinStake>0?cascade.totalPayout/spinStake:0,cascade.totalPayout>0?"win":"loss"]
    );
    return {initialGrid:initial,grid:cascade.grid,steps:cascade.steps,cascades:cascade.cascades,bonusCount,awardedFreeSpins,freeSpins:Number(updated.rows[0].sakura_slots_free_spins),isFreeSpin,stakeCents:stake,payoutCents:cascade.totalPayout,multiplier:spinStake>0?cascade.totalPayout/spinStake:0,balanceCents:Number(updated.rows[0].balance_cents),bonusFinished:isFreeSpin&&freeAfter===0};
  });
}

export function handleMines(telegramId, action, input = {}) {
  return transaction(telegramId, async (client, user) => {
    const uid = String(telegramId);
    const result = await client.query("SELECT board FROM mines_rounds WHERE telegram_id=$1", [uid]);
    let board = result.rows[0]?.board || null;
    let balanceCents = Number(user.balance_cents);
    if (action === "state") return {board: publicBoard(board), balanceCents};
    if (input.roundId !== (board?.id || null)) fail(409, "Состояние раунда изменилось");
    if (action === "start") {
      if (board?.phase === "active") fail(409, "Сначала завершите текущий раунд");
      board = startBoard(input, balanceCents, randomUUID(), randomInt);
      balanceCents -= board.stakeCents;
    } else {
      move(board, action, input.cell);
    }
    const view = publicBoard(board);
    if (board.phase !== "active") {
      balanceCents += view.payoutCents;
      await client.query(
        "INSERT INTO game_history (telegram_id,game,stake_cents,payout_cents,multiplier,outcome) VALUES ($1,'mines',$2,$3,$4,$5)",
        [uid, board.stakeCents, view.payoutCents, board.phase === "won" ? view.multiplier / 100 : 0, board.phase === "won" ? "win" : "loss"]
      );
    }
    if (!Number.isSafeInteger(balanceCents)) fail(409, "Превышен лимит баланса");
    if (balanceCents !== Number(user.balance_cents))
      await client.query("UPDATE users SET balance_cents=$2 WHERE telegram_id=$1", [uid,balanceCents]);
    await client.query(
      "INSERT INTO mines_rounds (telegram_id, board) VALUES ($1,$2) ON CONFLICT (telegram_id) DO UPDATE SET board=EXCLUDED.board",
      [uid, JSON.stringify(board)]
    );
    return {board:view, balanceCents};
  });
}

/* Standalone SAKURA X SPIN: five reels, three rows, persistent central bonus X. */
const SX=[{id:"sakura",weight:22,pay:[0,0,1.2,2.4,5,10]},{id:"fan",weight:19,pay:[0,0,1.1,2.2,4.5,9]},{id:"koi",weight:16,pay:[0,0,1.25,2.6,5.5,11]},{id:"temari",weight:14,pay:[0,0,1.4,3,6,12]},{id:"crane",weight:11,pay:[0,0,1.6,3.5,7,14]},{id:"mask",weight:8,pay:[0,0,1.8,4,8,16]},{id:"torii",weight:6,pay:[0,0,2,4.5,9,18]},{id:"bonus",weight:4,pay:[0,0,0,0,0,0]}],SXW=SX.reduce((a,s)=>a+s.weight,0),SXL=[[1,1,1,1,1],[0,0,0,0,0],[2,2,2,2,2],[0,1,2,1,0],[2,1,0,1,2]];
function sxSymbol(){let n=randomInt(0,SXW);for(const s of SX){n-=s.weight;if(n<0)return s.id;}return"sakura";}
function sxCount(){return randomInt(9,13);}
function sxMarker(list){const used=new Set(list.map(m=>Number(m.index))),free=[];for(let r=0;r<3;r++)for(let c=1;c<=3;c++){const i=r*5+c;if(!used.has(i))free.push(i);}if(!free.length||randomInt(0,100)>=38)return list;return [...list,{index:free[randomInt(0,free.length)],value:[2,3,5][randomInt(0,3)]}];}
function sxPayout(grid,stake,markers){const map=new Map(markers.map(m=>[Number(m.index),"x"+Number(m.value)])),shown=grid.map((row,r)=>row.map((id,c)=>map.get(r*5+c)||id)),mult=1+markers.reduce((s,m)=>s+Number(m.value)-1,0),wins=[];let payout=0;for(let i=0;i<SXL.length;i++){const line=SXL[i].map((r,c)=>shown[r][c]),target=line.find(id=>!/^x[235]$/.test(id)&&id!=="bonus")||"sakura";let count=0;for(const id of line){if(id===target||/^x[235]$/.test(id))count++;else break;}if(count<3)continue;const base=SX.find(s=>s.id===target)?.pay[count-1]||0,win=Math.floor(stake/5*base*mult);if(win){payout+=win;wins.push({line:i+1,symbol:target,count,multiplier:base*mult,payoutCents:win});}}return{shown,wins,payout,mult};}
export async function buySakuraXBonus(id,input){const price=Number(input.priceCents);if(![100000,200000,500000,800000].includes(price))fail(400,"Выберите доступный пакет бонуса.");return transaction(id,async(client,user)=>{if(Number(user.sakura_x_free_spins||0)>0)fail(409,"Сначала завершите текущую бонусную серию.");if(price>Number(user.balance_cents))fail(409,"Недостаточно виртуальных монет.");const n=sxCount(),unit=Math.max(1000,Math.round(price/n)),q=await client.query("UPDATE users SET balance_cents=balance_cents-$2,sakura_x_free_spins=$3,sakura_x_free_spin_bet_cents=$4,sakura_x_bonus_total_spins=$3,sakura_x_bonus_x='[]'::jsonb WHERE telegram_id=$1 RETURNING balance_cents,sakura_x_free_spins,sakura_x_bonus_total_spins,sakura_x_bonus_x",[String(id),price,n,unit]);return{purchased:true,bonusPriceCents:price,freeSpins:Number(q.rows[0].sakura_x_free_spins),bonusTotalSpins:Number(q.rows[0].sakura_x_bonus_total_spins),xMarkers:q.rows[0].sakura_x_bonus_x||[],balanceCents:Number(q.rows[0].balance_cents)};});}
export async function playSakuraXSlots(id,input){return transaction(id,async(client,user)=>{const before=Number(user.sakura_x_free_spins||0),isFree=before>0,stake=isFree?0:validateStake(input.stakeCents);if(!isFree&&stake>Number(user.balance_cents))fail(409,"Недостаточно виртуальных монет.");const unit=isFree?Number(user.sakura_x_free_spin_bet_cents||1000):stake;let markers=Array.isArray(user.sakura_x_bonus_x)?user.sakura_x_bonus_x:[];if(isFree)markers=sxMarker(markers);const grid=Array.from({length:3},()=>Array.from({length:5},sxSymbol)),result=sxPayout(grid,unit,markers),scatter=grid.flat().filter(s=>s==="bonus").length,awarded=!isFree&&scatter>=3?sxCount():0,after=Math.max(0,before-(isFree?1:0))+awarded,finished=isFree&&after===0,next=finished?[]:markers,total=finished?0:(awarded||Number(user.sakura_x_bonus_total_spins||0));const q=await client.query("UPDATE users SET balance_cents=balance_cents-$2+$3,sakura_x_free_spins=$4,sakura_x_free_spin_bet_cents=$5,sakura_x_bonus_total_spins=$6,sakura_x_bonus_x=$7::jsonb WHERE telegram_id=$1 RETURNING balance_cents,sakura_x_free_spins,sakura_x_bonus_total_spins,sakura_x_bonus_x",[String(id),stake,result.payout,after,awarded?unit:(after?unit:1000),total,JSON.stringify(next)]);await client.query("INSERT INTO game_history (telegram_id,game,stake_cents,payout_cents,multiplier,outcome) VALUES ($1,'sakura_x_slots',$2,$3,$4,$5)",[String(id),stake,result.payout,unit?result.payout/unit:0,result.payout>0?"win":"loss"]);return{grid:result.shown,wins:result.wins,scatterCount:scatter,awardedFreeSpins:awarded,freeSpins:Number(q.rows[0].sakura_x_free_spins),bonusTotalSpins:Number(q.rows[0].sakura_x_bonus_total_spins),xMarkers:q.rows[0].sakura_x_bonus_x||[],xMultiplier:result.mult,payoutCents:result.payout,isFreeSpin:isFree,stakeCents:stake,balanceCents:Number(q.rows[0].balance_cents),bonusFinished:finished};});}
