import { readFileSync } from "node:fs";
import { deflateRawSync, crc32 } from "node:zlib";
import { Engine } from "../../web/src/engine.js";

// Compiled when first needed: the browser tests only use the file writers below.
let compiled;
const wasm = () => (compiled ??= new WebAssembly.Module(readFileSync(new URL("../../web/engine.wasm", import.meta.url))));

export async function open(data, options = {}) {
  const e = await Engine.load(wasm());
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  e.start(bytes.length);
  e.push(bytes);
  e.open(options);
  while (e.step(5000));
  return e;
}

export const load = () => Engine.load(wasm());

/** A small seeded generator, so that a failing case can be run again. */
export function dice(seed) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, int: (n) => Math.floor(next() * n), pick: (xs) => xs[Math.floor(next() * xs.length)], chance: (p) => next() < p };
}

/** Writes a ZIP archive, enough for the XLSX files in these tests. */
export function zip(files) {
  const parts = [];
  const central = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text);
    const body = deflateRawSync(raw);
    const path = Buffer.from(name);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8);
    h.writeUInt32LE(crc32(raw), 14); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(path.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(8, 10);
    c.writeUInt32LE(crc32(raw), 16); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(path.length, 28); c.writeUInt32LE(at, 42);
    parts.push(h, path, body);
    central.push(c, path);
    at += 30 + path.length + body.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length / 2, 8); end.writeUInt16LE(central.length / 2, 10);
  end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...parts, dir, end]));
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Cells are strings, numbers, `{ v, s }` with a style index, `{ raw }` XML or null. */
export function xlsx(sheets, { formats = [], date1904 = false } = {}) {
  const shared = [];
  const ref = (r, c) => { let n = ""; for (c += 1; c > 0; c = Math.floor((c - 1) / 26)) n = String.fromCharCode(65 + ((c - 1) % 26)) + n; return n + (r + 1); };
  const cell = (v, r, c) => {
    if (v === null || v === undefined) return "";
    if (v.raw) return v.raw;
    if (typeof v === "string") { shared.push(v); return `<c r="${ref(r, c)}" t="s"><v>${shared.length - 1}</v></c>`; }
    if (typeof v === "boolean") return `<c r="${ref(r, c)}" t="b"><v>${v ? 1 : 0}</v></c>`;
    const s = typeof v === "object" ? ` s="${v.s}"` : "";
    return `<c r="${ref(r, c)}"${s}><v>${typeof v === "object" ? v.v : v}</v></c>`;
  };
  const files = {
    "[Content_Types].xml": `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>`,
    "xl/workbook.xml": `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${date1904 ? '<workbookPr date1904="1"/>' : ""}<sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}"${s.hidden ? ' state="hidden"' : ""} r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="x" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}</Relationships>`,
    "xl/styles.xml": `<?xml version="1.0"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts>${formats.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(f)}"/>`).join("")}</numFmts><cellStyleXfs><xf numFmtId="9"/></cellStyleXfs><cellXfs><xf numFmtId="0"/>${formats.map((_, i) => `<xf numFmtId="${164 + i}"/>`).join("")}</cellXfs></styleSheet>`,
  };
  sheets.forEach((s, i) => {
    const rows = s.rows.map((row, r) => (row ? `<row r="${r + 1}">${row.map((v, c) => cell(v, r, c)).join("")}</row>` : "")).join("");
    files[`xl/worksheets/sheet${i + 1}.xml`] = `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>`;
  });
  files["xl/sharedStrings.xml"] = `<?xml version="1.0"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${shared.map((t) => `<si><t xml:space="preserve">${esc(t)}</t></si>`).join("")}</sst>`;
  return zip(files);
}
