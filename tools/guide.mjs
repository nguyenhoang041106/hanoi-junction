// Puts the guide and its pictures into one HTML file.
// node tools/guide.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

export function buildGuide() {
  const docs = (name) => path.join(root, 'docs', name);
  return fs.readFileSync(docs('guide.html'), 'utf8').replace(/src="([\w-]+\.png)"/g, (_, name) => `src="data:image/png;base64,${fs.readFileSync(docs(name)).toString('base64')}"`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = path.join(root, 'dist', 'guide.html');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, buildGuide());
  console.log(path.relative(root, out));
}
