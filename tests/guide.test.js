import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { buildGuide } from '../tools/guide.mjs';
import { junctions } from '../src/data/junctions.js';

const html = buildGuide();
const { document } = new JSDOM(html).window;

test('the guide is one file: every picture is inside it, and nothing is left to fill in', () => {
  const pictures = [...document.querySelectorAll('img')];
  assert.equal(pictures.length, 3);
  for (const img of pictures) assert.match(img.src, /^data:image\/png;base64,/);
  assert.doesNotMatch(html, /<!-- |<script|<link|url\(/);
});

test('the guide names the changes and the amounts of traffic that the page has', () => {
  const text = document.body.textContent.replace(/\s+/g, ' ');
  for (const j of junctions) {
    assert.ok(text.includes(`${j.traffic}%`), `${j.traffic}%`);
    for (const idea of j.ideas) assert.ok(text.includes(idea.name), idea.name);
  }
});

test('the figures in the guide and in the README are the same', async () => {
  const { readFileSync } = await import('node:fs');
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  const rows = [...document.querySelectorAll('tbody tr')].map((tr) => [...tr.cells].map((c) => c.textContent.trim()));
  assert.equal(rows.length, 7);
  for (const row of rows) assert.ok(readme.includes(`| ${row.join(' | ')} |`), row.join(' | '));
});
