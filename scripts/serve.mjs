// Serves dist/ under /draculytics/, as GitHub Pages does.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
const port = Number(process.env.PORT ?? 4176);

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const send = (code, type, body) => { res.writeHead(code, { "content-type": type, "cache-control": "no-store" }); res.end(body); };
  if (!path.startsWith("/draculytics/")) { res.writeHead(302, { location: "/draculytics/" }); res.end(); return; }
  let file = normalize(path.slice("/draculytics/".length));
  if (file === "." || file.endsWith("/")) file = join(file, "index.html");
  try {
    if (file.startsWith("..")) throw new Error("outside");
    send(200, TYPES[extname(file)] ?? "application/octet-stream", await readFile(join(dist, file)));
  } catch {
    send(404, TYPES[".html"], await readFile(join(dist, "404.html")));
  }
}).listen(port, "127.0.0.1", () => console.log(`http://127.0.0.1:${port}/draculytics/`));
