// The page's side of the worker.

export class Desk {
  constructor() {
    this.waiting = new Map();
    this.id = 0;
    this.start();
  }

  start() {
    this.worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
    this.worker.onmessage = ({ data }) => {
      if (data.progress) { this.onprogress?.(data.progress); return; }
      const w = this.waiting.get(data.id);
      this.waiting.delete(data.id);
      if (data.error) w?.reject(Object.assign(new Error(data.error), { code: data.error }));
      else w?.resolve(data.result);
    };
    this.worker.onerror = () => this.fail("engine");
  }

  fail(code) {
    for (const w of this.waiting.values()) w.reject(Object.assign(new Error(code), { code }));
    this.waiting.clear();
  }

  do(job, more = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.id;
      this.waiting.set(id, { resolve, reject });
      this.worker.postMessage({ id, job, ...more });
    });
  }

  /** Stops whatever is happening and forgets the file. */
  cancel() {
    this.worker.terminate();
    this.fail("cancelled");
    this.start();
  }
}
