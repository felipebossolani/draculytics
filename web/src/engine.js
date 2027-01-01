// The only code that talks to the WebAssembly engine. Runs in a worker, in an exported page and in Node.

const CHUNK = 1 << 20;
const decoder = new TextDecoder();
const encoder = new TextEncoder();

export const CODES = ["ok", "empty", "unknown", "oldExcel", "locked", "damaged", "tooLarge", "unsupported", "request", "noTable", "session"];

export class EngineError extends Error {
  constructor(code) {
    super(CODES[code] ?? "damaged");
    this.code = CODES[code] ?? "damaged";
  }
}

export class Engine {
  static async load(source) {
    const { instance } = source instanceof WebAssembly.Module
      ? { instance: await WebAssembly.instantiate(source, {}) }
      : await WebAssembly.instantiate(source, {});
    return new Engine(instance.exports);
  }

  constructor(x) {
    this.x = x;
    x.__wasm_call_ctors?.();
    this.scratch = x.blood_alloc(CHUNK, 16) >>> 0;
    this.handle = 0n;
  }

  bytes(length) {
    return new Uint8Array(this.x.memory.buffer, this.scratch, length);
  }

  /** Drops the file and its memory. */
  close() {
    if (this.handle) this.x.dq_drop(this.handle);
    this.handle = 0n;
  }

  start(size) {
    this.close();
    this.handle = this.x.dq_new(size);
    if (!this.handle) throw new EngineError(6);
  }

  push(data) {
    for (let at = 0; at < data.length; at += CHUNK) {
      const part = data.subarray(at, at + CHUNK);
      this.bytes(part.length).set(part);
      this.check(this.x.dq_push(this.handle, this.scratch, part.length));
    }
  }

  check(code) {
    if (code) throw new EngineError(code);
  }

  send(fn, value) {
    const text = encoder.encode(JSON.stringify(value));
    if (text.length > CHUNK) throw new EngineError(8);
    this.bytes(text.length).set(text);
    this.check(fn(this.handle, this.scratch, text.length));
  }

  sample(rows) {
    this.check(this.x.dq_sample(this.handle, rows));
  }

  open(options = {}) {
    this.send(this.x.dq_open, options);
  }

  step(budget) {
    return this.x.dq_step(this.handle, budget) === 1;
  }

  progress() {
    return this.x.dq_progress(this.handle) / 1000;
  }

  output() {
    const total = this.x.dq_output_len(this.handle) >>> 0;
    const out = new Uint8Array(total);
    for (let at = 0; at < total;) {
      const n = this.x.dq_pull(this.handle, at, this.scratch, CHUNK);
      if (!n) throw new EngineError(10);
      out.set(this.bytes(n), at);
      at += n;
    }
    return out;
  }

  raw(request) {
    this.send(this.x.dq_call, request);
    return this.output();
  }

  call(request) {
    const out = this.raw(request);
    return out.length ? JSON.parse(decoder.decode(out)) : null;
  }
}
