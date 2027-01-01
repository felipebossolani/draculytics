import { test } from "node:test";
import assert from "node:assert/strict";

// A clock turned by hand, so that the result does not depend on how busy the machine is.
let time = 1000;
let next = null;
let reduced = false;
globalThis.matchMedia = () => ({ matches: reduced });
globalThis.document = { hidden: false };
globalThis.performance = { now: () => time };
globalThis.requestAnimationFrame = (f) => { next = f; return 1; };
globalThis.cancelAnimationFrame = () => { next = null; };
const { level, pour } = await import("../../web/src/motion.js");

test("Should_MoveEveryChartOnOneClockAndRestBefore400ms_When_AFilterIsApplied", () => {
  const seen = [[], [], []];
  const start = time;
  pour(seen.map((list) => (u) => list.push(u)));
  while (next) { const f = next; next = null; time += 1000 / 60; f(time); }
  assert.ok(time - start < 400, `${time - start} ms`);
  assert.deepEqual(seen[0], seen[1]);
  assert.deepEqual(seen[1], seen[2]);
  assert.equal(seen[0].at(-1), 1);
});

test("Should_DrainThenRefillToTheExactLength_When_AMarkChanges", () => {
  assert.equal(level(0, 100, 60), 100);
  assert.ok(level(0.3, 100, 60) < 15);
  assert.equal(level(1, 100, 60), 60);
});

test("Should_DrawOnlyTheEnd_When_ReducedMotionIsAsked", () => {
  reduced = true;
  const seen = [];
  pour([(u) => seen.push(u)]);
  assert.deepEqual(seen, [1]);
  assert.equal(next, null);
});
