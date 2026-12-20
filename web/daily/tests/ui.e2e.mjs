// رحلة كاملة بكروم بحجم آيفون: إعداد الرمز، تسجيل وارد ومصروف، التنقل، القفل، النسخ الاحتياطي، والعمل بدون نت.
import puppeteer from 'puppeteer-core';
import { mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { serve } from './serve.mjs';

const SHOTS = process.env.SHOTS || 'test-screenshots';
const DL = '/tmp/petra-dl';
rmSync(DL, { recursive: true, force: true }); mkdirSync(DL, { recursive: true }); mkdirSync(SHOTS, { recursive: true });
const server = await serve('dist', 4789);
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--lang=ar'] });
const page = await browser.newPage();
await page.emulate({ viewport: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
const cdp = await page.createCDPSession();
await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });

let n = 0; const results = [];
const ok = (name, cond, extra = '') => { results.push([name, !!cond, extra]); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (name) => { await sleep(700); await page.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, '0')}_${name}.png` }); };
const text = () => page.evaluate(() => document.body.innerText);
const clickText = async (t, sel = 'button') => {
  const done = await page.evaluate((t, sel) => { const el = [...document.querySelectorAll(sel)].find((b) => b.innerText.trim().includes(t) && b.offsetParent !== null); if (el) el.click(); return !!el; }, t, sel);
  if (!done) throw new Error('ما لگيت: ' + t); await sleep(250);
};
const clickLabel = async (l) => { await page.click(`[aria-label="${l}"]`); await sleep(250); };
const pin = async (digits) => { for (const d of digits) await clickLabel(d); await sleep(400); };
const typeIn = async (sel, v) => { await page.$eval(sel, (el) => { const set = Object.getOwnPropertyDescriptor(el.constructor.prototype, 'value').set; set.call(el, ''); el.dispatchEvent(new Event('input', { bubbles: true })); }); await page.type(sel, v); };

await page.goto('http://127.0.0.1:4789/', { waitUntil: 'networkidle0' });
await sleep(500);
ok('أول فتحة تطلب إنشاء رمز', (await text()).includes('أنشئ رمزاً سرياً'));
await shot('setup_pin');
await pin('123456'); // أول مرة
ok('يطلب تأكيد الرمز', (await text()).includes('أكد الرمز'));
await pin('123456');
await sleep(1500); // PBKDF2
ok('بعد الإعداد تطلع الرئيسية', (await text()).includes('دفتر اليومية'));
ok('اسم المدير الافتراضي', (await text()).includes('محمد فدعم العريض'));
await shot('home_empty_dark');

// وارد بالدينار مع عاملة جديدة
await clickLabel('تسجيل جديد');
await page.type('[aria-label="المبلغ"]', '25');
await clickText('+000');
await clickText('جديدة');
await page.type('.dialog input', 'فاطمة');
await clickText('حفظ', '.dialog button');
await clickText('تنظيف يومي');
await page.type('.field input[placeholder="اختياري"]', 'بيت أبو أحمد');
await shot('editor_income');
await clickText('حفظ الوارد');
await sleep(300); await shot('effect_income');
await sleep(1200);
let t = await text();
ok('الوارد انضاف للصندوق', t.includes('25,000'), t.match(/[\d,]+\s*د\.ع/)?.[0]);

// وارد ثاني بأرقام عربية لعاملة ثانية
await clickLabel('تسجيل جديد');
await page.type('[aria-label="المبلغ"]', '٣٠٠٠٠');
await clickText('جديدة'); await page.type('.dialog input', 'مريم'); await clickText('حفظ', '.dialog button');
await clickText('تنظيف شامل'); await clickText('حفظ الوارد'); await sleep(1300);

// مصروف بالدولار
await clickLabel('تسجيل جديد');
await clickText('مصروف / مشتريات');
await page.type('[aria-label="المبلغ"]', '12.5');
await clickText('دولار $');
await clickText('مواد تنظيف');
await shot('editor_expense');
await clickText('حفظ المصروف'); await sleep(300); await shot('effect_expense'); await sleep(1200);
t = await text();
ok('رصيد الدينار 55,000', t.includes('55,000'));
ok('رصيد الدولار بالسالب 12.50', /-12\.50/.test(t));
await shot('home_filled_dark');

// مبلغ غلط
await clickLabel('تسجيل جديد');
await page.type('[aria-label="المبلغ"]', '12.5');
await clickText('حفظ الوارد');
ok('يرفض كسور بالدينار', (await text()).includes('بدون كسور'));
await clickLabel('إغلاق');

// العمليات + البحث
await clickText('العمليات', '.tabbar button'); await sleep(500);
ok('3 عمليات بالقائمة', (await page.$$('.item')).length === 3);
await page.type('.searchbox input', 'فاطمة'); await sleep(300);
ok('البحث بالاسم', (await page.$$('.item')).length === 1);
await typeIn('.searchbox input', '٢٥٠٠٠'); await sleep(300);
ok('البحث بالأرقام العربية', (await page.$$('.item')).length === 1);
await clickLabel('مسح');
await shot('transactions');

// تعديل عملية
await page.evaluate(() => [...document.querySelectorAll('.item')].find((x) => x.innerText.includes('مريم')).click()); await sleep(400);
await typeIn('[aria-label="المبلغ"]', '35000');
await clickText('حفظ التعديل'); await sleep(1300);
ok('التعديل انحفظ', (await text()).includes('35,000'));

// العاملات
await clickText('العاملات', '.tabbar button'); await sleep(500);
t = await text();
ok('العاملات مرتبة بالأعلى دخل', t.indexOf('مريم') < t.indexOf('فاطمة'));
await shot('workers');
await page.evaluate(() => [...document.querySelectorAll('.item')].find((x) => x.innerText.includes('فاطمة')).click()); await sleep(600);
ok('تفاصيل العاملة', (await text()).includes('الخدمات'));
await shot('worker_detail');
await clickLabel('رجوع');

// التقارير
await clickText('التقارير', '.tabbar button'); await sleep(600);
t = await text();
ok('تقرير الشهر: الصافي 60,000', t.includes('60,000'));
await shot('reports_month');
await clickText('يومي'); await sleep(400); await shot('reports_day');

// الإعدادات + الوضع الفاتح
await clickText('الإعدادات', '.tabbar button'); await sleep(500);
await shot('settings_dark');
await clickText('فاتح'); await sleep(400);
ok('الوضع الفاتح', (await page.evaluate(() => document.documentElement.dataset.theme)) === 'light');
await shot('settings_light');
await clickText('الرئيسية', '.tabbar button'); await shot('home_light');
await clickText('العمليات', '.tabbar button'); await shot('transactions_light');
await clickText('الإعدادات', '.tabbar button'); await clickText('داكن');

// وضع العرض
await clickText('الرئيسية', '.tabbar button');
await clickLabel('وضع العرض'); await sleep(400);
ok('وضع العرض شغال', (await text()).includes('وضع العرض شغال'));
await shot('presenting');
await clickText('إيقاف');

// إخفاء الأرصدة
await clickLabel('إخفاء الأرصدة'); await sleep(300);
ok('الأرصدة مخفية', (await text()).includes('••••••'));
await clickLabel('إظهار الأرصدة');

// نسخة احتياطية
await clickText('الإعدادات', '.tabbar button');
await clickText('عمل نسخة احتياطية');
const pw = await page.$$('.dialog input[type=password]');
await pw[0].type('Petra#2026'); await pw[1].type('Petra#2026');
await clickText('اعمل النسخة', '.dialog button'); await sleep(4000);
const files = readdirSync(DL).filter((f) => f.endsWith('.petra'));
ok('ملف النسخة الاحتياطية انعمل', files.length === 1, files[0]);
const backupPath = files[0] ? `${DL}/${files[0]}` : null;
if (backupPath) ok('الملف يبدي بـ PETRADLY', readFileSync(backupPath).subarray(0, 8).toString() === 'PETRADLY');

// القفل وغلط الرمز
await clickText('الرئيسية', '.tabbar button');
await clickLabel('قفل'); await sleep(300);
ok('القفل يخفي البيانات', !(await text()).includes('55,000') && (await text()).includes('أدخل الرمز'));
await pin('999999'); await sleep(1200);
ok('رمز غلط مرفوض', (await text()).includes('الرمز غلط'));
await shot('lock_wrong');
await pin('123456'); await sleep(1500);
ok('الرمز الصحيح يفتح والبيانات باقية', (await text()).includes('60,000') || (await text()).includes('65,000'));

// استرجاع: نحذف عملية ثم نسترجع النسخة
await clickText('العمليات', '.tabbar button'); await sleep(400);
await page.evaluate(() => document.querySelector('.item').click()); await sleep(400);
await clickText('حذف العملية'); await clickText('احذف', '.dialog button'); await sleep(800);
ok('الحذف', (await page.$$('.item')).length === 2);
await clickText('الإعدادات', '.tabbar button');
await clickText('استرجاع نسخة');
const input = await page.$('.dialog input[type=file]');
await input.uploadFile(backupPath);
await page.type('.dialog input[type=password]', 'غلط');
await clickText('افتح النسخة', '.dialog button'); await sleep(3500);
ok('كلمة سر غلط للنسخة مرفوضة', (await text()).includes('كلمة السر غلط') || (await text()).includes('غلط'));
await typeIn('.dialog input[type=password]', 'Petra#2026');
await clickText('افتح النسخة', '.dialog button'); await sleep(3500);
ok('النسخة تنقرأ', (await text()).includes('3') && (await text()).includes('استرجاع النسخة؟'));
await clickText('استرجع', '.dialog button'); await sleep(800);
await clickText('العمليات', '.tabbar button'); await sleep(400);
ok('رجعت 3 عمليات', (await page.$$('.item')).length === 3);

// إعادة التحميل: البيانات تبقى (مشفرة) وتطلب الرمز
await page.reload({ waitUntil: 'networkidle0' }); await sleep(800);
ok('بعد إعادة الفتح يطلب الرمز', (await text()).includes('أدخل الرمز'));
const raw = await page.evaluate(() => new Promise((r) => { const q = indexedDB.open('petra_daily_web'); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get('data'); g.onsuccess = () => r(JSON.stringify(g.result)); }; }));
ok('البيانات بالجهاز مشفرة (ماكو أسماء بالنص)', raw && !raw.includes('فاطمة') && !raw.includes('25000'));

// بدون نت
const swReady = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
ok('Service worker شغال', swReady);
await page.setOfflineMode(true);
await page.reload({ waitUntil: 'domcontentloaded' });
for (let i = 0; i < 20 && !(await text()).includes('أدخل الرمز'); i++) await sleep(500);
ok('يفتح بدون نت', (await text()).includes('أدخل الرمز'), (await text()).slice(0, 120).replace(/\n/g, ' '));
await pin('123456'); await sleep(1500);
ok('يشتغل بدون نت ويه البيانات', (await text()).includes('دفتر اليومية') && (await page.evaluate(() => document.body.innerText)).includes('د.ع'));
await clickLabel('تسجيل جديد'); await page.type('[aria-label="المبلغ"]', '10000'); await clickText('حفظ الوارد'); await sleep(1300);
ok('تسجيل وارد بدون نت', (await text()).includes('75,000') || (await text()).includes('70,000'));
await shot('offline_home');
await page.setOfflineMode(false);

const fonts = await page.evaluate(() => document.fonts.check('16px "Readex Pro"'));
ok('خط Readex Pro محمّل', fonts);
ok('ماكو أخطاء جافاسكربت', errors.length === 0, errors.join(' | '));

await browser.close(); server.close();
const fail = results.filter((r) => !r[1]);
console.log(`\n${results.length - fail.length}/${results.length} PASS`);
process.exit(fail.length ? 1 : 0);
