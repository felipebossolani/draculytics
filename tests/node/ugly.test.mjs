// Files as people really send them. Each test is one thing that goes wrong in a spreadsheet.
import test from "node:test";
import assert from "node:assert/strict";
import { open, xlsx } from "./helpers.mjs";

const column = (e, name) => {
  const p = e.call({ op: "profile" });
  const i = p.columns.findIndex((c) => c.name === name);
  assert.ok(i >= 0, `no column ${name} in ${p.columns.map((c) => c.name)}`);
  return { i, ...p.columns[i] };
};
const total = (e, name) => e.call({ op: "ask", agg: "sum", col: column(e, name).i }).values[0];
const latin = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));

test("Should_SumBrazilianMoney_When_DecimalIsAComma", async () => {
  const e = await open("Loja;Valor\nA;R$ 1.234,56\nB;R$ 10,00\nC;-R$ 0,56\n");
  const c = column(e, "Valor");
  assert.deepEqual([c.kind, c.decimal, c.unit, c.bad], ["number", ",", 2, 0]);
  assert.equal(total(e, "Valor"), "1244");
});

test("Should_ReadAccents_When_FileIsWindows1252", async () => {
  const e = await open(latin("Cidade;Pre\xe7o\nS\xe3o Paulo;1,5\nBras\xedlia;\x80 2,5\n"));
  assert.equal(e.call({ op: "profile" }).encoding, "Windows-1252");
  assert.deepEqual(column(e, "Cidade").top.sort(), ["Brasília", "São Paulo"]);
  column(e, "Preço");
});

test("Should_ReadText_When_FileIsUtf16FromExcel", async () => {
  const text = "Cidade\tValor\nBrașov\t10\nIași\t20\n";
  const bytes = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, "utf16le")]);
  const e = await open(new Uint8Array(bytes));
  assert.equal(total(e, "Valor"), "30");
  assert.deepEqual(column(e, "Cidade").top, ["Brașov", "Iași"]);
});

test("Should_AskForOrder_When_EveryDateWorksBothWays", async () => {
  const e = await open("when,v\n01/02/2024,1\n03/04/2024,2\n05/06/2024,3\n");
  const c = column(e, "when");
  assert.equal(c.ask, "order");
  e.call({ op: "fix", col: c.i, kind: "date", order: "mdy" });
  assert.deepEqual([column(e, "when").min, column(e, "when").ask], ["2024-01-02", ""]);
  e.call({ op: "fix", col: c.i, kind: "date", order: "dmy" });
  assert.equal(column(e, "when").min, "2024-02-01");
});

test("Should_NotAskForOrder_When_OneDateSettlesIt", async () => {
  const e = await open("when,v\n01/02/2024,1\n25/04/2024,2\n");
  assert.deepEqual([column(e, "when").ask, column(e, "when").min], ["", "2024-02-01"]);
});

test("Should_AskForDecimalMark_When_OnePointThreeDigitsIsAmbiguous", async () => {
  const e = await open("item;v\na;1.234\nb;5.678\n");
  const c = column(e, "v");
  assert.equal(c.ask, "decimal");
  e.call({ op: "fix", col: c.i, kind: "number", decimal: "," });
  assert.equal(total(e, "v"), "6912");
  e.call({ op: "fix", col: c.i, kind: "number", decimal: "." });
  assert.equal(total(e, "v"), "6.912");
});

test("Should_LeaveTotalRowOut_When_FileEndsWithOne", async () => {
  const text = "city,amount\nCluj,10\nBran,20\nDeva,30\nTotal,60\n";
  const e = await open(text);
  const p = e.call({ op: "profile" });
  assert.deepEqual([p.totalRows, p.totals[0], p.rows], [1, { line: 5, label: "Total" }, 3]);
  assert.equal(total(e, "amount"), "60");
  const kept = await open(text, { keep_totals: true });
  assert.equal(total(kept, "amount"), "120");
});

test("Should_SkipTitlesAndBlankRows_When_TheyComeBeforeTheHeader", async () => {
  const e = await open("Quarterly report,,\n,,\ncity,amount,when\nCluj,10,2024-01-05\n,,\nBran,20,2024-02-05\n");
  const p = e.call({ op: "profile" });
  assert.deepEqual([p.title, p.rows, p.columns.map((c) => c.name)], ["Quarterly report", 2, ["city", "amount", "when"]]);
});

