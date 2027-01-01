// Random tables and random questions, answered twice: by the engine and by DuckDB.
// ORACLE_TABLES and ORACLE_SEED change how much and what is tried.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DuckDBInstance } from "@duckdb/node-api";
import { open, dice } from "./helpers.mjs";

const TABLES = Number(process.env.ORACLE_TABLES ?? 120);
const QUESTIONS = 30;
const SEED = Number(process.env.ORACLE_SEED ?? 1476);

const WORDS = ["Cluj", "Brașov", "Sibiu", "São Paulo", "Bran, castle", 'the "old" town', "Ñuñoa", "a;b", "x\ty", "Turda", "Deva", "Reghin", "0 negative", "-", "Łódź", "Alba", "Iași", "Oradea"];

function makeTable(d) {
  const rows = d.pick([1, 2, 7, 60, 400, 2500]);
  const cities = WORDS.slice(0, 2 + d.int(WORDS.length - 2)).filter((w) => w !== "-");
  const scale = d.int(5);
  const big = d.chance(0.2) ? 1e11 : 1e4;
  const first = Date.UTC(1995 + d.int(30), d.int(12), 1 + d.int(28));
  const span = d.pick([3, 40, 400, 5000]);
  const timed = d.chance(0.4);
  const list = [];
  for (let i = 0; i < rows; i++) {
    const day = new Date(first + d.int(span) * 86400000);
    const secs = d.int(86400);
    list.push({
      city: d.chance(0.06) ? null : d.pick(cities),
      amount: d.chance(0.06) ? null : ((d.chance(0.3) ? -1 : 1) * Math.floor(d.next() * big * 10 ** scale)).toString(),
      n: d.chance(0.04) ? null : d.int(9) - 2,
      rate: d.chance(0.05) ? null : (d.next() - 0.5) * 10 ** (d.int(40) - 20),
      day: d.chance(0.05) ? null : day.toISOString().slice(0, 10),
      secs,
    });
    // A line with no value at all is not a row, and the engine skips it.
    const row = list.at(-1);
    if (["city", "amount", "n", "rate", "day"].every((name) => row[name] === null)) row.n = 0;
  }
  return { list, scale, timed };
}

const point = (digits, scale) => {
  const neg = digits.startsWith("-");
  const s = digits.replace("-", "").padStart(scale + 1, "0");
  return (neg ? "-" : "") + (scale ? `${s.slice(0, -scale)}.${s.slice(-scale)}` : s);
};

function thousands(text, sep, mark) {
  const [whole, part] = text.replace("-", "").split(".");
  return (text.startsWith("-") ? "-" : "") + whole.replace(/\B(?=(\d{3})+$)/g, sep) + (part ? mark + part : "");
}

/** Writes the same table the way people do: many separators, marks, currencies and date orders. */
function writeCsv(d, t) {
  const sep = d.pick([",", ";", "\t", "|"]);
  const comma = d.chance(0.5);
  const grouped = d.chance(0.5) && t.scale > 0;
  const money = d.pick(["", "", "R$ ", "$", "€"]);
  const order = d.pick(["iso", "iso", "dmy", "mdy"]);
  const quote = (s) => (s.includes(sep) || s.includes('"') || d.chance(0.05) ? `"${s.replace(/"/g, '""')}"` : s);
  const number = (digits) => {
    let s = point(digits, t.scale);
    s = grouped ? thousands(s, comma ? "." : ",", comma ? "," : ".") : comma ? s.replace(".", ",") : s;
    return money ? (s.startsWith("-") ? "-" + money + s.slice(1) : money + s) : s;
  };
  const date = (r) => {
    const [y, m, g] = r.day.split("-");
    const time = t.timed ? ` ${String(Math.floor(r.secs / 3600)).padStart(2, "0")}:${String(Math.floor(r.secs / 60) % 60).padStart(2, "0")}:${String(r.secs % 60).padStart(2, "0")}` : "";
    return (order === "iso" ? r.day : order === "dmy" ? `${g}/${m}/${y}` : `${m}/${g}/${y}`) + time;
  };
  const head = d.chance(0.2) ? ["Report of the year", ""] : [];
  const lines = [...head, ["City", "Amount", "N", "Rate", "Day"].join(sep)];
  for (const r of t.list) {
    lines.push([quote(r.city ?? ""), quote(r.amount === null ? "" : number(r.amount)), r.n ?? "", r.rate ?? "", r.day ? date(r) : ""].join(sep));
  }
  return { text: lines.join(d.chance(0.3) ? "\r\n" : "\n") + "\n", order, comma: comma && (t.scale > 0), decimal: comma ? "," : "." };
}

