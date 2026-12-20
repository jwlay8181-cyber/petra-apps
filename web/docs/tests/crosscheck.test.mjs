// تدقيق التواريخ بعد القراءة (قواعد عامة لكل الجنسيات)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crossCheck } from '../src/domain/crosscheck.js';
const F = (o) => Object.fromEntries(Object.entries(o).map(([k, [t, s, n = '']]) => [k, { text: t, status: s, note: n }]));
const T = '2026-12-20';

test('إصدار الجواز يتأكد من الانتهاء (5 و10 سنين)', () => {
  assert.equal(crossCheck(F({ PASSPORT_ISSUE: ['2026-04-02', 'CHECK', 'x'], PASSPORT_EXPIRY: ['2031-04-01', 'OK'] }), T).PASSPORT_ISSUE.status, 'OK');
  assert.equal(crossCheck(F({ PASSPORT_ISSUE: ['2022-03-30', 'CHECK', 'x'], PASSPORT_EXPIRY: ['2032-03-29', 'OK'] }), T).PASSPORT_ISSUE.status, 'OK');
  assert.equal(crossCheck(F({ PASSPORT_ISSUE: ['2026-04-02', 'CHECK', 'x'], PASSPORT_EXPIRY: ['2031-06-01', 'OK'] }), T).PASSPORT_ISSUE.status, 'CHECK');
  assert.equal(crossCheck(F({ PASSPORT_ISSUE: ['2026-04-02', 'CHECK', 'x'], PASSPORT_EXPIRY: ['2031-04-01', 'CHECK'] }), T).PASSPORT_ISSUE.status, 'CHECK');
});
test('دخول قبل الفيزا ينمسك ويقترح التصحيح', () => {
  const f = crossCheck(F({ ENTRY_DATE: ['2026-10-02', 'CHECK', 'الختم مو واضح'], VISA_ISSUE: ['2026-12-02', 'OK'], VISA_EXPIRY: ['2027-01-30', 'OK'] }), T);
  assert.equal(f.ENTRY_DATE.status, 'CHECK'); assert.match(f.ENTRY_DATE.note, /قبل صدور الفيزا، الأقرب يگول: 2026-12-02$/);
});
test('دخول مقروء صح ما يتغير', () => {
  const f = crossCheck(F({ ENTRY_DATE: ['2026-12-03', 'OK'], VISA_ISSUE: ['2026-12-02', 'OK'], VISA_EXPIRY: ['2027-01-30', 'OK'] }), T);
  assert.deepEqual(f.ENTRY_DATE, { text: '2026-12-03', status: 'OK', note: '' });
});
test('دخول بالمستقبل ينمسك', () => assert.equal(crossCheck(F({ ENTRY_DATE: ['2027-02-03', 'OK'] }), T).ENTRY_DATE.status, 'CHECK'));
test('إصدار مقروء غلط برقم واحد ينقترح تصحيحه', () => {
  const f = crossCheck(F({ PASSPORT_ISSUE: ['2026-08-07', 'CHECK', 'x'], PASSPORT_EXPIRY: ['2031-08-26', 'OK'] }), T);
  assert.equal(f.PASSPORT_ISSUE.status, 'CHECK'); assert.match(f.PASSPORT_ISSUE.note, /الأقرب يگول: 2026-08-27$/);
});
test('دخول قبل إصدار الجواز ينمسك', () => {
  const f = crossCheck(F({ ENTRY_DATE: ['2025-12-03', 'OK'], PASSPORT_ISSUE: ['2025-12-03', 'OK'], PASSPORT_EXPIRY: ['2030-12-02', 'OK'] }), T);
  assert.equal(f.ENTRY_DATE.status, 'CHECK'); assert.match(f.ENTRY_DATE.note, /قبل إصدار الجواز/);
});
