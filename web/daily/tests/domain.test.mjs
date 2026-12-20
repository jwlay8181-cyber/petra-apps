import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { parseAmount, formatMoney, formatPlain, normalizeDigits, toInput } from '../src/domain/money.js';
import { Ledger, dailyReportText, checkSnapshot } from '../src/domain/ledger.js';
import { encryptBackup, decryptBackup, serialize, deserialize, BackupError } from '../src/domain/backup.js';
import { createVault, openVault, changePin, seal, unseal, lockoutMs } from '../src/domain/vault.js';
import { DEFAULT_CATEGORIES, emptySnapshot } from '../src/domain/model.js';
import { range, shift } from '../src/domain/periods.js';

test('المبالغ: قراءة صارمة بدون تقريب', () => {
  assert.equal(parseAmount('25000', 'IQD'), 25000);
  assert.equal(parseAmount('٢٥٬٠٠٠', 'IQD'), 25000);
  assert.equal(parseAmount('25,000', 'IQD'), 25000);
  assert.equal(parseAmount('10.5', 'USD'), 1050);
  assert.equal(parseAmount('10.50', 'USD'), 1050);
  assert.equal(parseAmount('10.505', 'USD'), null);
  assert.equal(parseAmount('10.5', 'IQD'), null);
  assert.equal(parseAmount('10.0', 'IQD'), 10);
  assert.equal(parseAmount('0', 'IQD'), null);
  assert.equal(parseAmount('-5', 'IQD'), null);
  assert.equal(parseAmount('abc', 'IQD'), null);
  assert.equal(parseAmount('', 'IQD'), null);
  assert.equal(parseAmount('9999999999999999', 'IQD'), null);
});

test('المبالغ: العرض', () => {
  assert.equal(formatMoney(287500, 'IQD'), '287,500 د.ع');
  assert.equal(formatMoney(-12500, 'IQD'), '-12,500 د.ع');
  assert.equal(formatMoney(37500, 'IQD', true), '+37,500 د.ع');
  assert.equal(formatMoney(1050, 'USD'), '10.50 $');
  assert.equal(formatPlain(5, 'USD'), '0.05');
  assert.equal(toInput(1234567, 'IQD'), '1234567');
  assert.equal(normalizeDigits('١٢٣ ٤٥٦'), '123456');
});

const T0 = new Date(2026, 11, 16, 10, 0).getTime();
const txs = [
  { id: 1, type: 'INCOME', currency: 'IQD', amount: 25000, occurredAt: T0, categoryId: 1, workerId: 1, party: 'بيت أبو أحمد', note: '' },
  { id: 2, type: 'INCOME', currency: 'IQD', amount: 30000, occurredAt: T0 + 3600e3, categoryId: 3, workerId: 2, party: '', note: 'عصراً' },
  { id: 3, type: 'EXPENSE', currency: 'IQD', amount: 12500, occurredAt: T0 + 7200e3, categoryId: 20, workerId: null, party: 'سوق', note: 'مواد' },
  { id: 4, type: 'INCOME', currency: 'USD', amount: 1050, occurredAt: T0, categoryId: 2, workerId: 1, party: '', note: '' },
  { id: 5, type: 'INCOME', currency: 'IQD', amount: 20000, occurredAt: T0 - 86400e3, categoryId: 1, workerId: 1, party: '', note: 'أمس' },
];

test('الصندوق: الرصيد واليوم والشهر وحسب العاملة', () => {
  const l = new Ledger(txs, { IQD: 250000 });
  assert.equal(l.cash('IQD'), 250000 + 25000 + 30000 - 12500 + 20000);
  assert.equal(l.cash('USD'), 1050);
  const [a, b] = range('day', T0);
  const s = l.summary('IQD', a, b);
  assert.deepEqual([s.income, s.expense, s.net, s.incomeCount, s.expenseCount], [55000, 12500, 42500, 2, 1]);
  const [ma, mb] = range('month', T0);
  assert.equal(l.summary('IQD', ma, mb).income, 75000);
  assert.deepEqual(l.byWorker('IQD', ma, mb).map((w) => [w.workerId, w.amount, w.count]), [[1, 45000, 2], [2, 30000, 1]]);
  assert.deepEqual(l.byCategory('IQD', a, b, 'EXPENSE'), [[20, 12500]]);
  assert.equal(l.workerTotal(1, 'IQD').amount, 45000);
  assert.equal(shift('day', T0, -1), new Date(2026, 11, 15).getTime());
});

test('البحث بالأرقام العربية والكلمات', () => {
  const l = new Ledger(txs);
  const workers = { 1: { name: 'مريم' }, 2: { name: 'زينب' } };
  const cats = Object.fromEntries(DEFAULT_CATEGORIES.map((c) => [c.id, c]));
  assert.deepEqual(l.search('مريم', workers, cats).map((t) => t.id).sort(), [1, 4, 5]);
  assert.deepEqual(l.search('٣٠٠٠٠', workers, cats).map((t) => t.id), [2]);
  assert.deepEqual(l.search('بيت أبو', workers, cats).map((t) => t.id), [1]);
  assert.deepEqual(l.search('مواد تنظيف', workers, cats).map((t) => t.id), [3]);
});

test('التحقق: العاملة للواردات بس، والتصنيف يناسب النوع', () => {
  const cats = Object.fromEntries(DEFAULT_CATEGORIES.map((c) => [c.id, c]));
  assert.equal(Ledger.validate({ type: 'EXPENSE', amount: 5, workerId: 1 }, cats), 'العاملة تنحدد للواردات فقط');
  assert.equal(Ledger.validate({ type: 'EXPENSE', amount: 5, categoryId: 1 }, cats), 'التصنيف ما يناسب نوع العملية');
  assert.equal(Ledger.validate({ type: 'INCOME', amount: 0 }, cats), 'المبلغ لازم يكون أكبر من صفر');
  assert.equal(Ledger.validate({ type: 'INCOME', amount: 5, categoryId: 1, workerId: 2 }, cats), null);
});

