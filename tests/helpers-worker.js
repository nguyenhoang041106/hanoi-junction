import { Worker } from 'node:worker_threads';

/** A web worker made from its source text, on a thread of its own. Has the parts of the browser's Worker that the page uses. */
export class TextWorker {
  constructor(code) {
    const around = `const { parentPort } = require('node:worker_threads');
      globalThis.self = globalThis;
      globalThis.postMessage = (data) => parentPort.postMessage(data);
      parentPort.on('message', (data) => globalThis.onmessage({ data }));`;
    this.thread = new Worker(`${around}\n${code}`, { eval: true });
    this.thread.on('message', (data) => this.onmessage?.({ data }));
    this.thread.on('error', (error) => this.onerror?.({ message: error.message, preventDefault() {} }));
    TextWorker.alive.add(this);
  }

  postMessage(data) { this.thread.postMessage(data); }
  terminate() { TextWorker.alive.delete(this); return this.thread.terminate(); }
}
TextWorker.alive = new Set();
