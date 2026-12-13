// Coin toss mechanics: ballistic flight (launch impulse + gravity), constant spin about the
// horizontal axis, a fall whose rotation is retargeted smoothly to the server result,
// then a damped bounce and a flat-settling wobble. Result is decided by the server;
// the animation only chooses how many half-turns to make so it lands on the right face.
const PI = Math.PI;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function runCoinPhysics(coin, { resultPromise, duration = 3500, reducedMotion = false } = {}) {
  const arena = coin.closest(".coin-arena");
  const shadow = arena?.querySelector(".coin-shadow");
  const size = coin.offsetWidth || 156;
  const apex = Math.max(12, arena.clientHeight * .56 - size * .58 - 30);
  const initial = coin.restAngle || 0;
  if (reducedMotion) return resultPromise.then(result => {
    if (!["heads","tails"].includes(result?.side)) throw new Error("Invalid coin side");
    coin.restAngle = result.side === "tails" ? PI : 0;
    coin.drawPose(0,coin.restAngle,0,0,0);
    return result;
  });
  const flight = duration * 0.68 / 1000;            // s, up+down
  const g = 8 * apex / (flight * flight);                                    // apex at flight/2
  const vy0 = g * flight / 2;
  const omega = 16 + Math.random() * 2;                  // rad/s
  const tilt0 = (Math.random() - 0.5) * 0.16;                                // slight off-axis spin
  const roll0 = (Math.random() - 0.5) * 0.10;
  const drift = (Math.random() - 0.5) * size * 0.25;

  let result = null, failure = null, settled = false;
  resultPromise.then(r => { if (r) result = r; else failure = new Error("Нет результата"); }, e => { failure = e || new Error("Coin flip failed"); });

  const apply = (h, theta, tilt, roll, x) => {
    coin.drawPose(h, theta, tilt, roll, x);
    if (shadow) {
      const k = 1 / (1 + h / 160);
      shadow.style.transform = `translateX(-50%) scale(${(0.45 + 0.6 * k).toFixed(3)})`;
      shadow.style.opacity = (0.15 + 0.4 * k).toFixed(3);
    }
  };

  return new Promise((resolve, reject) => {
    let t0 = performance.now(), last = t0;
    let phase = "rise", theta = initial, h = 0, vy = vy0;
    let fall = null, bounce = null, settleStart = 0, landTheta = 0;

    const finish = () => {
      if (settled) return; settled = true;
      apply(0, landTheta, 0, 0, 0);
      coin.restAngle = result.side === "tails" ? PI : 0;
      resolve(result);
    };

    function frame(now) {
      if (settled) return;
      const dt = Math.min(0.034, (now - last) / 1000); last = now;
      const t = (now - t0) / 1000;
      if (failure) { settled = true; apply(0, Math.round(theta / PI) * PI, 0, 0, 0); reject(failure); return; }

      if (phase === "rise") {
        vy -= g * dt; h += vy * dt; theta += omega * dt;
        if (vy <= 0) { phase = "apex"; h = Math.min(h, apex); }
      } else if (phase === "apex") {
        // hold the top of the arc (tiny float) until the server answers
        theta += omega * dt;
        h = apex - 1.5 + Math.sin(t * 5) * 1.5;
        if (result) {
          const side = result.side;
          if (side !== "heads" && side !== "tails") { settled = true; reject(new Error("Invalid coin side")); return; }
          const parity = side === "tails" ? 1 : 0;
          const fallT = flight / 2, m0 = omega * fallT;
          // smallest integer half-turn count with matching parity that keeps the spin from stalling
          let n = Math.ceil((theta + 0.7 * m0) / PI);
          if (((n % 2) + 2) % 2 !== parity) n += 1;
          fall = { t: 0, T: fallT, th0: theta, th1: n * PI, m0, h0: h };
          landTheta = n * PI; phase = "fall"; vy = 0;
        }
      } else if (phase === "fall") {
        fall.t += dt;
        const u = clamp(fall.t / fall.T, 0, 1);
        const u2 = u * u, u3 = u2 * u;
        // Hermite: start slope = current spin, end slope = 0
        theta = (2*u3 - 3*u2 + 1) * fall.th0 + (u3 - 2*u2 + u) * fall.m0 + (-2*u3 + 3*u2) * fall.th1;
        h = fall.h0 * (1 - u * u);
        if (u >= 1) {
          theta = fall.th1; h = 0;
          phase = "bounce"; bounce = { vy: Math.sqrt(2 * g * apex) * 0.2, n: 0, t: 0 };
        }
      } else if (phase === "bounce") {
        bounce.vy -= g * dt; h += bounce.vy * dt;
        if (h <= 0) {
          h = 0; bounce.n++;
          bounce.vy = -bounce.vy * 0.32;
          if (bounce.n >= 2 || bounce.vy < 25) { phase = "settle"; settleStart = now; }
        }
        theta = landTheta;
      } else if (phase === "settle") {
        const s = (now - settleStart) / 1000;
        const decay = Math.exp(-s * 7);
        const rock = decay * Math.cos(s * 22) * 0.07;      // flat-settling rock, dies out
        apply(0, landTheta + rock, tilt0 * decay * 0.5, roll0 * decay, 0);
        if (s > 0.55) { finish(); return; }
        requestAnimationFrame(frame); return;
      }

      const spread = phase === "fall" ? (1 - clamp(fall.t / fall.T, 0, 1)) : 1;
      const x = drift * Math.min(1, h / apex) * (phase === "bounce" ? 0 : 1);
      apply(h, theta, tilt0 * spread, roll0 * spread, x);
      requestAnimationFrame(frame);
    }
    apply(0, initial, 0, 0, 0);
    requestAnimationFrame(frame);
  });
}
