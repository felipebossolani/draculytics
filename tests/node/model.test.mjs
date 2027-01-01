// The chart follows the question, unless somebody chose it by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { changed, question } from "../../web/src/model.js";
import { GRAIN } from "../../web/src/format.js";

const byCity = question({ agg: "avg", col: 1, by: 0, grain: GRAIN.text });

test("Should_DrawALine_When_AQuestionMovesFromACategoryToTime", () => {
  assert.equal(byCity.chart, "bars");
  assert.equal(changed(byCity, { by: 2, grain: GRAIN.week }).chart, "line");
});

test("Should_KeepTheChart_When_ItWasChosenByHand", () => {
  const byMonth = question({ agg: "avg", col: 1, by: 2, grain: GRAIN.month, chart: "columns" });
  assert.equal(changed(byMonth, { grain: GRAIN.week }).chart, "columns");
  assert.equal(changed(byCity, { chart: "columns" }).chart, "columns");
});
