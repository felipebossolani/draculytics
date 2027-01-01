// Broken and hostile files: the engine may refuse them, but never crash, hang or read outside them.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DuckDBInstance } from "@duckdb/node-api";
import { load, dice, xlsx } from "./helpers.mjs";

const ROUNDS = Number(process.env.FUZZ_ROUNDS ?? 1500);
const SEED = Number(process.env.FUZZ_SEED ?? 412);

const csv = new TextEncoder().encode('Report\n\ncity;day;amount;n\n"Cluj; old";01/02/2024;R$ 1.234,50;1\nBran;15/02/2024 10:30;-3,2;2\nTotal;;1.231,30;3\n');
const book = xlsx([{ name: "A", rows: [["city", "day", "v"], ["Cluj", { v: 45292, s: 1 }, 1.5], ["Bran", { v: 45293.5, s: 1 }, -2]] }, { name: "B", rows: [["x"], [1]] }], { formats: ["dd/mm/yyyy"] });

async function parquet() {
  const dir = mkdtempSync(join(tmpdir(), "dq-fuzz-"));
  const con = await (await DuckDBInstance.create(":memory:")).connect();
  const out = [];
  for (const [codec, version] of [["uncompressed", "V1"], ["uncompressed", "V2"], ["snappy", "V2"], ["zstd", "V1"]]) {
    const file = join(dir, `${codec}${version}.parquet`);
    await con.run(`COPY (SELECT i, i % 7 = 0 b, 'city ' || (i % 5) c, DATE '2024-01-01' + i::INTEGER d, (i * 1.25)::DECIMAL(20,2) m, CASE WHEN i % 3 = 0 THEN NULL ELSE i / 7 END f FROM range(300) r(i)) TO '${file}' (FORMAT parquet, CODEC '${codec}', PARQUET_VERSION ${version})`);
    out.push(new Uint8Array(readFileSync(file)));
  }
  rmSync(dir, { recursive: true });
  return out;
}

function damage(d, data) {
  const out = Uint8Array.from(d.chance(0.25) ? data.subarray(0, d.int(data.length)) : data);
  for (let k = d.int(8); k >= 0 && out.length; k--) {
    const at = d.int(out.length);
    const how = d.int(4);
    if (how === 0) out[at] = d.int(256);
    if (how === 1) out[at] ^= 1 << d.int(8);
    if (how === 2) out.copyWithin(at, d.int(out.length), d.int(out.length));
    if (how === 3) out.fill(d.pick([0, 255, 10, 34]), at, at + d.int(6));
  }
  return out;
}

const KNOWN = ["empty", "unknown", "oldExcel", "locked", "damaged", "tooLarge", "unsupported", "noTable"];

async function attack(name, bases, rounds) {
  const d = dice(SEED);
  let e = await load();
  let read = 0;
  for (let i = 0; i < rounds; i++) {
    const data = damage(d, d.pick(bases));
    try {
      e.start(data.length);
      e.push(data);
      e.open({ header: d.int(3), keep_totals: d.chance(0.3) });
      let steps = 0;
      while (e.step(200)) assert.ok(++steps < 100000, "endless reading");
      const p = e.call({ op: "profile" });
      for (const q of e.call({ op: "suggest" })) e.call({ op: "ask", ...q });
      if (p.rows) {
        e.call({ op: "preview", limit: 5 });
        for (let c = 0; c < p.columns.length; c++) {
          e.call({ op: "bad", col: c });
          if (p.format !== "snapshot") e.call({ op: "fix", col: c, kind: d.pick(["text", "number", "date"]) });
        }
      }
      read++;
    } catch (error) {
      if (error instanceof WebAssembly.RuntimeError || !KNOWN.includes(error.code)) {
        if (process.env.FUZZ_KEEP) writeFileSync(process.env.FUZZ_KEEP, data);
        error.message = `${name} round ${i} seed ${SEED}: ${error.message}`;
        throw error;
      }
    }
    // Memory must not grow with every bad file.
    if (i % 300 === 299) assert.ok(e.x.memory.buffer.byteLength < 1e9, "memory grows");
  }
  console.log(`${name}: ${rounds} damaged files, ${read} still readable`);
}

test("Should_RefuseOrRead_When_TextIsDamaged", () => attack("csv", [csv], ROUNDS));
test("Should_RefuseOrRead_When_ExcelIsDamaged", () => attack("xlsx", [book], ROUNDS));
test("Should_RefuseOrRead_When_ParquetIsDamaged", async () => attack("parquet", await parquet(), ROUNDS));
test("Should_RefuseOrRead_When_ExportedDataIsDamaged", async () => {
  const e = await load();
  e.start(csv.length); e.push(csv); e.open(); while (e.step(100));
  await attack("snapshot", [e.raw({ op: "snapshot", cols: [0, 1, 2, 3] })], ROUNDS);
});