test("Should_NameColumnsApart_When_NamesRepeatOrAreMissing", async () => {
  const e = await open("a,a,,b\n1,2,3,4\n5,6,7,8\n");
  const names = e.call({ op: "profile" }).columns.map((c) => c.name);
  assert.equal(new Set(names).size, 4);
});

test("Should_ListUnreadValues_When_NumbersAreMixedWithWords", async () => {
  const rows = Array.from({ length: 20 }, (_, i) => `r${i},${i}`);
  rows[4] = "r4,about ten";
  const e = await open(`k,v\n${rows.join("\n")}\n`);
  const c = column(e, "v");
  assert.deepEqual([c.kind, c.bad], ["number", 1]);
  assert.deepEqual(e.call({ op: "bad", col: c.i }), [{ line: 6, text: "about ten" }]);
});

test("Should_NotMixCurrencies_When_OneCellIsInAnother", async () => {
  const rows = Array.from({ length: 10 }, () => "a;R$ 10,00");
  rows[3] = "a;US$ 10,00";
  const e = await open(`k;v\n${rows.join("\n")}\n`);
  assert.deepEqual([total(e, "v"), column(e, "v").bad], ["90", 1]);
});

test("Should_ReadPercentages_When_TheyCarryASign", async () => {
  const e = await open("k,share\na,12.5%\nb,7.5%\n");
  const c = column(e, "share");
  assert.deepEqual([c.unit, c.level, total(e, "share")], [1, true, "20"]);
});

test("Should_KeepLeadingZeros_When_CodesLookLikeNumbers", async () => {
  const e = await open("zip,v\n01310,1\n04538,2\n20040,3\n");
  assert.equal(column(e, "zip").kind, "text");
});

test("Should_KeepEveryCent_When_SumsPassWhatAFloatHolds", async () => {
  const rows = Array.from({ length: 1000 }, () => "90071992547409.91");
  const e = await open(`v,k\n${rows.map((r) => `${r},x`).join("\n")}\n`);
  assert.equal(total(e, "v"), "90071992547409910");
});

test("Should_SayTableIsMissing_When_FileIsOnlyBlankLines", async () => {
  await assert.rejects(open("\n\n\n"), { code: "noTable" });
  await assert.rejects(open(""), { code: "empty" });
});

test("Should_RefuseKindly_When_FileIsSomethingElse", async () => {
  await assert.rejects(open(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 1])), { code: "unknown" });
  await assert.rejects(open("%PDF-1.7 something"), { code: "unknown" });
  await assert.rejects(open(Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1])), { code: "oldExcel" });
});

test("Should_ReadValues_When_ExcelHasStylesSheetsAndGaps", async () => {
  const formats = ["dd/mm/yyyy", "0.0%", '[$R$-416] #,##0.00', "yyyy-mm-dd hh:mm", "[Red]0.00"];
  const data = xlsx([
    { name: "Hidden", hidden: true, rows: [["x"], [1]] },
    { name: "Vendas & Cia", rows: [["Data", "Parte", "Valor", "Hora", "Texto", "Solto"], null, [{ v: 45292, s: 1 }, { v: 0.125, s: 2 }, { v: 0.1 + 0.2, s: 3 }, { v: 45292.5, s: 4 }, "a <b>", { v: 2, s: 5 }], [{ v: 45293, s: 1 }, { v: 0.5, s: 2 }, { v: 1234.5, s: 3 }, { v: 45293.75, s: 4 }, null, { v: 3, s: 5 }]] },
  ], { formats });
  const e = await open(data);
  const p = e.call({ op: "profile" });
  assert.deepEqual([p.format, p.sheet, p.sheets, p.rows, p.blankRows], ["xlsx", 1, ["Hidden", "Vendas & Cia"], 2, 1]);
  assert.deepEqual(p.columns.map((c) => c.kind), ["date", "number", "number", "date", "text", "number"]);
  assert.equal(column(e, "Data").min, "2024-01-01");
  assert.equal(column(e, "Hora").timed, true);
  assert.equal(total(e, "Valor"), "1234.8");
  assert.equal(total(e, "Parte"), "62.5");
  assert.deepEqual([column(e, "Parte").unit, column(e, "Valor").unit, column(e, "Solto").unit], [1, 2, 0]);
  const other = await open(data, { sheet: 0 });
  assert.equal(other.call({ op: "profile" }).sheet, 0);
});

