import { build } from 'esbuild';
import { readFileSync, writeFileSync, readdirSync, mkdirSync, cpSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';

const out = 'dist';
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync('public', out, { recursive: true });
await build({
  entryPoints: ['src/main.jsx'], define: { __SELFTEST__: process.env.SELFTEST ? 'true' : 'false' }, bundle: true, minify: true, format: 'esm', target: ['safari15', 'chrome100'],
  outfile: `${out}/app.js`, jsx: 'automatic', jsxImportSource: 'preact', legalComments: 'none',
});
// تحليل الإيقاع بخيط منفصل (worker عادي، مو module، حتى يشتغل بكل المتصفحات)
await build({ entryPoints: ['src/worker.js'], bundle: true, minify: true, format: 'iife', target: ['safari15', 'chrome100'], outfile: `${out}/worker.js`, legalComments: 'none' });
// قائمة الملفات للخزن بدون نت + رقم نسخة من محتواها
const files = [];
const walk = (d, p = '') => { for (const e of readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) walk(`${d}/${e.name}`, `${p}${e.name}/`); else if (e.name !== 'sw.js') files.push(p + e.name); } };
walk(out);
const hash = createHash('sha256');
for (const f of files.sort()) hash.update(f).update(readFileSync(`${out}/${f}`));
const ver = hash.digest('hex').slice(0, 12);
const sw = readFileSync('src/sw.js', 'utf8').replace('__VERSION__', ver).replace('__FILES__', JSON.stringify(['./', ...files.map((f) => './' + f)]));
writeFileSync(`${out}/sw.js`, sw);
console.log(`built ${files.length} files, cache ${ver}`);
