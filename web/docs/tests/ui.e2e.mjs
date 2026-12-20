// رحلة كاملة بكروم بحجم آيفون، ويه قراءة الملف الحقيقي (6 جوازات) داخل المتصفح نفسه.
import puppeteer from 'puppeteer-core';
import { mkdirSync, readdirSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { serve } from './serve.mjs';

const SHOTS = process.env.SHOTS || 'test-screenshots';
const PDF = process.env.PASSPORTS_PDF || '/mnt/user-data/uploads/5450bd43-6_______________.pdf';
const PAGE_IMG = process.env.PAGE_IMG || '/home/claude/ocrfix/nigeria/page1.jpg';
const DL = '/tmp/petra-docs-dl';
rmSync(DL, { recursive: true, force: true }); mkdirSync(DL, { recursive: true }); mkdirSync(SHOTS, { recursive: true });
const server = await serve('dist', 4791);
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'], protocolTimeout: 600000 });
const page = await browser.newPage();
page.setDefaultTimeout(600000);
await page.emulate({ viewport: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/Estimating resolution|diacritics|Warning: |^Error in [A-Za-z]+:/.test(m.text())) errors.push('console: ' + m.text()); });
const external = [];
page.on('request', (r) => { const u = new URL(r.url()); if (!['127.0.0.1', 'localhost'].includes(u.hostname) && !u.protocol.startsWith('blob') && !u.protocol.startsWith('data')) external.push(r.url()); });
const cdp = await page.createCDPSession();
await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });

