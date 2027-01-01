// One clock for every chart. When a filter is applied, all marks drain and refill together,
// like liquid settling in a glass, in less than 400 ms.

const TIME = 380;
const DRAIN = 0.3;

export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Length of a mark at a moment `u` from 0 to 1, going from `a` to `b` by way of almost empty. */
export function level(u, a, b) {
  if (u >= 1) return b;
  const low = a * b > 0 ? Math.sign(a) * Math.min(Math.abs(a), Math.abs(b)) * 0.15 : 0;
  if (u < DRAIN) {
    const k = u / DRAIN;
    return a + (low - a) * k * k * (3 - 2 * k);
  }
  const v = (u - DRAIN) / (1 - DRAIN);
  return low + (b - low) * (1 - Math.exp(-4.6 * v) * Math.cos(7.5 * v) * (1 - v * v * v));
}

/** How much the surface leans, from -1 to 1, calming down to nothing. */
export function lean(u) {
  if (u >= 1 || u <= 0) return 0;
  return Math.sin(u * 19) * Math.exp(-2.6 * u) * (1 - u);
}

const running = new Set();
let started = 0;
let frame = 0;

function tick(now) {
  const u = Math.min((now - started) / TIME, 1);
  for (const draw of running) draw(u);
  if (u < 1) {
    frame = requestAnimationFrame(tick);
  } else {
    running.clear();
    frame = 0;
  }
}

/** Starts all drawings at the same instant. Each one is called with the moment from 0 to 1. */
export function pour(draws) {
  if (still() || document.hidden) {
    for (const draw of draws) draw(1);
    return;
  }
  if (frame) cancelAnimationFrame(frame);
  for (const draw of running) draw(1);
  running.clear();
  for (const draw of draws) {
    running.add(draw);
    draw(0);
  }
  started = performance.now();
  frame = requestAnimationFrame(tick);
}