const GRAINS = {
  1: "year(day)", 2: "year(day)*4 + quarter(day) - 1", 3: "year(day)*12 + month(day) - 1",
  4: "floor((epoch(day::TIMESTAMP)/86400 + 3)/7)::BIGINT", 5: "(epoch(day::TIMESTAMP)/86400)::BIGINT",
  6: "month(day)", 7: "isodow(day)", 8: "secs // 3600",
};

const close = (a, b) => a === b || Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b), 1e-300);
const exact = (s) => { let t = String(s); if (t.includes(".")) t = t.replace(/0+$/, "").replace(/\.$/, ""); return t === "-0" ? "0" : t; };

async function prepare(db, t) {
  const con = await db.connect();
  await con.run(`CREATE OR REPLACE TABLE t (city VARCHAR, amount DECIMAL(24,${t.scale}), n INTEGER, rate DOUBLE, day DATE, secs INTEGER)`);
  const a = await con.createAppender("t");
  a.close?.();
  const values = t.list.map((r) => `(${r.city === null ? "NULL" : `'${r.city.replace(/'/g, "''")}'`},${r.amount === null ? "NULL" : point(r.amount, t.scale)},${r.n ?? "NULL"},${r.rate === null ? "NULL" : `'${r.rate}'::DOUBLE`},${r.day ? `DATE '${r.day}'` : "NULL"},${r.day ? r.secs : "NULL"})`);
  for (let i = 0; i < values.length; i += 500) await con.run(`INSERT INTO t VALUES ${values.slice(i, i + 500).join(",")}`);
  return con;
}

