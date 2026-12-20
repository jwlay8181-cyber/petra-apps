// استيراد جماعي: ملفات ← صفحات ← قراءة ← جوازات/فيز/أختام ← عاملات للمراجعة ← حفظ.
import { crossCheck } from '../domain/crosscheck.js';
import { readPage } from './reader.js';
import { pagesOf, countPages, rgbaOf, rotateCanvas, jpegOf } from './pages.js';
import { PageParser } from '../domain/pagescan.js';
import { assemble } from '../domain/assemble.js';
import { todayIso, isDate } from '../domain/dates.js';
import { DOC_TYPES } from '../domain/model.js';

/**
 * onProgress({page, total, file, step}) . يرجع {drafts, pages}.
 * pages: [{id, fileName, index, result, pageJpeg, crops: {findId: jpeg}, photos: {passportId: jpeg}}]
 */
export async function scanFiles(fileList, engine, existing, { onProgress = () => {}, signal } = {}) {
  const today = todayIso();
  let total = 0; for (const f of fileList) total += await countPages(f);
  const pages = []; let n = 0;
  for (let fi = 0; fi < fileList.length; fi++) {
    const f = fileList[fi]; let i = 0;
    for await (const canvas of pagesOf(f)) {
      if (signal?.aborted) throw new DOMException('stopped', 'AbortError');
      n++;
      const step = (s) => onProgress({ page: n, total, file: f.name, step: s });
      step('تجهيز الصفحة');
      const r = await readPage(rgbaOf(canvas), engine, { today, onStep: step });
      const color = rotateCanvas(canvas, r.rotation);
      const id = `f${fi}:${i}`;
      const result = PageParser.parse(id, i, r.upright, r.extra, today);
      step('قص الصور');
      const crops = {}, photos = {};
      for (const p of result.passports) { crops[p.id] = await jpegOf(color, p.region, 1400); photos[p.id] = await jpegOf(color, p.photo, 420, 0.9); }
      for (const v of result.visas) crops[v.id] = await jpegOf(color, v.region, 1400);
      for (const s of result.stamps.slice(0, 1)) crops[s.id] = await jpegOf(color, s.region, 900);
      pages.push({ id, fileName: f.name, index: i, result, pageJpeg: await jpegOf(color, null, 1800, 0.8), crops, photos });
      i++;
    }
  }
  const drafts = assemble(pages.map((p) => p.result), existing);
  for (const d of drafts) crossCheck(d.fields, today);
  return { drafts, pages };
}

const ORDER = ['NEW', 'VISA_PENDING', 'VISA_ISSUED', 'ARRIVED', 'WITH_SPONSOR', 'ENDED'];

