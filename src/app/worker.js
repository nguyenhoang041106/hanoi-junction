// Runs in a web worker: calculates one run of a comparison at a time.

import { Run } from '../design/compare.js';

const PIECE = 200;            // steps between two reports

self.onmessage = ({ data }) => {
  const run = new Run(data.design, data.options);
  while (!run.done) {
    run.work(PIECE);
    if (!run.done) self.postMessage({ index: data.index, progress: run.progress });
  }
  self.postMessage({ index: data.index, outcome: run.outcome });
};
