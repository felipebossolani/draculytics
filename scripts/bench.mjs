// Measures reading and the click that filters a dashboard of six charts.
import { readFileSync } from "node:fs";
import { Engine } from "../web/src/engine.js";

const wasm = readFileSync(new URL("../web/engine.wasm", import.meta.url));
const ms = (f) => { const t = performance.now(); const r = f(); return [performance.now() - t, r]; };

for (const rows of (process.argv[2] ?? "100000,1000000,5000000").split(",").map(Number)) {
  const e = await Engine.load(wasm);
  e.start(0);
  const [made] = ms(() => e.sample(rows));
  const [read] = ms(() => { e.open(); while (e.step(20000)); });
  const [profiled, p] = ms(() => e.call({ op: "profile" }));
  const [suggested, s] = ms(() => e.call({ op: "suggest" }));
  const col = (n) => p.columns.findIndex((c) => c.name === n);
  const v = col("volume_ml");
  const charts = [
    { agg: "sum", col: v, by: col("visited_at"), grain: 3 },
    { agg: "sum", col: v, by: col("village"), grain: 0 },
    { agg: "avg", col: v, by: col("moon_day"), grain: 9 },
    { agg: "rows", by: col("visited_at"), grain: 8, split: col("visited_at"), split_grain: 7 },
    { agg: "median", col: col("donor_age"), by: col("blood_type"), grain: 0 },
    { agg: "distinct", col: col("donor") },
  ].map((q) => ({ op: "ask", ...q }));
  const ask = () => charts.map((q) => e.call(q));
  const [first] = ms(ask);
  const clicks = [];
  for (let k = 1; k <= 14; k++) clicks.push(ms(() => { e.call({ op: "filter", slot: 0, col: col("village"), grain: 0, codes: [k] }); ask(); })[0]);
  clicks.sort((a, b) => a - b);
  console.log(JSON.stringify({
    rows, generate: Math.round(made), read: Math.round(read), profile: Math.round(profiled), suggest: Math.round(suggested),
    firstAsk: Math.round(first), clickMedian: +clicks[7].toFixed(1), clickWorst: +clicks.at(-1).toFixed(1), memoryMB: Math.round(e.x.memory.buffer.byteLength / 1e6),
  }));
  if (process.argv[3]) console.log(JSON.stringify(p, null, 1), JSON.stringify(s));
}
