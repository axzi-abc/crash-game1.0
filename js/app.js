import {CrashEngine} from "./engine.js";
import {GameUI} from "./ui.js";
import {loadServerBalance} from "./game-account.js";

const engine = new CrashEngine({
  countdownMs: 7000,
  growthRate: .000075,
  edge: .03,
  random: () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296
});

async function boot() {
  try {
    const serverBalance = await loadServerBalance();
    if (serverBalance !== null) {
      engine.balance = serverBalance;
      engine.persistBalance();
    }
  } catch (error) {
    console.warn("ARCADE account balance could not be loaded; using local demo balance:", error.message);
  }
  new GameUI(engine);
  engine.start();
}

boot();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}
