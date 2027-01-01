// Computes the front page chart from the sample: average donations a night by day of the lunar cycle.
import { readFileSync, writeFileSync } from "node:fs";
import { Engine } from "../web/src/engine.js";

const e = await Engine.load(readFileSync(new URL("../web/engine.wasm", import.meta.url)));
e.start(0);
e.sample(1000000);
e.open();
while (e.step(50000));
const lines = new TextDecoder().decode(e.raw({ op: "text" })).split("\n");
const given = Array(31).fill(0);
const nights = Array.from({ length: 31 }, () => new Set());
for (const line of lines.slice(1)) {
  if (!line) continue;
  const c = line.split(",");
  nights[c[1]].add(c[0].slice(0, 10));
  if (c.at(-1) !== "0") given[c[1]]++;
}
const average = given.slice(1).map((n, i) => Math.round((n / nights[i + 1].size) * 10) / 10);
writeFileSync(new URL("../web/src/front-data.js", import.meta.url), `// Made by scripts/front-data.mjs from the sample.\nexport const NIGHTS = [${average.join(", ")}];\n`);
console.log(average.join(" "));
