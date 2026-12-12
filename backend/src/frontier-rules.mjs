export const themes = ["frontier", "atlantis", "nova"];
export const prices = [100000, 200000, 500000, 800000];
export const rows = 6;
export const lines = [
  ...Array.from({length:rows}, (_,i) => Array(5).fill(i)),
  [0,1,2,1,0], [2,1,0,1,2], [3,4,5,4,3], [5,4,3,4,5]
];
export const pays = [[5,10,20],[6,12,24],[7,14,30],[8,16,36],[10,20,45],[12,24,60]];
export const middle = [6,7,8,11,12,13,16,17,18];

// Move the original 5×3 board down one row, preserving bonus progress.
export function upgrade(state) {
  if (state.grid?.length !== 15) return state;
  return {...state,
    grid:[0,2,4,1,3,...state.grid,2,1,0,4,3,5,3,1,0,4],
    locks:Object.fromEntries(Object.entries(state.locks).map(([i,x]) => [Number(i)+5,x]))
  };
}
const weights = [23,43,60,74,85,93,97];

export function initial() {
  return {version:0, left:0, total:0, unit:0, earned:0, locks:{}, grid:null};
}

function check(ok, message) {
  if (!ok) throw Object.assign(new Error(message), {status:409});
}

function bonus(random, stake, purchased) {
  const total = 9 + random(4);
  const unit = purchased ? Math.floor(stake / (total * 7)) : Math.floor(stake * 2 / 3);
  return {total, left:total, unit, earned:0, purchase:purchased ? stake : 0, locks:{}};
}

function draw(random, free) {
  if (!free && random(70) === 0) return 7;
  const roll = random(97);
  return weights.findIndex(limit => roll < limit);
}

export function settle(grid, unit) {
  const wins = [];
  let payout = 0;
  for (const line of lines) {
    let target, extra = 0;
    const cells = [];
    for (let col=0; col<5; col++) {
      const index = line[col]*5 + col;
      const symbol = grid[index];
      if (symbol === 7) break;
      if (symbol < 0) extra += -symbol - 1;
      else if (symbol !== 6) {
        target ??= symbol;
        if (target !== symbol) break;
      }
      cells.push(index);
    }
    if (cells.length < 3) continue;
    const base = pays[target ?? 5][cells.length-3];
    payout += Math.floor(unit * base * (1 + extra) / lines.length);
    wins.push(...cells);
  }
  return {wins,payout};
}

export function advance(previous, balance, input, random) {
  previous = upgrade(previous);
  const {action, version, amount} = input;
  check(version === previous.version, "Состояние изменилось. Обновите игру.");
  const free = previous.left > 0;
  const buy = action === "buy";
  check(free ? action === "free" : buy || action === "spin", "Обновите состояние бонуса.");
  const cost = free ? 0 : amount;
  check(buy ? prices.includes(cost) : free || (Number.isSafeInteger(cost) && cost >= 1000 && cost <= 1e9), "Проверьте ставку.");
  check(cost <= balance, "Недостаточно монет");
  const state = {...previous,version:version+1,locks:{...previous.locks}};
  if (buy) {
    Object.assign(state, bonus(random,cost,true));
    return {state, balance:balance-cost, cost, payout:0, wins:[]};
  }
  if (free) {
    const available = middle.filter(i => !state.locks[i]);
    if (available.length && random(100) < 42) {
      state.locks[available[random(available.length)]] = [2,3,5][random(3)];
    }
  }
  const grid = Array.from({length:5*rows}, (_,i) => state.locks[i] ? -state.locks[i] : draw(random,free));
  const unit = free ? state.unit : cost;
  const {wins,payout} = settle(grid,unit);
  state.grid = grid;
  if (free) {
    state.left--;
    state.earned += payout;
    if (!state.left) {
      state.locks = {};
      state.purchase = 0;
      state.grid = grid.map(s => s < 0 ? draw(random,true) : s);
    }
  } else if (grid.filter(s => s === 7).length >= 3) {
    Object.assign(state, bonus(random,cost,false));
  }
  const next = balance-cost+payout;
  check(Number.isSafeInteger(next),"Превышен лимит баланса");
  return {state,grid,wins,payout,balance:next,cost,unit};
}
