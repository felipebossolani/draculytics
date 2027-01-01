#!/usr/bin/env bash
# Builds the engine into web/engine.wasm and refuses a module that asks the host for anything.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$root/web"
bash "$root/scripts/blood.sh" build . --target wasm32-unknown-unknown --emit cdylib --release -o "$root/web/engine.wasm"
node -e '
const m = new WebAssembly.Module(require("fs").readFileSync(process.argv[1]));
const imports = WebAssembly.Module.imports(m);
if (imports.length) { console.error("engine.wasm has imports:", imports); process.exit(1); }
console.log("engine.wasm: 0 imports,", require("fs").statSync(process.argv[1]).size, "bytes");
' "$root/web/engine.wasm"
