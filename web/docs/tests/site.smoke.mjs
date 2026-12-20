// الموقع المشترك: الصفحة الرئيسية + التطبيقين كل واحد بمجلده ويشتغل بدون نت.
import puppeteer from 'puppeteer-core';
import { serve } from './serve.mjs';
const server = await serve(process.argv[2] || '/home/claude/site', 4795);
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const p = await b.newPage();
await p.emulate({ viewport: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, userAgent: 'iPhone' });
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const res = [];
const ok = (n, c, x = '') => { res.push(c); console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${x ? '  — ' + x : ''}`); };
await p.goto('http://127.0.0.1:4795/', { waitUntil: 'networkidle0' });
ok('الصفحة الرئيسية بيها التطبيقين', (await p.evaluate(() => document.body.innerText)).includes('مستندات البتراء'));
await p.screenshot({ path: '/tmp/site_index.png' });
for (const [dir, title] of [['daily', 'أنشئ رمزاً سرياً'], ['docs', 'أنشئ رمزاً سرياً']]) {
  await p.goto(`http://127.0.0.1:4795/${dir}/`, { waitUntil: 'networkidle0' }); await sleep(1500);
  ok(`${dir}: يفتح`, (await p.evaluate(() => document.body.innerText)).includes(title));
  const scope = await p.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  ok(`${dir}: service worker بمجلده`, scope.endsWith(`/${dir}/`), scope);
  const man = await p.evaluate(() => document.querySelector('link[rel=manifest]').href);
  ok(`${dir}: manifest`, man.includes(`/${dir}/manifest.webmanifest`));
}
await sleep(2500);
await p.setOfflineMode(true);
for (const dir of ['daily', 'docs']) { await p.goto(`http://127.0.0.1:4795/${dir}/`, { waitUntil: 'domcontentloaded' }).catch(() => {}); await sleep(1500); ok(`${dir}: يفتح بدون نت`, (await p.evaluate(() => document.body.innerText)).includes('رمز')); }
ok('ماكو أخطاء', errors.length === 0, errors.join(' | '));
await b.close(); server.close();
console.log(`${res.filter(Boolean).length}/${res.length} PASS`);
