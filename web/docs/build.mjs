import { build } from 'esbuild';
import { readFileSync, writeFileSync, readdirSync, mkdirSync, cpSync, rmSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const out = 'dist';
rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/ocr`, { recursive: true });
cpSync('public', out, { recursive: true });
// ملفات القراءة الضوئية والـ PDF محلية بالكامل (بدون أي رابط خارجي)
// NATIVE=1: نسخة تطبيق الآيفون الأصلي (القراءة بمحرك آبل، فما نحتاج ملفات Tesseract)
const NATIVE = !!process.env.NATIVE;
const SELFTEST = !!process.env.SELFTEST;
if (!NATIVE) {
  const core = 'node_modules/tesseract.js/node_modules/tesseract.js-core';
  for (const f of ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js']) copyFileSync(`${core}/${f}`, `${out}/ocr/${f}`);
  copyFileSync('node_modules/tesseract.js/dist/worker.min.js', `${out}/ocr/worker.min.js`);
  copyFileSync('node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', `${out}/ocr/eng.traineddata.gz`);
} else rmSync(`${out}/ocr`, { recursive: true, force: true });
copyFileSync('node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', `${out}/pdf.worker.min.js`);
if (SELFTEST) { mkdirSync(`${out}/selftest`, { recursive: true }); cpSync('../../ci/fixtures', `${out}/selftest`, { recursive: true }); }
await build({
  entryPoints: ['src/main.jsx'], define: { __SELFTEST__: SELFTEST ? 'true' : 'false' }, bundle: true, minify: true, format: 'esm', splitting: true, outdir: out, entryNames: 'app', chunkNames: 'chunks/[name]-[hash]',
  target: ['safari15', 'chrome100'], jsx: 'automatic', jsxImportSource: 'preact', legalComments: 'none',
});
const files = [];
const walk = (d, p = '') => { for (const e of readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) walk(`${d}/${e.name}`, `${p}${e.name}/`); else if (e.name !== 'sw.js') files.push(p + e.name); } };
walk(out);
const hash = createHash('sha256');
for (const f of files.sort()) hash.update(f).update(readFileSync(`${out}/${f}`));
const ver = hash.digest('hex').slice(0, 12);
writeFileSync(`${out}/sw.js`, readFileSync('src/sw.js', 'utf8').replace('__VERSION__', ver).replace('__FILES__', JSON.stringify(['./', ...files.map((f) => './' + f)])));
console.log(`built ${files.length} files, cache ${ver}`);
