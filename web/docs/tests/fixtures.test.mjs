// نفس اختبار القبول مال تطبيق الأندرويد، على نفس قراءات الملف الحقيقي (موجودة خارج المشروع لأن بيها بيانات أشخاص).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { PageParser, ocrPage, PFIELDS, OK, CHECK, MISSING } from '../src/domain/pagescan.js';
import { assemble } from '../src/domain/assemble.js';

const DIR = process.env.OCR_FIXTURES || '/home/claude/ocrfix';
const today = '2026-12-16';
const load = (f) => JSON.parse(readFileSync(f, 'utf8')).pages.map((p) => {
  const pass = (ps) => ocrPage(ps.width, ps.height, ps.lines.map((l) => ({ text: l[0], box: { l: l[1], t: l[2], r: l[3], b: l[4] }, angle: l[5] ?? 0 })), ps.rotation, ps.scale ?? 1);
  const passes = p.passes.map(pass);
  return { index: p.index, upright: passes.find((x) => x.rotation === 0), extra: passes.filter((x) => x.rotation !== 0) };
});
const strip = (p) => ({ ...p, lines: p.lines.filter((l) => { const t = l.text.replaceAll(' ', ''); return [...t].filter((c) => c === '<').length < 2 && !(t.length >= 28 && [...t].filter((c) => /\d/.test(c)).length >= 8); }) });

function score(drafts, truth) {
  let correct = 0, wrong = 0, missing = 0, spacing = 0; const wrongs = [];
  for (const t of truth) {
    const d = drafts.find((x) => x.fields.PASSPORT_NO.text === t.PASSPORT_NO);
    if (!d) { wrong += Object.keys(t).length; wrongs.push(`NOT FOUND ${t.FULL_NAME}`); continue; }
    for (const { key } of PFIELDS) {
      const exp = t[key]; if (exp == null) continue;
      const fv = d.fields[key]; const got = fv?.text ?? '';
      if (!fv || fv.status === MISSING) missing++;
      else if (got === exp) correct++;
      else if (got.replaceAll(' ', '') === exp.replaceAll(' ', '')) spacing++;
      else { wrong++; wrongs.push(`${t.FULL_NAME} ${key}: ${got} ≠ ${exp}`); }
    }
  }
  return { correct, wrong, missing, spacing, wrongs };
}

const nig = `${DIR}/nigeria/ocr.json`;
test('الملف الحقيقي (6 جوازات): نفس نتيجة الأندرويد', { skip: !existsSync(nig) }, () => {
  const pages = load(nig); const truth = JSON.parse(readFileSync(`${DIR}/nigeria/truth.json`, 'utf8'));
  const results = pages.map((p) => PageParser.parse(`f1:${p.index}`, p.index, p.upright, p.extra, today));
  const drafts = assemble(results, []);
  const s = score(drafts, truth);
  console.log('with MRZ', JSON.stringify(s));
  assert.equal(results.reduce((n, r) => n + r.passports.length, 0), 6);
  assert.equal(drafts.length, 6);
  assert.ok(drafts.every((d) => d.pageIds.length === 1) && new Set(drafts.map((d) => d.pageIds[0])).size === 6);
  assert.equal(s.wrong, 0);
  assert.equal(s.correct, 77); // الأندرويد: 77 صح، 0 غلط، 1 ناقص
  const again = assemble(results, drafts.map((d, i) => ({ id: i + 1, passportNo: d.fields.PASSPORT_NO.text, nationality: d.fields.NATIONALITY.text })));
  assert.equal(again.filter((d) => d.action === 'NEW').length, 0);
});

test('الملف الحقيقي بدون سطور MRZ: كل شي من الكتابة المطبوعة', { skip: !existsSync(nig) }, () => {
  const pages = load(nig).map((p) => ({ ...p, upright: strip(p.upright), extra: p.extra.map(strip) }));
  const truth = JSON.parse(readFileSync(`${DIR}/nigeria/truth.json`, 'utf8'));
  const drafts = assemble(pages.map((p) => PageParser.parse(`f1:${p.index}`, p.index, p.upright, p.extra, today)), []);
  const s = score(drafts, truth);
  console.log('no MRZ', JSON.stringify(s));
  assert.equal(drafts.length, 6);
  assert.equal(s.wrong, 0);
  assert.equal(s.correct, 69); // الأندرويد: 69 صح، 0 غلط
});

test('المطبوع يغلب السطر السفلي ويتعلّم للمراجعة', { skip: !existsSync(nig) }, () => {
  const fp = load(nig)[0];
  const mrzNo = PageParser.parse('x', 0, fp.upright, fp.extra, today).passports[0].number.text;
  const wrongPrinted = mrzNo.slice(0, -1) + ((+mrzNo.at(-1) + 1) % 10);
  const page = { ...fp.upright, lines: fp.upright.lines.map((l) => (l.text.trim() === mrzNo ? { ...l, text: wrongPrinted } : l)) };
  const p = PageParser.parse('x', 0, page, fp.extra, today).passports[0];
  assert.equal(p.number.text, wrongPrinted); assert.equal(p.number.status, CHECK); assert.ok(p.number.note.includes(mrzNo));
});

for (const name of ['mixed', 'stress50']) {
  const f = `${DIR}/synthetic/ocr_${name}.json`;
  test(`ملف تجريبي ${name}: صفر أخطاء`, { skip: !existsSync(f) }, () => {
    const pages = load(f); const truth = JSON.parse(readFileSync(`${DIR}/synthetic/truth_${name}.json`, 'utf8'));
    const results = pages.map((pg) => PageParser.parsePasses(`${name}:${pg.index}`, pg.index, [pg.upright, ...pg.extra], today));
    const s = score(assemble(results, []), truth);
    console.log(name, JSON.stringify({ ...s, wrongs: s.wrongs.slice(0, 5) }));
    assert.equal(s.wrong, 0);
  });
}
