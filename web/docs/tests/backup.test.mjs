// النسخة الاحتياطية بنفس صيغة تطبيق الأندرويد، مفحوصة بكود الأندرويد نفسه بالاتجاهين.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdtempSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { encryptBackup, decryptBackup, serialize, deserialize } from '../src/domain/backup.js';

const KT = new URL('./kotlin/out', import.meta.url).pathname;
const STD = '/home/claude/tools/kotlinc/lib/kotlin-stdlib.jar';
const java = (...a) => execFileSync('java', ['-Dsun.jnu.encoding=UTF-8', '-Dfile.encoding=UTF-8', '-cp', `${KT}:${STD}`, 'DocsBackupKt', ...a], { env: { ...process.env, LC_ALL: 'C.UTF-8' }, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
const haveKt = existsSync(`${KT}/DocsBackupKt.class`) && existsSync(STD);
const dir = mkdtempSync(`${tmpdir()}/pd-`);
const sha = (b) => createHash('sha256').update(b).digest('hex').slice(0, 16);

const snap = {
  settings: { manager_name: 'محمد فدعم العريض', company_name: 'أضواء البتراء' },
  workers: [{ id: 7, nameEn: 'AMINA TEST WORKER', nameAr: 'أمينة', passportNo: 'X12345678', nationality: 'NGA', birthDate: '1990-01-15', sex: 'F', passportExpiry: '2030-12-02', sponsorId: 3, status: 'ARRIVED', phone: '', notes: 'ملاحظة', createdAt: 1700000000000, birthPlace: 'LAGOS', passportIssue: '2025-12-03', entryDate: '2026-12-03', entryPort: 'مطار بغداد الدولي', entryExpiry: '2027-01-01', photo: 'p1.enc' }],
  sponsors: [{ id: 3, nameAr: 'أبو أحمد', nameEn: '', nationalId: '', phone: '07700000000', address: '', notes: '', createdAt: 1700000000001 }],
  documents: [{ id: 11, type: 'VISA', workerId: 7, sponsorId: null, title: 'فيزا', fileName: 'x.pdf — صفحة 1', storedName: 'd1.enc', mime: 'image/jpeg', pages: 1, number: 'AA1835230', issueDate: '2026-12-03', expiryDate: '2027-01-31', extracted: '', source: 'MRZ', createdAt: 1700000000002 }],
};
const big = Uint8Array.from({ length: 600000 }, (_, i) => (i * 7) % 251);

test('serialize/deserialize يرجع نفس البيانات', () => assert.deepEqual(deserialize(serialize(snap)), snap));

test('نسخة الويب: فتح، وكلمة سر غلط، وملف متلاعب بيه', async () => {
  const bytes = await encryptBackup(snap, [['p1.enc', new TextEncoder().encode('photo-bytes')], ['d1.enc', big]], 'Petra#2026', 20000);
  const r = await decryptBackup(bytes, 'Petra#2026');
  assert.deepEqual(r.snapshot, snap); assert.equal(sha(r.files.get('d1.enc')), sha(big));
  await assert.rejects(decryptBackup(bytes, 'غلط'), /كلمة المرور غلط/);
  const bad = bytes.slice(); bad[bad.length - 40] ^= 1; await assert.rejects(decryptBackup(bad, 'Petra#2026'));
  await assert.rejects(decryptBackup(bytes.slice(0, bytes.length - 300000), 'Petra#2026'));
  await assert.rejects(decryptBackup(new TextEncoder().encode('not a backup file at all, just text here'), 'x'), /مو نسخة/);
});

test('نسخة من تطبيق الأندرويد تنفتح بالويب', { skip: !haveKt }, async () => {
  java('write', `${dir}/a.petradocs`);
  const r = await decryptBackup(new Uint8Array(readFileSync(`${dir}/a.petradocs`)), 'Petra#2026');
  const w = r.snapshot.workers[0];
  assert.equal(w.nameEn, 'AMINA TEST WORKER'); assert.equal(w.birthDate, '1990-01-15'); assert.equal(w.entryPort, 'مطار بغداد الدولي'); assert.equal(w.status, 'ARRIVED');
  assert.equal(r.snapshot.documents[0].expiryDate, '2027-01-31'); assert.equal(r.snapshot.sponsors[0].nameAr, 'أبو أحمد');
  assert.equal(new TextDecoder().decode(r.files.get('p1.enc')), 'photo-bytes'); assert.equal(sha(r.files.get('d1.enc')), sha(big));
});

test('نسخة من الويب تنفتح بكود الأندرويد', { skip: !haveKt }, async () => {
  const bytes = await encryptBackup(snap, [['p1.enc', new TextEncoder().encode('photo-bytes')], ['d1.enc', big]], 'كلمة#سر2026');
  writeFileSync(`${dir}/b.petradocs`, bytes);
  const out = java('read', `${dir}/b.petradocs`, 'كلمة#سر2026');
  assert.match(out, /worker=7\|AMINA TEST WORKER\|أمينة\|X12345678\|1990-01-15\|F\|ARRIVED\|LAGOS\|2025-12-03\|2026-12-03\|مطار بغداد الدولي\|p1.enc/);
  assert.match(out, /doc=VISA\|AA1835230\|2026-12-03\|2027-01-31\|d1.enc\|MRZ/);
  assert.match(out, new RegExp(`d1.enc=600000:${sha(big)}`));
  assert.match(out, /p1.enc=11:/);
});

test('انتهاء الدخول ينحفظ بالنسخة بدون ما يتغير شكل الإعدادات', () => {
  const r = deserialize(serialize(snap));
  assert.equal(r.workers[0].entryExpiry, '2027-01-01');
  assert.deepEqual(r.settings, snap.settings);
  const none = deserialize(serialize({ ...snap, workers: [{ ...snap.workers[0], entryExpiry: null }] }));
  assert.equal(none.workers[0].entryExpiry, null); assert.deepEqual(none.settings, snap.settings);
});
