// The example files of the front page: what the engine reads is what was written in them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DuckDBInstance } from "@duckdb/node-api";
import { EXAMPLES } from "../../web/src/examples.js";
import { open } from "./helpers.mjs";

const path = (id) => fileURLToPath(new URL(`../../web/examples/${EXAMPLES.find((x) => x.id === id).file}`, import.meta.url));

/** Money as a whole number, without passing through floating point. */
const cents = (value) => {
  const [units, rest = ""] = String(value).split(".");
  return BigInt(units + rest.padEnd(2, "0"));
};

/** Opens one, checks what the front page says about it, and returns its profile and a way to add up. */
async function read(id, options) {
  const { rows, bytes } = EXAMPLES.find((x) => x.id === id);
  const data = readFileSync(path(id));
  assert.ok(Math.abs(data.length / bytes - 1) < 0.06, `${id} has ${data.length} bytes`);
  const e = await open(data, options);
  const profile = e.call({ op: "profile" });
  assert.equal(profile.rows, rows);
  for (const c of profile.columns) assert.deepEqual([c.name, c.bad, c.blanks, c.ask], [c.name, 0, 0, ""]);
  const sum = (col) => cents(e.call({ op: "ask", agg: "sum", col: profile.columns.findIndex((c) => c.name === col), by: -1, grain: 0, limit: 1 }).values[0]);
  return { data, profile, sum, suggested: e.call({ op: "suggest" }) };
}

test("Should_LeaveTheTotalOut_When_TheCastleLedgerIsRead", async () => {
  const { data, profile, sum, suggested } = await read("castle", { sheet: 1 });
  // The last line of the sheet is the sum of the others, so counting it doubles the result.
  const doubled = (await open(data, { sheet: 1, keep_totals: true })).call({ op: "ask", agg: "sum", col: 4, by: -1, grain: 0, limit: 1 });
  assert.equal(cents(doubled.values[0]), sum("Amount") * 2n);
  assert.equal(profile.title, "Castle ledger, 2019 to 2025");
  assert.deepEqual(profile.sheets, ["Cover", "Ledger", "Staff"]);
  assert.equal(profile.totalRows, 1);
  assert.equal(suggested.length, 4);
});

test("Should_ReadEveryFare_When_TheNightTrainIsRead", async () => {
  const { data, profile, sum, suggested } = await read("train");
  const wrote = data.toString("latin1").split("\r\n").slice(1).filter(Boolean).reduce((sum, line) => sum + Number(line.split(";")[5].replace(/\D/g, "")), 0);
  assert.equal(sum("Fare"), BigInt(wrote));
  assert.ok(profile.columns[2].top.includes("Törzburg"));
  assert.equal(suggested.length, 4);
});

test("Should_MatchDuckDB_When_TheGarlicExchangeIsRead", async () => {
  const con = await (await DuckDBInstance.create(":memory:", { threads: "2" })).connect();
  const [[written]] = (await con.runAndReadAll(`SELECT (sum(total_eur) * 100)::BIGINT FROM '${path("garlic")}'`)).getRows();
  const { sum, suggested } = await read("garlic");
  assert.equal(sum("total_eur"), written);
  assert.equal(suggested.length, 4);
});
