// Keeps the file and the engine off the page's thread. Nothing here can send: the page's security
// policy only allows requests to this site, and the only one made is for the engine itself.

import { Engine } from "./engine.js";

const PART = 8 << 20;
let engine;

const load = async () => {
  const answer = await fetch(new URL("../engine.wasm", import.meta.url));
  if (!answer.ok) throw new Error("engine");
  engine = await Engine.load(await answer.arrayBuffer());
};

const say = (phase, done) => postMessage({ progress: { phase, done } });

function read() {
  let last = 0;
  while (engine.step(20000)) {
    const now = performance.now();
    if (now - last > 40) { last = now; say("reading", engine.progress()); }
  }
  say("reading", 1);
}

/** Opens the first sheet that has a table, so that a cover page is not mistaken for the data. */
function choose(options) {
  const attempt = (o) => {
    try {
      engine.open(o);
      read();
      const profile = engine.call({ op: "profile" });
      return { profile, good: profile.rows > 0 };
    } catch (error) {
      if (!error.code) throw error;
      return { error, good: false };
    }
  };
  const first = attempt(options);
  if (first.good || options.sheet !== undefined) return finish(first);
  const sheets = first.profile?.sheets.length ?? (first.error.code === "empty" ? 20 : 0);
  for (let sheet = 1; sheet < sheets; sheet++) {
    const next = attempt({ ...options, sheet });
    if (next.good) return next.profile;
    if (next.error && next.error.code !== "empty") break;
  }
  return finish(attempt(options));
}

function finish({ profile, error }) {
  if (error) throw error;
  return profile;
}

const jobs = {
  async open({ file, sample, options }) {
    engine ?? await load();
    if (sample) {
      say("inventing", 0);
      engine.start(0);
      engine.sample(sample);
    } else {
      engine.start(file.size);
      for (let at = 0; at < file.size; at += PART) {
        say("opening", at / file.size);
        engine.push(new Uint8Array(await file.slice(at, at + PART).arrayBuffer()));
      }
    }
    return choose(options);
  },
  /** Reads the same file again with other choices. */
  again({ options }) {
    engine.open(options);
    read();
    return engine.call({ op: "profile" });
  },
  calls({ list }) {
    return list.map((c) => engine.call(c));
  },
  raw({ request }) {
    return engine.raw(request);
  },
};

// One at a time, in the order they came.
let line = Promise.resolve();
onmessage = ({ data }) => {
  line = line.then(async () => {
    try {
      const result = await jobs[data.job](data);
      postMessage({ id: data.id, result }, result instanceof Uint8Array ? [result.buffer] : []);
    } catch (error) {
      // A trap inside the engine means the file broke it; running out of memory looks the same.
      const code = error.code ?? (error instanceof WebAssembly.RuntimeError || error instanceof RangeError ? "tooLarge" : error.name === "NotReadableError" ? "unreadable" : "damaged");
      postMessage({ id: data.id, error: code });
      if (error instanceof WebAssembly.RuntimeError) engine = undefined;
    }
  });
};