test("Should_CountErrorCells_When_ExcelHasFormulasThatFailed", async () => {
  const bad = { raw: '<c r="A3" t="e"><f>1/0</f><v>#DIV/0!</v></c>' };
  const rows = [["v", "k"], [1, "a"], [bad, "b"], ...Array.from({ length: 10 }, () => [2, "c"])];
  const e = await open(xlsx([{ name: "S", rows }]));
  const c = column(e, "v");
  assert.deepEqual([c.kind, c.bad], ["number", 1]);
  assert.deepEqual(e.call({ op: "bad", col: c.i }), [{ line: 3, text: "#DIV/0!" }]);
});

test("Should_UseTheSavedResult_When_ExcelCellIsAFormula", async () => {
  const f = { raw: '<c r="A2"><f>SUM(B1:B9)</f><v>42</v></c>' };
  const e = await open(xlsx([{ name: "S", rows: [["v", "k"], [f, "a"], [1, "b"]] }]));
  assert.equal(total(e, "v"), "43");
});

test("Should_CountFrom1904_When_WorkbookCameFromAnOldMac", async () => {
  const e = await open(xlsx([{ name: "S", rows: [["d", "k"], [{ v: 0, s: 1 }, "a"], [{ v: 1, s: 1 }, "b"]] }], { formats: ["yyyy-mm-dd"], date1904: true }));
  assert.equal(column(e, "d").min, "1904-01-01");
});

test("Should_AnswerTheSame_When_TheDashboardIsExportedAndOpened", async () => {
  const e = await open("city;day;amount;note\nCluj;2024-01-05 10:00;10,50;x\nBran;2024-02-05 11:00;;y\n;2024-02-06 12:30;-3,25;z\n");
  const snapshot = e.raw({ op: "snapshot", cols: [0, 1, 2] });
  const copy = await open(snapshot);
  assert.deepEqual(copy.call({ op: "profile" }).columns.map((c) => c.name), ["city", "day", "amount"]);
  for (const q of [{ agg: "sum", col: 2, by: 0 }, { agg: "avg", col: 2, by: 1, grain: 3 }, { agg: "rows", by: 1, grain: 8 }]) {
    assert.deepEqual(copy.call({ op: "ask", ...q }), e.call({ op: "ask", ...q }));
  }
});

test("Should_HideSmallGroups_When_ExportIsSummarized", async () => {
  const rows = [...Array(20).fill("Cluj,1"), ...Array(8).fill("Bran,1"), ...Array(2).fill("Deva,1"), "Turda,1"];
  const e = await open(`city,v\n${rows.join("\n")}\n`);
  const a = e.call({ op: "ask", agg: "sum", col: 1, by: 0, min_rows: 5 });
  // Two groups of 2 and 1 rows make 3: still too few, so the next smallest joins them.
  assert.deepEqual([a.a.keys, a.a.merged, a.values], [["Cluj"], 3, ["20", "11"]]);
});

test("Should_ComputeOthersFromRows_When_MedianHasManyGroups", async () => {
  const rows = [];
  for (let g = 0; g < 20; g++) for (let i = 0; i < 20 - g; i++) rows.push(`g${g},${g * 100 + i}`);
  const e = await open(`g,v\n${rows.join("\n")}\n`);
  const a = e.call({ op: "ask", agg: "median", col: 1, by: 0, limit: 5 });
  const rest = rows.map((r) => r.split(",")).filter(([g]) => !a.a.keys.includes(g)).map(([, v]) => +v).sort((x, y) => x - y);
  const middle = (rest[(rest.length - 1) >> 1] + rest[rest.length >> 1]) / 2;
  assert.equal(Number(a.values.at(-1)), middle);
});

test("Should_KeepTwoDecimals_When_ExcelStoresBinaryNoise", async () => {
  const noisy = ["80.18000000000001", "0.30000000000000004", "1234567.8900000001", "10.5"];
  const e = await open(xlsx([{ name: "s", rows: [["k", "amount"], ...noisy.map((v, i) => [`k${i}`, { v, s: 0 }])] }]));
  const c = e.call({ op: "profile" }).columns[1];
  assert.deepEqual([c.scale, c.exact], [2, true]);
  assert.deepEqual(e.call({ op: "ask", agg: "sum", col: 1 }).values, ["1234658.87"]);
});