async function compare(d, e, con, t, note) {
  const p = e.call({ op: "profile" });
  assert.equal(p.rows, t.list.length, `rows ${note}`);
  const at = (name) => p.columns.findIndex((c) => c.name.toLowerCase() === name);
  const kinds = { amount: "number", n: "number", rate: "number", day: "date", city: "text" };
  const usable = new Set();
  for (const [name, kind] of Object.entries(kinds)) {
    const c = p.columns[at(name)];
    assert.ok(c, `column ${name} ${note}`);
    if (!t.list.some((r) => r[name] !== null)) continue;
    assert.equal(c.kind, kind, `kind of ${name} ${note}`);
    assert.equal(c.bad, 0, `unread values in ${name} ${note}`);
    assert.equal(c.blanks, t.list.filter((r) => r[name] === null).length, `blanks of ${name} ${note}`);
    usable.add(name);
  }
  const text = (name) => usable.has(name);
  let asked = 0;
  for (let q = 0; q < QUESTIONS; q++) {
    const by = d.pick(["city", "city", "day", "n", null].filter((b) => b === null || text(b)));
    const grain = by === "day" ? d.pick(t.timed ? [1, 2, 3, 4, 5, 6, 7, 8] : [1, 2, 3, 4, 5, 6, 7]) : by === "n" ? 9 : 0;
    const col = d.pick(["amount", "amount", "n", "rate", "city", "day"].filter(text));
    if (!col) continue;
    const aggs = col === "city" ? ["rows", "distinct"] : col === "day" ? ["rows", "min", "max", ...(t.timed ? [] : ["distinct"])] : ["rows", "sum", "avg", "median", "min", "max", "distinct"];
    const agg = d.pick(aggs);
    const where = [];
    // Filters are read from the value picker, as a person would do.
    [["city", 0], ["n", 9], ["day", 7]].forEach(([name, g], slot) => {
      if (!text(name) || d.chance(0.6)) { e.call({ op: "filter", slot, codes: [] }); return; }
      const { values } = e.call({ op: "values", col: at(name), grain: g, limit: 100 });
      const chosen = values.filter(() => d.chance(0.5));
      if (!chosen.length) { e.call({ op: "filter", slot, codes: [] }); return; }
      e.call({ op: "filter", slot, col: at(name), grain: g, codes: chosen.map((v) => v.code) });
      const expr = g === 7 ? "isodow(day)" : name;
      const keys = chosen.filter((v) => v.key !== null).map((v) => (name === "city" ? `'${v.key.replace(/'/g, "''")}'` : v.key));
      const nulls = chosen.some((v) => v.key === null);
      where.push(`(${[keys.length ? `${expr} IN (${keys})` : "", nulls ? `${expr} IS NULL` : ""].filter(Boolean).join(" OR ")})`);
    });
    const c = at(col);
    const sql = {
      rows: "count(*)", distinct: `count(DISTINCT ${col})`, sum: `sum(${col})`, avg: `avg(${col}::DOUBLE)`,
      median: col === "rate" ? "median(rate)" : `(quantile_disc(${col}, 0.5) )`, min: `min(${col})`, max: `max(${col})`,
    }[agg];
    const key = by === null ? "0" : by === "day" ? GRAINS[grain] : by;
    const filter = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const exactMedian = agg === "median" && col !== "rate";
    const measure = exactMedian ? `list(${col} ORDER BY ${col})::VARCHAR[]` : `${sql}::${["avg"].includes(agg) || (col === "rate" && !["rows", "distinct"].includes(agg)) ? "DOUBLE" : "VARCHAR"}`;
    const reader = await con.runAndReadAll(`SELECT (${key})::VARCHAR k, ${measure} v, count(${col}) c, count(*) r FROM t ${filter} GROUP BY 1`);
    const truth = new Map(reader.getRows().map(([k, v, n, r]) => [by === null ? "0" : k, { v, n: Number(n), r: Number(r) }]));
    const a = e.call({ op: "ask", agg, col: c, by: by === null ? -1 : at(by), grain, limit: 1000 });
    const label = `${note} q${q}: ${agg} of ${col} by ${by}/${grain} ${filter}`;
    const keys = by === null ? ["0"] : a.a.keys.map((k) => (k === null ? null : by === "city" ? k : String(k)));
    let seen = 0;
    keys.forEach((k, i) => {
      const want = truth.get(k);
      assert.equal(a.counts[i], want?.r ?? 0, `count of ${k} in ${label}`);
      if (!want) return;
      seen++;
      const got = a.values[i];
      if (agg === "rows" || agg === "distinct") return assert.equal(got, Number(want.v), `${k} in ${label}`);
      if (want.n === 0) return assert.equal(got, null, `${k} in ${label}`);
      if (exactMedian) {
        const list = (want.v.items ?? want.v).filter((x) => x !== null).map((x) => BigInt(x.replace(".", "")));
        list.sort((x, y) => (x < y ? -1 : x > y ? 1 : 0));
        const twice = list[(list.length - 1) >> 1] + list[list.length >> 1];
        const s = col === "amount" ? t.scale : 0;
        return assert.equal(exact(got), exact(point((twice * 5n).toString(), s + 1)), `${k} in ${label}`);
      }
      if (agg === "avg" || col === "rate") {
        // Sums that cancel out lose digits in any floating point engine, so compare with the size of the parts.
        const size = Math.max(...t.list.map((r) => Math.abs(Number(r[col] ?? 0))), 0) * (col === "rate" ? want.r : 0);
        return assert.ok(close(Number(got), Number(want.v)) || Math.abs(Number(got) - Number(want.v)) <= 1e-12 * size, `${k} in ${label}: ${got} and ${want.v}`);
      }
      assert.equal(exact(got), exact(want.v), `${k} in ${label}`);
    });
    if (by !== null) assert.equal(seen, truth.size, `groups of ${label}`);
    if (a.whole !== null && by !== null && agg === "sum" && col !== "rate") {
      const all = await con.runAndReadAll(`SELECT sum(${col})::VARCHAR FROM t ${filter}`);
      assert.equal(exact(a.whole), exact(all.getRows()[0][0]), `whole of ${label}`);
    }
    asked++;
  }
  return asked;
}