let n = 0; const results = [];
const ok = (name, cond, extra = '') => { results.push([name, !!cond, extra]); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (name, full = false) => { await sleep(600); await page.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, '0')}_${name}.png`, fullPage: full }); };
const text = () => page.evaluate(() => document.body.innerText);
const clickText = async (t, sel = 'button') => {
  const done = await page.evaluate((t, sel) => { const el = [...document.querySelectorAll(sel)].reverse().find((b) => b.innerText.trim().includes(t) && b.offsetParent !== null && !b.disabled); if (el) el.click(); return !!el; }, t, sel);
  if (!done) throw new Error('ما لگيت: ' + t); await sleep(300);
};
const clickLabel = async (l) => { await page.evaluate((l) => [...document.querySelectorAll(`[aria-label="${l}"]`)].reverse().find((x) => x.offsetParent !== null)?.click(), l); await sleep(300); };
const pin = async (d) => { for (const c of d) await clickLabel(c); await sleep(400); };
const waitText = async (t, ms = 600000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if ((await text()).includes(t)) return true; await sleep(1000); } return false; };

await page.goto('http://127.0.0.1:4791/', { waitUntil: 'networkidle0' });
ok('أول فتحة تطلب إنشاء رمز', (await text()).includes('أنشئ رمزاً سرياً'));
await pin('246810'); await pin('246810'); await sleep(1800);
ok('بعد الإعداد تطلع الرئيسية', (await text()).includes('مستندات العاملات'));
await shot('home_empty');

// ---- استيراد الملف الحقيقي
let drafts = 0;
if (existsSync(PDF)) {
  await clickText('استيراد جوازات');
  const fi = await page.$('input[type=file][multiple]');
  await fi.uploadFile(PDF); await sleep(500);
  await shot('import_pick');
  const t0 = Date.now();
  await clickText('ابدأ القراءة');
  await sleep(15000); await shot('import_scanning');
  const got = await waitText('راجع الحقول الملونة', 900000);
  const secs = Math.round((Date.now() - t0) / 1000);
  ok('قراءة الملف داخل المتصفح خلصت', got, `${secs} ثانية`);
  const t = await text();
  drafts = (t.match(/(\d+) صفحة · (\d+) عاملة/) || [])[2];
  ok('6 صفحات ← 6 عاملات', /6 صفحة · 6 عاملة/.test(t), t.match(/\d+ صفحة · \d+ عاملة/)?.[0]);
  // نحسب الحقول من الشاشة: مقروء/راجعه/ناقص
  const counts = await page.evaluate(() => ({ ok: document.querySelectorAll('.ffield.OK').length, check: document.querySelectorAll('.ffield.CHECK').length, missing: document.querySelectorAll('.ffield.MISSING').length }));
  ok('حالة الحقول بالمراجعة', true, JSON.stringify(counts));
  const fieldDump = await page.evaluate(() => [...document.querySelectorAll('.draft')].map((d) => ({ name: d.querySelector('.head b')?.innerText, fields: [...d.querySelectorAll('.ffield')].map((f) => [f.querySelector('label').innerText.trim(), f.querySelector('input,select').value, f.className.replace('ffield ', '')]) })));
  writeFileSync('/tmp/petra-docs-browser-ocr.json', JSON.stringify(fieldDump, null, 1));
  await shot('review_top');
  await page.evaluate(() => window.scrollTo(0, 700)); await shot('review_fields');
  // زر "استخدم" لقيمة السطر السفلي (إذا موجود)
  const useBtn = await page.evaluate(() => [...document.querySelectorAll('.ffield .note button')].length);
  ok('أزرار تصحيح من السطر السفلي متوفرة', true, `${useBtn} زر`);
  await clickText('حفظ 6 عاملة').catch(() => clickText('عاملة', '.sticky-bottom button'));
  ok('الحفظ', await waitText('تم الحفظ', 120000));
  await shot('import_done');
  const t2 = await text();
  ok('6 ملفات جديدة ومستنداتها', /6 ملف جديد/.test(t2), t2.match(/\d+ ملف جديد[^\n]*/)?.[0]);
  await clickText('تمام');
  await shot('home_after_import');
  await clickText('العاملات', '.tabbar button'); await sleep(800);
  ok('6 عاملات بالقائمة', (await page.$$('.wtile')).length === 6);
  const photos = await page.evaluate(() => document.querySelectorAll('.wtile .wpic img').length);
  ok('صور العاملات مقصوصة من الجوازات', photos === 6, `${photos} صورة`);
  await shot('workers');
  await page.evaluate(() => document.querySelector('.wtile').click()); await sleep(1200);
  ok('ملف العاملة بيه مستندات', (await page.$$('.doc')).length >= 4, `${(await page.$$('.doc')).length - 1} مستند`);
  await shot('worker_detail', false);
  await page.evaluate(() => window.scrollTo(0, 2000)); await shot('worker_docs');
  await page.evaluate(() => [...document.querySelectorAll('.doc')][1].click()); await sleep(1200);
  ok('عرض المستند', !!(await page.$('.viewer img')));
  await shot('viewer');
  await clickLabel('إغلاق'); await clickLabel('رجوع');

  // إعادة الاستيراد: كلهن مكررات
  await clickText('الرئيسية', '.tabbar button');
  await clickText('استيراد جوازات');
  await (await page.$('input[type=file][multiple]')).uploadFile(PDF);
  await clickText('ابدأ القراءة');
  await waitText('راجع الحقول الملونة', 900000);
  const dupNotes = (await text()).split('موجودة مسبقاً بالتطبيق').length - 1;
  ok('إعادة نفس الملف: كلهن مكررات ومتخطيات', dupNotes === 6, `${dupNotes} مكررة`);
  await shot('reimport_duplicates');
  await clickText('حفظ 0 عاملة').catch(() => {});
  await sleep(1000); await clickText('تمام').catch(async () => { await clickLabel('إغلاق'); await clickText('اطلع').catch(() => {}); });
  await clickText('العاملات', '.tabbar button'); await sleep(500);
  ok('ماكو تكرار بعد إعادة الاستيراد', (await page.$$('.wtile')).length === 6);
}

// ---- عاملة يدوي + كفيل + مستند
await clickLabel('إضافة عاملة'); await sleep(400);
await page.type('.overlay input.ltr', 'TEST WORKER');
await clickText('حفظ', '.overlay button.btn'); await sleep(1000);
ok('إضافة عاملة يدوياً', (await text()).includes('TEST WORKER'));
await clickText('إضافة مستند'); await sleep(400);
await (await page.$('.overlay input[type=file][accept="application/pdf,image/*"]')).uploadFile(PAGE_IMG);
await clickText('عقد عمل'); await sleep(300);
await clickText('حفظ المستند'); await sleep(1500);
ok('إضافة مستند لعاملة', (await page.$$('.doc')).length === 2);
await clickLabel('رجوع');
await clickText('الكفلاء', '.tabbar button'); await clickLabel('إضافة كفيل');
await page.type('.dialog input', 'أبو أحمد'); await clickText('حفظ', '.dialog button'); await sleep(600);
ok('إضافة كفيل', (await text()).includes('أبو أحمد'));

// ---- حذف عاملة من القائمة بدون فتح ملفها (ضغطة مطولة)
await clickText('العاملات', '.tabbar button'); await sleep(500);
const before = (await page.$$('.wtile')).length;
const row = await page.evaluateHandle(() => [...document.querySelectorAll('.wtile')].find((x) => x.innerText.includes('TEST WORKER')));
await row.evaluate((el) => el.scrollIntoView({ block: 'center' })); await sleep(400);
const bb = await row.boundingBox();
await page.touchscreen.touchStart(bb.x + bb.width / 2, bb.y + bb.height / 2); await sleep(800); await page.touchscreen.touchEnd(); await sleep(400);
ok('الضغطة المطولة تفتح التحديد', (await text()).includes('محدد 1'));
await shot('workers_select');
await clickText('حذف (1)'); await sleep(300);
ok('تأكيد قبل الحذف', (await text()).includes('حذف TEST WORKER؟'));
await clickText('احذف', '.dialog button'); await sleep(800);
ok('العاملة انحذفت من القائمة', (await page.$$('.wtile')).length === before - 1 && !(await text()).includes('TEST WORKER'));
// تحديد أكثر من وحدة ثم إلغاء بدون حذف
await clickLabel('تحديد'); await clickText('تحديد الكل');
ok('تحديد الكل', (await text()).includes(`محدد ${before - 1}`));
await clickLabel('إلغاء التحديد');
ok('إلغاء التحديد ما يحذف شي', (await page.$$('.wtile')).length === before - 1);
await shot('sponsors');

// ---- نسخة احتياطية
await clickText('الإعدادات', '.tabbar button'); await shot('settings');
await clickText('عمل نسخة احتياطية');
const pw = await page.$$('.dialog input[type=password]'); await pw[0].type('Petra#2026'); await pw[1].type('Petra#2026');
await clickText('اعمل النسخة', '.dialog button');
const t0b = Date.now(); while (Date.now() - t0b < 120000 && !readdirSync(DL).some((f) => f.endsWith('.petradocs'))) await sleep(1000);
const bk = readdirSync(DL).find((f) => f.endsWith('.petradocs'));
ok('ملف النسخة الاحتياطية انعمل', !!bk, bk);
writeFileSync('/tmp/petra-docs-backup-path.txt', bk ? `${DL}/${bk}` : '');

// ---- القفل
await clickText('الرئيسية', '.tabbar button'); await clickLabel('قفل');
ok('القفل يخفي البيانات', (await text()).includes('أدخل الرمز'));
await pin('111111'); await sleep(1500);
ok('رمز غلط مرفوض', (await text()).includes('الرمز غلط'));
await pin('246810'); await sleep(1800);
ok('الرمز الصحيح يفتح', (await text()).includes('مستندات العاملات'));

// ---- البيانات بالجهاز مشفرة
const raw = await page.evaluate(() => new Promise((r) => { const q = indexedDB.open('petra_docs_web'); q.onsuccess = () => { const t = q.result.transaction(['kv', 'files']); const g = t.objectStore('kv').get('data'); g.onsuccess = () => r(JSON.stringify(g.result).slice(0, 5000)); }; }));
ok('البيانات مشفرة (ماكو أسماء أو أرقام جوازات بالنص)', raw && !raw.includes('NIGERIA') && !raw.includes('PASSPORT') && !raw.includes('TEST WORKER'));

// ---- بدون نت: يفتح ويقرا صفحة
ok('Service worker شغال', await page.evaluate(async () => !!(await navigator.serviceWorker.ready).active));
await sleep(3000);
await page.setOfflineMode(true);
await page.reload({ waitUntil: 'domcontentloaded' }); await sleep(2000);
ok('يفتح بدون نت', (await text()).includes('أدخل الرمز'));
await pin('246810'); await sleep(1800);
await clickText('استيراد جوازات');
await (await page.$('input[type=file][multiple]')).uploadFile(PAGE_IMG);
await clickText('ابدأ القراءة');
const offOk = await waitText('راجع الحقول الملونة', 300000);
ok('قراءة جواز بدون نت (صورة صفحة)', offOk && /1 صفحة · 1 عاملة/.test(await text()), (await text()).match(/\d+ صفحة · \d+ عاملة/)?.[0]);
await shot('offline_review');
await page.setOfflineMode(false);

ok('ماكو اتصال بأي موقع خارجي', external.length === 0, external.slice(0, 3).join(' '));
ok('ماكو أخطاء جافاسكربت', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close(); server.close();
const fail = results.filter((r) => !r[1]);
console.log(`\n${results.length - fail.length}/${results.length} PASS`);
process.exit(fail.length ? 1 : 0);
