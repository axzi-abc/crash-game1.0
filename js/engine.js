import { crashPoint, multiplierAt, payoutCents, HOUSE_EDGE } from "./math.js";
import { wallet } from "./wallet.js";

export const Phase = Object.freeze({ COUNTDOWN: "countdown", RUNNING: "running", CRASHED: "crashed" });
export const MIN_BET_CENTS = 1000;

// Движок раундов Crash. Баланс общий и живёт в wallet.js.
export class CrashEngine extends EventTarget {
  constructor({ countdownMs = 7000, growthRate = 0.000075, edge = HOUSE_EDGE, random = Math.random } = {}) {
    super();
    this.config = { countdownMs, growthRate, edge, random };
    this.phase = Phase.COUNTDOWN;
    this.round = 0;
    this.deadline = 0;
    this.startedAt = 0;
    this.crashAt = 1;
    this.multiplier = 1;
    this.bet = null;
    this.history = [];
    this.timer = null;
    wallet.on(() => this.emit("balance"));
  }

  get balance() { return wallet.balance; }
  emit(type, detail = {}) { this.dispatchEvent(new CustomEvent(type, { detail: { ...this.snapshot(), ...detail } })); }
  snapshot() {
    return { phase: this.phase, round: this.round, balance: wallet.balance, bet: this.bet ? { ...this.bet } : null, multiplier: this.multiplier, history: [...this.history], deadline: this.deadline, startedAt: this.startedAt, crashAt: this.crashAt };
  }

  start() { if (this.timer) return; this.beginCountdown(); this.timer = setInterval(() => this.tick(), 40); }
  stop() { if (this.timer) { clearInterval(this.timer); this.timer = null; } }

  beginCountdown() {
    this.phase = Phase.COUNTDOWN;
    this.round++;
    this.deadline = performance.now() + this.config.countdownMs;
    this.startedAt = 0;
    this.multiplier = 1;
    this.crashAt = crashPoint(this.config.random, this.config.edge);
    this.bet = null;
    this.emit("countdown", { remaining: this.config.countdownMs });
  }

  placeBet(stakeCents) {
    if (this.phase !== Phase.COUNTDOWN || this.bet || !Number.isInteger(stakeCents) || stakeCents < MIN_BET_CENTS) return false;
    if (!wallet.spend(stakeCents)) return false;
    this.bet = { stake: stakeCents, cashedOut: false, payout: 0, at: 0 };
    this.emit("bet", { stake: stakeCents });
    return true;
  }

  cancelBet() {
    if (this.phase !== Phase.COUNTDOWN || !this.bet) return false;
    wallet.add(this.bet.stake);
    this.bet = null;
    this.emit("cancel");
    return true;
  }

  cashOut() {
    if (this.phase !== Phase.RUNNING || !this.bet || this.bet.cashedOut) return false;
    this.multiplier = multiplierAt(performance.now() - this.startedAt, this.config.growthRate);
    if (this.multiplier >= this.crashAt) { this.multiplier = this.crashAt; this.endRound(); return false; }
    const payout = payoutCents(this.bet.stake, this.multiplier);
    this.bet.cashedOut = true;
    this.bet.payout = payout;
    this.bet.at = Math.floor(this.multiplier * 100) / 100;
    wallet.add(payout);
    this.emit("cashout", { payout, multiplier: this.bet.at });
    return true;
  }

  tick() {
    const now = performance.now();
    if (this.phase === Phase.COUNTDOWN) {
      const remaining = Math.max(0, this.deadline - now);
      this.emit("tick", { remaining });
      if (remaining <= 0) { this.phase = Phase.RUNNING; this.startedAt = now; this.emit("start", { crashAt: this.crashAt }); }
      return;
    }
    if (this.phase === Phase.RUNNING) {
      this.multiplier = multiplierAt(now - this.startedAt, this.config.growthRate);
      if (this.multiplier >= this.crashAt) { this.multiplier = this.crashAt; this.endRound(); }
      else this.emit("tick", { elapsed: now - this.startedAt });
    }
  }

  endRound() {
    this.phase = Phase.CRASHED;
    const b = this.bet;
    if (b) wallet.record({ game: "Crash", stake: b.stake, payout: b.payout, mult: b.cashedOut ? b.at : 0, note: b.cashedOut ? `вывод ${b.at.toFixed(2)}×` : `краш ${this.crashAt.toFixed(2)}×` });
    const result = { round: this.round, multiplier: this.crashAt, won: !!b?.cashedOut, stake: b?.stake || 0, payout: b?.payout || 0 };
    this.history.unshift(result);
    this.history = this.history.slice(0, 14);
    this.emit("crash", result);
    setTimeout(() => this.beginCountdown(), 2200);
  }

  // Уход со страницы: ставка, сделанная до старта, возвращается.
  dispose() { if (this.phase === Phase.COUNTDOWN && this.bet) this.cancelBet(); this.stop(); }
  resetBalance() { if (this.phase === Phase.RUNNING && this.bet && !this.bet.cashedOut) return false; wallet.reset(); return true; }
}
