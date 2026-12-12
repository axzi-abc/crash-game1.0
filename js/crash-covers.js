import { scenery } from "./scenery.js?v=3";

// Render one representative frame per visible card. No animation loop in the lobby.
const moments = { orbit: 2.4, deep: 2.7, sun: 1.1, drift: 1.8, wave: 1.4, alpine: 0.8 };
const covers = document.querySelectorAll("canvas[data-cover]");
function draw(canvas) {
  const mode = canvas.dataset.cover;
  scenery(canvas, mode, { stillAt: moments[mode] });
}
if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver(entries => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      draw(target);
    }
  }, { rootMargin: "140px" });
  covers.forEach(canvas => observer.observe(canvas));
} else {
  covers.forEach(draw);
}
