// Invents the three example files of the front page, one per format, in web/examples/.
// Everything in them is made up here, with a fixed seed: the same code gives the same rows.
import { mkdirSync, statSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DuckDBInstance } from "@duckdb/node-api";
import { dice, zip } from "../tests/node/helpers.mjs";

const out = fileURLToPath(new URL("../web/examples/", import.meta.url));
mkdirSync(out, { recursive: true });

const DAY = 86400000;
const pad = (n) => String(n).padStart(2, "0");

/** Picks from [item, weight] pairs. */
function weighted(d, pairs) {
  let at = d.next() * pairs.reduce((sum, p) => sum + p[1], 0);
  for (const [item, weight] of pairs) if ((at -= weight) < 0) return item;
  return pairs.at(-1)[0];
}

// Castle ledger, Excel -------------------------------------------------------------------------------
// As an office would send it: a cover page, a title above the header, a total at the end.
// In it: candles follow the dark months, garlic removal has its October, and a mirror goes back.

function castle() {
  const d = dice(1476);
  // department, item, supplier, from and to in euros, weight, how the weight changes with the month
  const dark = [2.6, 2.1, 1.5, 0.9, 0.5, 0.3, 0.3, 0.5, 1, 1.7, 2.4, 3];
  const october = [0.3, 0.3, 0.4, 0.4, 0.3, 0.3, 0.3, 0.5, 2, 9, 1.5, 0.3];
  const always = Array(12).fill(1);
  const ITEMS = [
    ["Lighting", "Candles, by the crate", "Wick and Sons", 90, 520, 22, dark],
    ["Lighting", "Lamp oil", "Wick and Sons", 30, 180, 9, dark],
    ["Wardrobe", "Capes, dry cleaning", "Hermann Cleaners", 60, 240, 14, always],
    ["Wardrobe", "Capes, relining", "Weaver Brothers", 120, 480, 4, always],
    ["Crypt", "Native soil, by the crate", "Carpathian Earthworks", 80, 300, 6, always],
    ["Crypt", "Hinges, oiled on request", "Ironworks Petri", 15, 60, 5, always],
    ["Grounds", "Wolves, feed", "Valley Butchers", 70, 260, 10, always],
    ["Grounds", "Garlic, removal", "Carpathian Earthworks", 110, 640, 5, october],
    ["Roof", "Slate and gutters", "Ironworks Petri", 200, 1400, 3, always],
    ["Kitchen", "Dinner, guests only", "Valley Butchers", 20, 90, 4, always],
    ["Kitchen", "Coffee, night staff", "Golden Crown Grocers", 8, 40, 9, always],
    ["Library", "Ledgers, rebinding", "Weaver Brothers", 45, 210, 4, always],
  ];
  const PAID = [["Transfer", 6], ["Cash", 3], ["Gold, by weight", 1]];
  const first = Date.UTC(2019, 0, 1);
  const days = (Date.UTC(2026, 0, 1) - first) / DAY;
  const rows = [];
  for (let i = 0; i < 29998; i++) {
    const day = d.int(days);
    const month = new Date(first + day * DAY).getUTCMonth();
    const [dept, item, supplier, from, to] = weighted(d, ITEMS.map((x) => [x, x[5] * x[6][month]]));
    rows.push([day, dept, item, supplier, Math.round((from + (to - from) * d.next() ** 2) * 100), weighted(d, PAID)]);
  }
  const mirror = (Date.UTC(2023, 2, 6) - first) / DAY;
  rows.push([mirror, "Wardrobe", "Mirror, full length", "Weaver Brothers", 38900, "Transfer"]);
  rows.push([mirror + 1, "Wardrobe", "Mirror, returned unused", "Weaver Brothers", -38900, "Transfer"]);
  rows.sort((a, b) => a[0] - b[0]);

  const shared = new Map();
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const text = (ref, s, style = 0) => { if (!shared.has(s)) shared.set(s, shared.size); return `<c r="${ref}" s="${style}" t="s"><v>${shared.get(s)}</v></c>`; };
  const number = (ref, n, style = 0) => `<c r="${ref}" s="${style}"><v>${n}</v></c>`;
  const row = (r, cells) => `<row r="${r}">${cells.join("")}</row>`;
  const SERIAL = 43466; // 1 January 2019
  const HEADER = 5;
  const ledger = [row(1, [text("A1", "Castle ledger, 2019 to 2025", 3)]), row(2, [text("A2", "Kept by the night office. Amounts in euros.")])];
  ledger.push(row(HEADER - 1, ["Date", "Department", "Item", "Supplier", "Amount", "Paid by"].map((name, c) => text(`${"ABCDEF"[c]}${HEADER - 1}`, name, 4))));
  rows.forEach(([day, dept, item, supplier, cents, paid], i) => {
    const r = i + HEADER;
    ledger.push(row(r, [number(`A${r}`, SERIAL + day, 1), text(`B${r}`, dept), text(`C${r}`, item), text(`D${r}`, supplier), number(`E${r}`, cents / 100, 2), text(`F${r}`, paid)]));
  });
  const end = rows.length + HEADER;
  ledger.push(row(end, [text(`A${end}`, "Total", 4), number(`E${end}`, rows.reduce((sum, x) => sum + x[4], 0) / 100, 2)]));

  const STAFF = [["Archivist", 1476, 1], ["Night porter", 1683, 3], ["Coachman", 1731, 2], ["Candle trimmer", 1804, 6], ["Wolf keeper", 1822, 2], ["Laundress", 1867, 4], ["Accountant", 1897, 1], ["Day porter", 2019, 1]];
  const staff = [row(1, ["Role", "Since", "People"].map((x, c) => text(`${"ABC"[c]}1`, x, 4))), ...STAFF.map((x, i) => row(i + 2, [text(`A${i + 2}`, x[0]), number(`B${i + 2}`, x[1]), number(`C${i + 2}`, x[2])]))];
  const cover = [row(2, [text("B2", "The Castle, Night Office", 3)])];

  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const PACK = "http://schemas.openxmlformats.org/package/2006";
  const TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const sheets = [["Cover", cover, [4, 40]], ["Ledger", ledger, [12, 14, 28, 26, 14, 18]], ["Staff", staff, [20, 8, 8]]];
  const files = {
    "[Content_Types].xml": `${X}<Types xmlns="${PACK}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPE}.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${TYPE}.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="${TYPE}.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="${TYPE}.sharedStrings+xml"/></Types>`,
    "_rels/.rels": `${X}<Relationships xmlns="${PACK}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `${X}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${sheets.map(([name], i) => `<sheet name="${name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `${X}<Relationships xmlns="${PACK}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId8" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId9" Type="${REL}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`,
    "xl/styles.xml": `${X}<styleSheet xmlns="${MAIN}"><numFmts count="1"><numFmt numFmtId="164" formatCode="[$€-2]\\ #,##0.00"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><sz val="18"/><name val="Georgia"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5">${[[0, 0], [14, 0], [164, 0], [0, 1], [0, 2]].map(([format, font]) => `<xf numFmtId="${format}" fontId="${font}" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>`).join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
  };
  sheets.forEach(([, body, widths], i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] = `${X}<worksheet xmlns="${MAIN}"><cols>${widths.map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${body.join("")}</sheetData></worksheet>`;
  });
  files["xl/sharedStrings.xml"] = `${X}<sst xmlns="${MAIN}" uniqueCount="${shared.size}">${[...shared.keys()].map((s) => `<si><t>${esc(s)}</t></si>`).join("")}</sst>`;
  writeFileSync(`${out}castle-ledger.xlsx`, zip(files));
}

// Night train, CSV -----------------------------------------------------------------------------------
// As an old booking system would: semicolons, decimal commas, day first, Windows-1252.
// In it: most who go to Törzburg do not buy a ticket back, crates only travel at night, and the snow
// of early 2024 closes the line.

function train() {
  const d = dice(1897);
  const STATIONS = [["Budapest", 0, 9], ["Wien", 1, 8], ["Klausenburg", 4, 8], ["Mühlbach", 5, 3], ["Hermannstadt", 6, 7], ["Schäßburg", 7, 5], ["Kronstadt", 8, 9], ["Bukarest", 10, 9]];
  const CASTLE = ["Törzburg", 9, 0];
  const from = [...STATIONS.map((s) => [s, s[2]]), [CASTLE, 2]];
  const to = [...STATIONS.map((s) => [s, s[2]]), [CASTLE, 30]];
  const hours = Array.from({ length: 24 }, (_, h) => [h, [9, 6, 3, 2, 2, 3, 4, 5, 4, 3, 3, 3, 3, 3, 3, 4, 5, 6, 8, 11, 14, 16, 15, 12][h]]);
  const night = hours.filter(([h]) => h >= 20 || h < 4);
  const FARE = { Second: 1, First: 2.1, Sleeper: 2.8, Crate: 4.5 };
  const first = Date.UTC(2023, 0, 1);
  const days = (Date.UTC(2026, 0, 1) - first) / DAY;
  const rows = [];
  while (rows.length < 200000) {
    const a = weighted(d, from);
    const b = weighted(d, to);
    if (a === b) continue;
    const kind = weighted(d, [["Second", 60], ["First", 18], ["Sleeper", 19], ["Crate", b === CASTLE ? 9 : 1]]);
    const day = d.int(days);
    // Fuller trains on Fridays and Sundays.
    if (![0, 5].includes(new Date(first + day * DAY).getUTCDay()) && d.chance(0.3)) continue;
    // More travel every year, most of it in autumn.
    const when = new Date(first + day * DAY);
    const month = when.getUTCMonth();
    const snow = when.getUTCFullYear() === 2024 && month < 2;
    if (!d.chance((snow ? 0.15 : [0.5, 0.5, 0.55, 0.6, 0.62, 0.66, 0.7, 0.72, 0.85, 1, 0.8, 0.6][month]) * (0.7 + (0.3 * day) / days))) continue;
    const hour = weighted(d, kind === "Crate" ? night : hours);
    const people = kind === "Crate" ? 1 : weighted(d, [[1, 60], [2, 28], [3, 7], [4, 5]]);
    const fare = Math.round((8 + Math.abs(a[1] - b[1]) * 7.3) * FARE[kind] * people * (0.85 + d.next() * 0.3) * 100);
    rows.push([day * 1440 + hour * 60 + d.pick([5, 20, 35, 50]), a[0], b[0], kind, people, fare]);
  }
  rows.sort((a, b) => a[0] - b[0]);
  const lines = rows.map(([minute, a, b, kind, people, fare]) => {
    const t = new Date(first + minute * 60000);
    return `${pad(t.getUTCDate())}/${pad(t.getUTCMonth() + 1)}/${t.getUTCFullYear()} ${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())};${a};${b};${kind};${people};€ ${Math.floor(fare / 100)},${pad(fare % 100)}`;
  });
  // Every letter used here has the same number in Latin-1, except the euro.
  const bytes = Buffer.from(["Departure;From;To;Class;Passengers;Fare", ...lines, ""].join("\r\n").replaceAll("€", "\x80"), "latin1");
  writeFileSync(`${out}night-train.csv`, bytes);
}

// Garlic exchange, Parquet ---------------------------------------------------------------------------
// In it: the price climbs every October, and one buyer takes a fifth of it all for disposal.

async function garlic() {
  const db = await DuckDBInstance.create(":memory:", { threads: "2" });
  const con = await db.connect();
  const u = (salt) => `(hash(concat(i, '${salt}'))::DOUBLE / 1.8446744073709552e19)`;
  const list = (names) => `[${names.map((n) => `'${n}'`).join(", ")}]`;
  const towns = ["Kronstadt", "Hermannstadt", "Klausenburg", "Schäßburg", "Mediasch", "Mühlbach"];
  const buyers = ["Golden Crown Inn", "Village Council", "Saint George Hospital", "Black Church Kitchen", "Wolf and Lantern", "Abbey of Kerz", "Old Town Pharmacy", "Seven Towers Inn", "Valley Butchers", "Widow Albrecht", "Hunters Guild", "Miller and Daughters"];
  await con.run(`COPY (
    WITH a AS (
      SELECT i, ${u("october")} AS o, ${u("year")} AS y, ${u("day")} AS dd, ${u("hour")} AS h, ${u("buyer")} AS b, ${u("town")} AS m, ${u("kind")} AS k, ${u("weight")} AS w, ${u("price")} AS p, ${u("use")} AS x
      FROM range(2000000) r(i)
    ), b AS (
      SELECT *, CASE WHEN o < 0.18 THEN make_date(2016 + floor(y * 10)::INT, 10, 1) + floor(dd * 31)::INT ELSE DATE '2016-01-01' + floor(dd * 3653)::INT END AS day,
        b < 0.2 AS castle
      FROM a
    ), c AS (
      SELECT day + to_minutes(CASE WHEN castle THEN 1140 + floor(h * 240)::INT ELSE 360 + floor((h + k) / 2 * 720)::INT END) AS sold_at,
        ${list(towns)}[1 + floor(pow(m, 1.5) * ${towns.length})::INT] AS market,
        CASE WHEN castle THEN 'The Castle' ELSE ${list(buyers)}[1 + floor(pow((b - 0.2) / 0.8, 1.3) * ${buyers.length})::INT] END AS buyer,
        CASE WHEN castle THEN 'Disposal' WHEN x < 0.55 THEN 'Cooking' WHEN x < 0.8 THEN 'Doors and windows' ELSE 'Medicine' END AS purpose,
        (1 + floor(pow(w, 3) * CASE WHEN castle THEN 120 ELSE 60 END))::INTEGER AS weight_kg,
        ((2.6 + 0.12 * (year(day) - 2016)) * (CASE month(day) WHEN 10 THEN 2.4 WHEN 9 THEN 1.5 WHEN 11 THEN 1.3 ELSE 1 END) * (0.9 + 0.2 * p))::DECIMAL(6,2) AS price_per_kg
      FROM b
    )
    SELECT *, (price_per_kg * weight_kg)::DECIMAL(10,2) AS total_eur FROM c ORDER BY ALL
  ) TO '${out}garlic-exchange.parquet' (FORMAT parquet, CODEC 'zstd', ROW_GROUP_SIZE 200000)`);
  con.closeSync();
}

const only = process.argv[2]; // One of castle, train, garlic; all of them without it.
if (!only || only === "castle") castle();
if (!only || only === "train") train();
if (!only || only === "garlic") await garlic();
for (const name of ["castle-ledger.xlsx", "night-train.csv", "garlic-exchange.parquet"]) console.log(`${name}: ${(statSync(out + name).size / 1e6).toFixed(1)} MB`);
