import test from 'node:test';
import assert from 'node:assert/strict';
import { verdictText } from '../src/app/report.js';
import { EFFORT } from '../src/design/compare.js';

test('only a short measurement without a clear winner sends the reader to a thorough one', () => {
  const unclear = { verdict: 'unclear', rows: [{ mean: -3.5, half: 6.6 }] };
  assert.match(verdictText(unclear, EFFORT.short.pairs), /^No clear winner\..*3\.5 s.*6\.6 s\. A thorough measurement may settle it\.$/);
  assert.match(verdictText(unclear, EFFORT.thorough.pairs), /^No clear winner\..*3\.5 s.*6\.6 s\.$/);
});
