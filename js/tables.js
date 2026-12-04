// Чистая математика и таблицы выплат всех игр (без DOM — можно проверять в Node).
export const EDGE = 0.03;
export const RTP = 1 - EDGE;

/* ───────────── Рулетка (европейская, 37 карманов) ───────────── */
export const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
export const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const colorOf = (n) => (n === 0 ? "green" : REDS.has(n) ? "red" : "black");
export const ROULETTE_BETS = [
  { id: "red", label: "КРАСНОЕ", mult: 2, test: (n) => REDS.has(n) },
  { id: "black", label: "ЧЁРНОЕ", mult: 2, test: (n) => n > 0 && !REDS.has(n) },
  { id: "zero", label: "ZERO", mult: 36, test: (n) => n === 0 },
  { id: "even", label: "ЧЁТ", mult: 2, test: (n) => n > 0 && n % 2 === 0 },
  { id: "odd", label: "НЕЧЁТ", mult: 2, test: (n) => n % 2 === 1 },
  { id: "low", label: "1–18", mult: 2, test: (n) => n >= 1 && n <= 18 },
  { id: "high", label: "19–36", mult: 2, test: (n) => n >= 19 },
  { id: "d1", label: "1–12", mult: 3, test: (n) => n >= 1 && n <= 12 },
  { id: "d2", label: "13–24", mult: 3, test: (n) => n >= 13 && n <= 24 },
  { id: "d3", label: "25–36", mult: 3, test: (n) => n >= 25 },
];
// RTP каждой ставки = 36/37 (≈97.3%) для зеро и 2×18/37 / 3×12/37 для остальных.

/* ───────────── Плинко ───────────── */
const RISK = {
  low: { lo: 0.55, hi: 16, q: 1.45 },
  medium: { lo: 0.32, hi: 110, q: 1.9 },
  high: { lo: 0.18, hi: 420, q: 2.5 },
};
export const PLINKO_ROWS = [8, 12, 16];
export const PLINKO_RISKS = ["low", "medium", "high"];

export function binom(n) {
  const p = [1];
  for (let k = 1; k <= n; k++) p.push((p[k - 1] * (n - k + 1)) / k);
  const t = 2 ** n;
  return p.map((v) => v / t);
}
const roundMult = (v) => (v >= 100 ? Math.round(v) : v >= 10 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100);
export function plinkoTable(rows, risk) {
  const { lo, hi, q } = RISK[risk];
  const H = Math.pow(hi, rows / 16);
  const half = rows / 2;
  const pr = binom(rows);
  const raw = pr.map((_, k) => lo * Math.pow(H / lo, Math.pow(Math.abs(k - half) / half, q)));
  const k = RTP / raw.reduce((a, v, i) => a + v * pr[i], 0);
  return raw.map((v) => roundMult(v * k));
}
export const plinkoRTP = (rows, risk) => {
  const t = plinkoTable(rows, risk), p = binom(rows);
  return t.reduce((a, m, i) => a + m * p[i], 0);
};

/* ───────────── Слоты (3 барабана, центральная линия) ───────────── */
export const SLOT_SYMS = [
  { id: "cherry", w: 30 },
  { id: "lemon", w: 26 },
  { id: "bell", w: 17 },
  { id: "bar", w: 12 },
  { id: "gem", w: 9 },
  { id: "seven", w: 6 },
];
export const SLOT_PAY = { cherry: 6, lemon: 10, bell: 20, bar: 40, gem: 90, seven: 250 };
export const SLOT_TWO_CHERRY = 1.8;
export const slotLinePay = (line) => {
  if (line[0] === line[1] && line[1] === line[2]) return SLOT_PAY[line[0]];
  return line.filter((s) => s === "cherry").length === 2 ? SLOT_TWO_CHERRY : 0;
};
export function slotRTP() {
  const total = SLOT_SYMS.reduce((a, s) => a + s.w, 0);
  let rtp = 0;
  for (const a of SLOT_SYMS) for (const b of SLOT_SYMS) for (const c of SLOT_SYMS) {
    rtp += ((a.w * b.w * c.w) / total ** 3) * slotLinePay([a.id, b.id, c.id]);
  }
  return rtp;
}

/* ───────────── Кейсы ───────────── */
export const CASES = [
  {
    id: "bronze", name: "Бронзовый", price: 50, tone: "bronze",
    items: [
      { m: 0.3, w: 470 }, { m: 0.6, w: 220 }, { m: 1, w: 180 }, { m: 1.5, w: 120 },
      { m: 2.5, w: 60 }, { m: 5, w: 24 }, { m: 15, w: 6 }, { m: 50, w: 1 },
    ],
  },
  {
    id: "silver", name: "Серебряный", price: 200, tone: "silver",
    items: [
      { m: 0.2, w: 827 }, { m: 0.5, w: 200 }, { m: 1, w: 170 }, { m: 2, w: 110 },
      { m: 4, w: 50 }, { m: 10, w: 20 }, { m: 30, w: 6 }, { m: 100, w: 1 },
    ],
  },
  {
    id: "gold", name: "Золотой", price: 1000, tone: "gold",
    items: [
      { m: 0.2, w: 1184 }, { m: 0.5, w: 170 }, { m: 1, w: 150 }, { m: 2, w: 120 },
      { m: 5, w: 50 }, { m: 12, w: 20 }, { m: 40, w: 6 }, { m: 200, w: 1 },
    ],
  },
];
export const caseRTP = (c) => {
  const t = c.items.reduce((a, i) => a + i.w, 0);
  return c.items.reduce((a, i) => a + (i.m * i.w) / t, 0);
};
export const rarityOf = (m) => (m >= 50 ? "legend" : m >= 10 ? "epic" : m >= 3 ? "rare" : m >= 1 ? "good" : m > 0 ? "common" : "empty");
