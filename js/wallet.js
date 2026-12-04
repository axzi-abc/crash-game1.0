// Общий виртуальный кошелёк: баланс, история игр, статистика и бонусы.
// Все суммы хранятся в «центах» (1 ₵ = 100). Реальных денег нет.
const K = {
  bal: "arcade-balance-cents",
  hist: "arcade-history-v1",
  stats: "arcade-stats-v1",
  bonus: "arcade-bonus-v1",
};

export const START_CENTS = 100000;
export const DAILY_CENTS = 50000;
export const TOPUP_CENTS = 100000;
export const DAY_MS = 86400000;

const ls = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  },
};

export const fmt = (cents) =>
  (cents / 100).toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const emptyStats = () => ({ played: 0, wins: 0, wagered: 0, returned: 0, bestMult: 0, bestWin: 0 });

let balance = (() => {
  const n = ls.get(K.bal, START_CENTS);
  return Number.isSafeInteger(n) && n >= 0 ? n : START_CENTS;
})();

const subs = new Set();
const emit = () => subs.forEach((fn) => { try { fn(balance); } catch {} });
const commit = () => { ls.set(K.bal, balance); emit(); };

window.addEventListener("storage", (e) => {
  if (e.key !== K.bal || e.newValue === null) return;
  const n = Number(JSON.parse(e.newValue));
  if (Number.isSafeInteger(n) && n >= 0) { balance = n; emit(); }
});

export const wallet = {
  get balance() { return balance; },
  on(fn) { subs.add(fn); return () => subs.delete(fn); },
  canSpend(cents) { return Number.isSafeInteger(cents) && cents > 0 && cents <= balance; },
  spend(cents) {
    if (!this.canSpend(cents)) return false;
    balance -= cents;
    commit();
    return true;
  },
  add(cents) {
    if (!Number.isSafeInteger(cents) || cents <= 0) return;
    balance += cents;
    commit();
  },
  reset() { balance = START_CENTS; commit(); },

  record({ game, stake, payout, mult = 0, note = "" }) {
    const list = ls.get(K.hist, []);
    list.unshift({ t: Date.now(), game, stake, payout, mult, note });
    ls.set(K.hist, list.slice(0, 100));
    const s = { ...emptyStats(), ...ls.get(K.stats, {}) };
    s.played += 1;
    s.wagered += stake;
    s.returned += payout;
    if (payout > stake) s.wins += 1;
    if (payout > stake) s.bestWin = Math.max(s.bestWin, payout - stake);
    s.bestMult = Math.max(s.bestMult, mult);
    ls.set(K.stats, s);
  },
  history() { return ls.get(K.hist, []); },
  stats() { return { ...emptyStats(), ...ls.get(K.stats, {}) }; },
  clearHistory() { ls.set(K.hist, []); ls.set(K.stats, emptyStats()); },

  // Ежедневный бонус и демо-пополнение — только виртуальные монеты.
  nextDailyAt() { return Number(ls.get(K.bonus, 0)) + DAY_MS; },
  dailyReady() { return Date.now() >= this.nextDailyAt(); },
  claimDaily() {
    if (!this.dailyReady()) return false;
    ls.set(K.bonus, Date.now());
    this.add(DAILY_CENTS);
    return true;
  },
  canTopUp() { return balance < START_CENTS; },
  topUp() {
    if (!this.canTopUp()) return false;
    this.add(TOPUP_CENTS);
    return true;
  },
};
