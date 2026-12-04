import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const reg = readFileSync('app/icons/index.jsx', 'utf8');
const exported = new Set([...reg.matchAll(/export const (\w+)/g)].map((m) => m[1]));

// List all app files that (in HEAD) mention react-bootstrap-icons.
let fileList = '';
try {
  fileList = execFileSync('git', ['grep', '-lE', `from ['"]react-bootstrap-icons['"]`, 'HEAD', '--', 'app'], {
    encoding: 'utf8',
  });
} catch {
  fileList = '';
}
const files = fileList
  .split('\n')
  .filter(Boolean)
  .map((l) => l.replace(/^HEAD:/, ''));

const names = new Set();
const re = /import\s*\{([^}]*)\}\s*from\s*['"]react-bootstrap-icons['"]/g;
for (const f of files) {
  const blob = execFileSync('git', ['show', `HEAD:${f}`], { encoding: 'utf8' });
  for (const m of blob.matchAll(re)) {
    for (const n of m[1].split(',')) {
      const t = n.trim();
      if (t) names.add(t);
    }
  }
}
console.log('files (HEAD):', files.length);
console.log('exported:', exported.size, 'imported unique (HEAD, full parse):', names.size);
const missing = [...names].filter((n) => !exported.has(n));
const dead = [...exported].filter((n) => !names.has(n));
console.log('imported but NOT exported:', JSON.stringify(missing));
console.log('exported but NOT imported (dead count):', dead.length);
console.log('dead names:', JSON.stringify(dead));