/** الحفظ (نفس منطق commitBatch بتطبيق الأندرويد). drafts: بعد مراجعة المستخدم. */
export async function commit(store, drafts, pages) {
  const now = Date.now();
  const pageById = Object.fromEntries(pages.map((p) => [p.id, p]));
  const cropOf = Object.assign({}, ...pages.map((p) => p.crops));
  const photoOf = Object.assign({}, ...pages.map((p) => p.photos));
  const owners = {};
  for (const d of drafts) for (const pid of d.pageIds) (owners[pid] ||= []).push(d.key);
  let created = 0, updated = 0, skipped = 0, docs = 0;
  const ids = [];
  for (const d of drafts) {
    if (d.action === 'SKIP') { skipped++; continue; }
    const cur = store.state.data;
    const base = d.action === 'UPDATE' && d.duplicateOf ? cur.workers.find((w) => w.id === d.duplicateOf) : null;
    const v = (k) => (d.fields[k]?.text ?? '').trim();
    const dt = (k) => (isDate(v(k)) ? v(k) : null);
    const hasVisa = !!v('VISA_NO') || !!dt('VISA_EXPIRY');
    const entry = dt('ENTRY_DATE');
    let status = base?.status ?? 'NEW';
    if (status !== 'ENDED') {
      if (entry && ORDER.indexOf(status) < ORDER.indexOf('ARRIVED')) status = 'ARRIVED';
      else if (hasVisa && ORDER.indexOf(status) < ORDER.indexOf('VISA_ISSUED')) status = 'VISA_ISSUED';
    }
    const pick = (n, o) => n || o;
    const photoBytes = d.passportId ? photoOf[d.passportId] : null;
    const photo = photoBytes ? await store.putFile(photoBytes) : null;
    const w0 = base ?? { id: 0, createdAt: now };
    const w = {
      ...w0,
      nameEn: pick(v('FULL_NAME'), w0.nameEn ?? ''), passportNo: pick(v('PASSPORT_NO'), w0.passportNo ?? ''), nationality: pick(v('NATIONALITY'), w0.nationality ?? ''),
      // الشركة تجيب عاملات بس، فالجنس دائماً أنثى. مكان الولادة ومنفذ الدخول ما ينحفظون (يبقى القديم إذا موجود)
      nameAr: pick(v('NAME_AR'), w0.nameAr ?? ''), phone: pick(v('PHONE'), w0.phone ?? ''),
      sex: 'F', birthDate: dt('BIRTH_DATE') ?? w0.birthDate ?? null, birthPlace: w0.birthPlace ?? '',
      passportIssue: dt('PASSPORT_ISSUE') ?? w0.passportIssue ?? null, passportExpiry: dt('PASSPORT_EXPIRY') ?? w0.passportExpiry ?? null,
      entryDate: entry ?? w0.entryDate ?? null, entryExpiry: dt('ENTRY_EXPIRY') ?? w0.entryExpiry ?? null, entryPort: w0.entryPort ?? '', photo: photo ?? w0.photo ?? '', status,
    };
    const wid = await store.saveWorker(w);
    if (base) { updated++; if (photo && base.photo && base.photo !== photo) await store.deleteFile(base.photo); } else created++;
    ids.push(wid);
    const used = new Set();
    const doc = async (type, bytes, findId, number, issue, expiry, title, extracted = '') => {
      if (!bytes || used.has(findId)) return;
      used.add(findId);
      const pg = findId ? pageById[findId.split('/')[0]] ?? pageById[findId.slice(0, findId.lastIndexOf('/'))] : null;
      await store.addDocument({ type, workerId: wid, title, fileName: pg ? `${pg.fileName} — صفحة ${pg.index + 1}` : '', mime: 'image/jpeg', pages: 1, number, issueDate: issue, expiryDate: expiry, extracted, source: 'MRZ', createdAt: now }, bytes);
      docs++;
    };
    const ex = JSON.stringify({ name: w.nameEn, passportNo: w.passportNo, nationality: w.nationality, birthDate: w.birthDate, sex: w.sex });
    await doc('PASSPORT', d.passportId && cropOf[d.passportId], d.passportId, v('PASSPORT_NO'), dt('PASSPORT_ISSUE'), dt('PASSPORT_EXPIRY'), DOC_TYPES.PASSPORT, ex);
    // صورة الفيزا تنحفظ كمستند، بدون رقمها وتواريخها (المكتب ما يحتاجها)
    await doc('VISA', d.visaId && cropOf[d.visaId], d.visaId, '', null, null, DOC_TYPES.VISA);
    await doc('ENTRY_STAMP', d.stampId && cropOf[d.stampId], d.stampId, '', entry, null, DOC_TYPES.ENTRY_STAMP);
    for (const pid of d.pageIds) {
      if (owners[pid]?.length !== 1) continue; // صفحة بيها أكثر من عاملة ما تنربط كاملة بوحدة
      await doc('PAGE', pageById[pid]?.pageJpeg, pid, '', null, null, DOC_TYPES.PAGE);
    }
  }
  return { created, updated, skipped, docs, ids };
}
