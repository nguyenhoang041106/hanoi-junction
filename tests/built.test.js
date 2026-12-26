import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { buildPage } from '../tools/build.mjs';

test('the ready page in the repository is built from the present code', () => {
  const file = new URL('../hanoi-junction.html', import.meta.url);
  assert.ok(existsSync(file), 'hanoi-junction.html is missing');
  assert.ok(readFileSync(file, 'utf8') === buildPage(), 'hanoi-junction.html is out of date: run "npm run build"');
});
