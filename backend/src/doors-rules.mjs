export const steps = 6;
export const modes = Object.freeze(["doors", "bridge"]);
export const minStake = 100;
export const maxStake = 1_000_000;
export const multiplier = step => step > 0 ? 0.88 * 2 ** step : 0;

function requireCondition(condition, message, status = 409) {
  if (!condition) throw Object.assign(new Error(message), { status });
}

export function start(previous, balance, input, id, randomInt) {
  const { mode, stakeCents, roundId } = input;
  requireCondition(modes.includes(mode), "Выберите режим", 400);
  requireCondition(Number.isSafeInteger(stakeCents) && stakeCents >= minStake && stakeCents <= maxStake,
    "Ставка от 1 до 10 000 ₵", 400);
  requireCondition(roundId === (previous?.id ?? null) && previous?.phase !== "playing", "Раунд изменился");
  requireCondition(balance >= stakeCents, "Недостаточно монет");
  return {
    id, mode, stakeCents, phase: "playing", step: 0,
    safe: Array.from({ length: steps }, () => randomInt(2)),
    choices: []
  };
}

export function move(round, action, { roundId, step, side }) {
  requireCondition(round?.phase === "playing" && roundId === round.id && step === round.step,
    "Ход уже обработан или раунд изменился");
  if (action === "finish") {
    requireCondition(step > 0, "Пройдите первый шаг");
    round.phase = "finished";
    return;
  }
  requireCondition(action === "pick" && (side === 0 || side === 1), "Выберите сторону", 400);
  round.choices.push(side);
  if (side !== round.safe[step]) {
    round.phase = "lost";
    return;
  }
  round.step++;
  if (round.step === steps) round.phase = "won";
}

export function view(round, balanceCents) {
  if (!round) return { phase: "idle", roundId: null, step: 0, history: [], balanceCents, payoutCents: 0 };
  const { id, mode, stakeCents, phase, step, safe, choices } = round;
  return {
    roundId: id, mode, stakeCents, phase, step, balanceCents,
    history: choices.map((side, i) => ({ side, safe: safe[i] })),
    payoutCents: phase === "lost" ? 0 : Math.round(stakeCents * multiplier(step))
  };
}
