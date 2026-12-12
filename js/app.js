import {CrashEngine} from "./engine.js?v=288";
import {GameUI} from "./ui.js?v=287";

const engine = new CrashEngine({
  countdownMs: 7000,
  growthRate: .000075,
  edge: .12,
  random: () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296
});

new GameUI(engine);
engine.start();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js?v=287").catch(() => {}));
}