const db = await DuckDBInstance.create(":memory:", { threads: "2" });
const dir = mkdtempSync(join(tmpdir(), "dq-oracle-"));
test.after(() => rmSync(dir, { recursive: true }));

test("Should_MatchDuckDB_When_RandomCsvTablesAreAskedRandomQuestions", async () => {
  let asked = 0;
  for (let k = 0; k < TABLES; k++) {
    const d = dice(SEED + k);
    const t = makeTable(d);
    const csv = writeCsv(d, t);
    const e = await open(csv.text);
    const p = e.call({ op: "profile" });
    const day = p.columns.findIndex((c) => c.name === "Day");
    const amount = p.columns.findIndex((c) => c.name === "Amount");
    // When the engine asks, answer. When it does not, it must have understood alone.
    if (p.columns[day].ask === "order") e.call({ op: "fix", col: day, kind: "date", order: csv.order });
    if (p.columns[amount].ask === "decimal") e.call({ op: "fix", col: amount, kind: "number", decimal: csv.decimal });
    const con = await prepare(db, t);
    try {
      asked += await compare(d, e, con, t, `seed ${SEED + k}`);
    } catch (error) {
      if (process.env.ORACLE_KEEP) writeFileSync(process.env.ORACLE_KEEP, csv.text);
      throw error;
    }
    con.closeSync?.();
  }
  console.log(`${asked} questions over ${TABLES} CSV tables matched`);
});

test("Should_MatchDuckDB_When_ParquetUsesEveryCodecAndEncoding", async () => {
  let asked = 0;
  const tables = Math.ceil(TABLES / 4);
  for (let k = 0; k < tables; k++) {
    const d = dice(SEED + 5000 + k);
    const t = makeTable(d);
    // Line breaks and tabs inside a cell are read as spaces.
    for (const r of t.list) r.city = r.city?.replace("\t", " ") ?? null;
    const con = await prepare(db, t);
    const file = join(dir, `${k}.parquet`);
    const codec = d.pick(["snappy", "zstd", "gzip", "uncompressed"]);
    const version = d.pick(["V1", "V2"]);
    const day = t.timed ? d.pick(["(day + to_seconds(secs))::TIMESTAMP", "(day + to_seconds(secs))::TIMESTAMP_MS", "(day + to_seconds(secs))::TIMESTAMP_NS"]) : "day";
    await con.run(`COPY (SELECT city "City", amount "Amount", n::${d.pick(["INTEGER", "BIGINT", "SMALLINT"])} "N", rate "Rate", ${day} "Day", secs % 2 = 0 flag, [1, 2] parts FROM t) TO '${file}' (FORMAT parquet, CODEC '${codec}', PARQUET_VERSION ${version}, ROW_GROUP_SIZE ${d.pick([2048, 100000])}, DICTIONARY_SIZE_LIMIT ${d.pick([1, 100000])})`);
    const e = await open(new Uint8Array(readFileSync(file)));
    assert.deepEqual(e.call({ op: "profile" }).nested, ["parts"]);
    asked += await compare(d, e, con, t, `parquet seed ${SEED + 5000 + k} ${codec} ${version}`);
    con.closeSync?.();
  }
  console.log(`${asked} questions over ${tables} Parquet files matched`);
});
