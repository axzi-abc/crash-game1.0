export const CELLS = 25;

function requireValue(condition, message, status = 400) {
  if (condition) return;
  throw Object.assign(new Error(message), { status });
}

// Exact combinatorial survival probability, without rounding away house edge.
function survivalFraction(bombs, opened) {
  let wins = 1n, outcomes = 1n;
  for (let i = 0; i < opened; i++) {
    wins *= BigInt(CELLS - bombs - i);
    outcomes *= BigInt(CELLS - i);
  }
  return { wins, outcomes };
}

// Hundredths of a gross multiplier: 88% divided by survival probability.
export function odds(bombs, opened) {
  if (!opened) return 100;
  const {wins, outcomes} = survivalFraction(bombs, opened);
  return 88 * Number(outcomes) / Number(wins);
}

export function startBoard({stakeCents, bombs}, balance, id, randomInt) {
  requireValue(Number.isSafeInteger(stakeCents) && stakeCents >= 1000 && stakeCents <= 1e9, "Ставка от 10 до 10 000 000 ₵");
  requireValue(Number.isInteger(bombs) && bombs >= 1 && bombs < CELLS, "Выберите от 1 до 24 бомб");
  requireValue(stakeCents <= balance, "Недостаточно монет", 409);
  const cells = Array.from({length: CELLS}, (_, i) => i);
  for (let i = 0; i < bombs; i++) {
    const j = i + randomInt(CELLS - i);
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  return {id, stakeCents, bombs, mines: cells.slice(0, bombs), opened: [], hit: null, phase: "active"};
}

export function move(board, action, cell) {
  requireValue(board?.phase === "active", "Раунд уже завершён", 409);
  if (action === "cashout") {
    requireValue(board.opened.length > 0, "Сначала откройте клетку");
    board.phase = "won";
  } else {
    requireValue(action === "pick" && Number.isInteger(cell) && cell >= 0 && cell < CELLS, "Выберите клетку");
    if (board.opened.includes(cell)) return;
    if (board.mines.includes(cell)) {
      board.hit = cell;
      board.phase = "lost";
    } else {
      board.opened.push(cell);
      if (board.opened.length === CELLS - board.bombs) board.phase = "won";
    }
  }
}

export function publicBoard(board) {
  if (!board) return null;
  const {mines, ...view} = board;
  const multiplier = odds(board.bombs, board.opened.length);
  const payoutCents = board.phase !== "lost" && board.opened.length
    ? (() => {
        const {wins, outcomes} = survivalFraction(board.bombs, board.opened.length);
        return Number(BigInt(board.stakeCents) * 88n * outcomes / (100n * wins));
      })() : 0;
  return {...view, multiplier, payoutCents, ...(board.phase === "active" ? {} : {mines})};
}