test('ملخص اليوم للمشاركة', () => {
  const l = new Ledger(txs, { IQD: 250000 });
  const [a, b] = range('day', T0);
  const cats = Object.fromEntries(DEFAULT_CATEGORIES.map((c) => [c.id, c]));
  const t = dailyReportText(l, a, b, 'الأربعاء 16 كانون الأول 2026', 'محمد فدعم العريض', 'أضواء البتراء', cats, { 1: { name: 'مريم' }, 2: { name: 'زينب' } });
  assert.match(t, /الواردات: 55,000 د\.ع \(2 خدمة\)/);
  assert.match(t, /الصافي: \+42,500 د\.ع/);
  assert.match(t, /• زينب: 30,000 د\.ع \(1\)/);
  assert.match(t, /• مواد تنظيف: 12,500 د\.ع/);
  assert.match(t, /المدير: محمد فدعم العريض/);
});

test('النسخة الاحتياطية: ذهاب وإياب + كلمة مرور غلط + ملف معدّل', async () => {
  const s = { ...emptySnapshot(), workers: [{ id: 1, name: 'مريم', phone: '', note: '', createdAt: 1 }, { id: 2, name: 'زينب', phone: '', note: '', createdAt: 2 }], txs: txs.map((t) => ({ ...t, createdAt: 1, updatedAt: 1 })), settings: { manager_name: 'محمد فدعم العريض' } };
  assert.deepEqual(deserialize(serialize(s)), s);
  const file = await encryptBackup(s, 'Petra#2026', 20000);
  const back = await decryptBackup(file, 'Petra#2026');
  assert.deepEqual(back, s);
  await assert.rejects(decryptBackup(file, 'wrong'), BackupError);
  const bad = file.slice(); bad[bad.length - 5] ^= 1;
  await assert.rejects(decryptBackup(bad, 'Petra#2026'), /كلمة المرور غلط أو الملف تالف/);
  await assert.rejects(decryptBackup(new TextEncoder().encode('hello world, this is definitely not a backup file at all, just some text!!'), 'x'), /مو نسخة احتياطية من دفتر البتراء/);
});

const JAVA = ['-cp', 'tests/kotlin/out:/home/claude/tools/kotlinc/lib/kotlin-stdlib.jar', 'CrossBackupKt'];
const canJava = (() => { try { readFileSync('tests/kotlin/out/CrossBackupKt.class'); return true; } catch { return false; } })();

test('نسخة من تطبيق الأندرويد تنفتح بالويب', { skip: !canJava }, async () => {
  execFileSync('java', [...JAVA, 'write', '/tmp/from_android.petra'], { stdio: 'pipe' });
  const s = await decryptBackup(readFileSync('/tmp/from_android.petra'), 'Petra#2026');
  assert.equal(checkSnapshot(s), null);
  assert.deepEqual(s.workers.map((w) => w.name), ['مريم', 'زينب']);
  assert.equal(s.workers[1].note, 'ملاحظة 😊');
  const l = new Ledger(s.txs, { IQD: Number(s.settings.opening_IQD) });
  assert.equal(l.cash('IQD'), 250000 + 25000 + 30000 - 12500);
  assert.equal(l.cash('USD'), 1050);
  assert.equal(s.settings.manager_name, 'محمد فدعم العريض');
});

test('نسخة من الويب تنفتح بتطبيق الأندرويد', { skip: !canJava }, async () => {
  const s = { ...emptySnapshot(), workers: [{ id: 7, name: 'فاطمة', phone: '', note: '', createdAt: 5 }], txs: [{ id: 9, type: 'INCOME', currency: 'IQD', amount: 40000, occurredAt: T0, categoryId: 1, workerId: 7, party: 'بيت', note: 'جديد', createdAt: 1, updatedAt: 1 }], settings: { manager_name: 'محمد فدعم العريض' } };
  writeFileSync('/tmp/from_web.petra', await encryptBackup(s, 'كلمة سر عربية'));
  const out = execFileSync('java', ['-Dsun.jnu.encoding=UTF-8', ...JAVA, 'read', '/tmp/from_web.petra', 'كلمة سر عربية'], { stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, LC_ALL: 'C.UTF-8' } }).toString();
  assert.match(out, /workers=1 txs=1 cats=15 iqd=40000 usd=0 manager=محمد فدعم العريض names=فاطمة valid=true/);
});

test('الخزنة: الرمز يفتح، الغلط ما يفتح، تغيير الرمز، تشفير البيانات', async () => {
  const { meta, key } = await createVault('135790', 20000);
  const box = await seal(key, { hello: 'مرحبا', n: 5 });
  assert.ok(!JSON.stringify(box).includes('مرحبا'));
  assert.equal(await openVault(meta, '000000'), null);
  const o = await openVault(meta, '135790');
  assert.deepEqual(await unseal(o.key, box), { hello: 'مرحبا', n: 5 });
  const meta2 = await changePin(meta, '135790', '2468');
  assert.equal(await openVault(meta2, '135790'), null);
  assert.deepEqual(await unseal((await openVault(meta2, '2468')).key, box), { hello: 'مرحبا', n: 5 });
  assert.equal(lockoutMs(4), 0); assert.equal(lockoutMs(5), 30000); assert.equal(lockoutMs(10), 60000);
});
