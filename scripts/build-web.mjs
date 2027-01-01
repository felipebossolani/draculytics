// Puts the site together in dist/: one page per language, the viewer for exported reports and the
// offline copy. No bundler: the browser loads the same modules that are in web/src.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const web = join(root, "web");
const dist = join(root, "dist");
const SITE = "https://felipebossolani.github.io/draculytics/";
const LANGS = ["en", "pt-BR", "es"];

if (!existsSync(join(web, "engine.wasm"))) throw new Error("web/engine.wasm is missing: run npm run build");
if (!existsSync(join(web, "examples/garlic-exchange.parquet"))) throw new Error("web/examples is missing: run npm run examples");
rmSync(dist, { recursive: true, force: true });
cpSync(web, dist, { recursive: true });
rmSync(join(dist, "src/viewer.js"));
rmSync(join(dist, "page.html"));

/** Joins modules into one script: each becomes a function that returns what it exports. */
function join1(entry) {
  const done = new Map();
  let out = "";
  const visit = (file) => {
    if (done.has(file)) return done.get(file);
    const name = `$${file.replace(/\W/g, "_")}`;
    done.set(file, name);
    const names = [];
    const code = readFileSync(join(web, "src", file), "utf8")
      .replace(/^import \{([^}]+)\} from "\.\/([\w-]+\.js)";$/gm, (_, list, from) => `const {${list.replace(/ as /g, ": ")}} = ${visit(from)};`)
      .replace(/^export (async function|function|class|const|let) (\w+)/gm, (_, kind, n) => { names.push(n); return `${kind} ${n}`; });
    if (/^(import|export) /m.test(code)) throw new Error(`${file}: this kind of import or export is not joined`);
    out += file === entry ? code : `const ${name} = (() => {\n${code}\nreturn {${names.join(", ")}};\n})();\n`;
    return name;
  };
  visit(entry);
  if (/<\/script/i.test(out)) throw new Error("the viewer would close its own script");
  return out;
}
writeFileSync(join(dist, "viewer.js"), join1("viewer.js"));

const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const template = readFileSync(join(web, "page.html"), "utf8");
const words = Object.fromEntries(LANGS.map((l) => [l, JSON.parse(readFileSync(join(web, `i18n/${l}.json`), "utf8"))]));
const url = (l) => SITE + (l === "en" ? "" : `${l}/`);
for (const l of LANGS) {
  const w = words[l];
  const html = template
    .replace(/\{\{t:([\w.]+)\}\}/g, (_, k) => { if (!(k in w)) throw new Error(`${l}: no ${k}`); return esc(w[k]); })
    .replaceAll("{{h1}}", w.dropLines.split("|").map(esc).join("<br>"))
    .replaceAll("{{lang}}", l).replaceAll("{{locale}}", { en: "en_US", "pt-BR": "pt_BR", es: "es_ES" }[l])
    .replaceAll("{{base}}", l === "en" ? "./" : "../").replaceAll("{{url}}", url(l)).replaceAll("{{site}}", SITE)
    .replaceAll("{{alternates}}", [...LANGS.map((x) => `<link rel="alternate" hreflang="${x}" href="${url(x)}">`), `<link rel="alternate" hreflang="x-default" href="${SITE}">`].join("\n"));
  const dir = l === "en" ? dist : join(dist, l);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), html);
}

const missing = JSON.parse(JSON.stringify(words));
writeFileSync(join(dist, "404.html"), readFileSync(join(web, "404.html"), "utf8").replace("{{words}}", JSON.stringify(Object.fromEntries(LANGS.map((l) => [l, [missing[l]["missing.title"], missing[l]["missing.more"], missing[l]["missing.back"], missing[l]["footer.since"]]]))).replace(/</g, "\\u003c")));

// The offline copy: every file the page can ask for except the large examples, under a name that changes with their content.
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const files = walk(dist).map((f) => relative(dist, f)).filter((f) => !/^(sw\.js|404\.html|cards\/|examples\/|robots|sitemap)/.test(f)).sort();
const hash = createHash("sha256");
for (const f of files) hash.update(f).update(readFileSync(join(dist, f)));
const list = files.map((f) => f.replace(/(^|\/)index\.html$/, "$1") || "./");
writeFileSync(join(dist, "sw.js"), readFileSync(join(web, "sw.js"), "utf8").replace('"{{version}}"', JSON.stringify(hash.digest("hex").slice(0, 12))).replace('"{{files}}"', JSON.stringify(list)));
console.log(`dist/: ${files.length} files`);
