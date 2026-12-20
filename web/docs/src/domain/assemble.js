// تجميع الصفحات بعاملات (نقل من BatchAssembler بالكوتلن).
import { FV, OK, CHECK, MISSING, B, passportDob, passportNameTokens, visaNameTokens } from './pagescan.js';
import { isDate } from './dates.js';

const tokens = (s) => String(s).toUpperCase().split(/[^A-Z]+/).filter((t) => t.length >= 2);
export const samePassport = (a, b) => { const x = String(a).toUpperCase().replace(/[^A-Z0-9]/g, ''); const y = String(b).toUpperCase().replace(/[^A-Z0-9]/g, ''); return x.length >= 5 && x === y; };

const src = (given, surname, truncated, printed = false) => ({ given, surname, truncated, printed, get full() { return [...given, ...surname].join(' '); }, get gKey() { return given.join(''); }, get sKey() { return surname.join(''); } });
function agree(a, b) {
  if (a.sKey !== b.sKey || !a.sKey) return false;
  if (a.gKey === b.gKey) return true;
  const [short, long] = a.gKey.length <= b.gKey.length ? [a, b] : [b, a];
  return short.truncated && short.gKey.length >= 6 && long.gKey.startsWith(short.gKey);
}
const maxBy = (arr, f) => { let best, bv = -Infinity; for (const x of arr) { const v = f(x); if (v > bv) { bv = v; best = x; } } return best; };
const sorted = (a) => [...a].sort();

function nameField(p, v) {
  const mrz = p?.mrz?.result;
  const vm = v?.mrz?.result && v.mrz.result.givenNames.trim() ? v.mrz.result : null;
  const printed = p?.surnameViz != null && p?.givenViz != null ? src(tokens(p.givenViz), tokens(p.surnameViz), false, true) : null;
  const others = [];
  if (mrz && mrz.givenNames.trim()) others.push(src(tokens(mrz.givenNames), tokens(mrz.surname), false));
  if (vm) others.push(src(tokens(vm.givenNames), tokens(vm.surname), vm.lines[0] != null && !vm.lines[0].slice(-6).includes('<<')));
  const visaFull = v?.fullNameViz ? tokens(v.fullNameViz) : [];
  const mrzAll = mrz ? [...tokens(mrz.surname), ...tokens(mrz.givenNames)] : [];
  if (printed && printed.sKey) {
    const pk = [...printed.given, ...printed.surname].join('');
    const agreeing = others.filter((o) => agree(printed, o));
    const confirmed = agreeing.length > 0 || (visaFull.length && visaFull.join('') === pk) || (mrzAll.length && mrzAll.join('') === printed.sKey + printed.gKey);
    const display = maxBy([printed, ...agreeing], (s) => s.given.length + s.surname.length);
    if (confirmed) return FV.ok(display.full);
    const alt = others[0]?.full ?? (visaFull.length ? visaFull.join(' ') : null);
    return alt == null ? FV.ok(printed.full) : FV.of(printed.full, CHECK, `السطر السفلي/الفيزا: ${alt}`);
  }
  const scored = others.map((s) => [s, others.filter((o) => o === s || agree(s, o)).length]);
  const top = scored.length ? Math.max(...scored.map((x) => x[1])) : 0;
  if (top >= 2) {
    const ag = scored.filter((x) => x[1] === top).map((x) => x[0]);
    const key = ag.reduce((a, b) => { const ka = [!a.truncated ? 1 : 0, a.gKey.length], kb = [!b.truncated ? 1 : 0, b.gKey.length]; return kb[0] > ka[0] || (kb[0] === ka[0] && kb[1] > ka[1]) ? b : a; });
    return FV.ok(maxBy(ag.filter((s) => s.gKey === key.gKey && s.sKey === key.sKey), (s) => s.given.length + s.surname.length).full);
  }
  if (mrz && !mrz.givenNames.trim() && mrzAll.length) {
    for (const s of others) if ([...s.given, ...s.surname].join('') === mrzAll.join('') || [...s.surname, ...s.given].join('') === mrzAll.join('')) return FV.ok(s.full);
    if (visaFull.length && sorted(visaFull).join() === sorted(mrzAll).join()) return FV.ok(visaFull.join(' '));
    return FV.check(mrzAll.join(' '), 'ترتيب الاسم غير مؤكد');
  }
  if (others[0]) return FV.check(others[0].full, 'تأكد من الاسم');
  return v?.fullNameViz ? FV.check(v.fullNameViz, 'تأكد من الاسم') : FV.missing;
}
const mrzField = (value, ok) => (!value ? FV.missing : ok === true ? FV.ok(value) : FV.check(value, 'رقم التحقق ما تطابق'));

function visaMatches(p, v) {
  const pd = passportDob(p), vd = v.birthDate;
  if (pd && vd && pd !== vd) return 0;
  const pn = p.nationality.text; if (pn && v.nationality && pn !== v.nationality) return 0;
  const vt = visaNameTokens(v); const common = [...passportNameTokens(p)].filter((t) => vt.has(t)).length;
  const pnum = v.mrz?.result.personalNumber?.replaceAll(' ', '');
  const byNumber = pnum != null && p.number.text.length >= 6 && pnum.includes(p.number.text) ? 5 : 0;
  if (pd && vd) return 1 + common + byNumber;
  if (common >= 2) return common;
  return byNumber;
}

/** pages: نتائج PageParser. existing: العاملات الموجودة [{id, passportNo, nationality}]. */
export function assemble(pages, existing) {
  const pByKey = new Map();
  for (const pg of pages) for (const p of pg.passports) {
    const k = p.number.text.length >= 6 ? `${p.number.text}|${p.nationality.text}` : p.id;
    if (!pByKey.has(k)) pByKey.set(k, []); pByKey.get(k).push([pg, p]);
  }
  const accs = [...pByKey.values()].map((list) => {
    const best = maxBy(list, ([, p]) => [p.number, p.birthDate, p.expiry, p.birthPlace, p.issueDate].filter((f) => f.status === OK).length + (p.mrz?.result.score ?? 0))[1];
    return { passport: best, pages: new Set(list.map(([pg]) => pg.id)), visa: null, visaScore: 0, stamps: [] };
  });
  for (const pg of pages) for (const v of pg.visas) {
    const cands = accs.filter((a) => a.passport).map((a) => [a, visaMatches(a.passport, v) + (a.pages.has(pg.id) ? 2 : 0)]).filter((x) => x[1] >= 2);
    const best = maxBy(cands, (x) => x[1]);
    if (best && best[1] > best[0].visaScore) { best[0].visa = v; best[0].visaScore = best[1]; best[0].pages.add(pg.id); }
    else if (!best) accs.push({ passport: null, pages: new Set([pg.id]), visa: v, visaScore: 1, stamps: [] });
  }
  pages.forEach((pg, idx) => {
    if (!pg.stamps.length) return;
    const owners = accs.filter((a) => a.pages.has(pg.id));
    let target = null;
    if (owners.length === 1) target = owners[0];
    else if (owners.length > 1) {
      const s = pg.stamps[0].region;
      target = owners.reduce((best, a) => { const r = a.passport?.region ?? a.visa.region; const d = Math.abs(B.cx(r) - B.cx(s)) + Math.abs(B.cy(r) - B.cy(s)); return !best || d < best[1] ? [a, d] : best; }, null)[0];
    } else if (idx > 0) { const prev = accs.filter((a) => a.pages.has(pages[idx - 1].id)); if (prev.length === 1) { target = prev[0]; target.pages.add(pg.id); } }
    target?.stamps.push(...pg.stamps);
  });
  return accs.map((a, i) => {
    const p = a.passport; const vr = a.visa?.mrz?.result; const f = {}; const notes = [];
    const notMissing = (x) => (x && x.status !== MISSING ? x : null);
    f.FULL_NAME = nameField(p, a.visa);
    f.PASSPORT_NO = p?.number ?? FV.missing;
    f.NATIONALITY = notMissing(p?.nationality) ?? (a.visa?.nationality ? FV.check(a.visa.nationality, 'من الفيزا') : FV.missing);
    f.SEX = notMissing(p?.sex) ?? (vr?.sex ? FV.check(vr.sex, 'من الفيزا') : FV.missing);
    f.BIRTH_DATE = notMissing(p?.birthDate) ?? (vr?.birthDate ? mrzField(vr.birthDate, vr.checks.birth) : FV.missing);
    f.BIRTH_PLACE = p?.birthPlace ?? FV.missing;
    f.PASSPORT_ISSUE = p?.issueDate ?? FV.missing;
    f.PASSPORT_EXPIRY = p?.expiry ?? FV.missing;
    f.VISA_NO = a.visa?.number ?? FV.missing;
    f.VISA_ISSUE = a.visa?.issueDate ?? FV.missing;
    f.VISA_EXPIRY = a.visa?.expiry ?? FV.missing;
    const stamp = a.stamps.reduce((best, s) => (!best || s.score * 10 + s.passes > best.score * 10 + best.passes || (s.score * 10 + s.passes === best.score * 10 + best.passes && s.date > best.date) ? s : best), null);
    const distinctDates = new Set(a.stamps.map((s) => s.date));
    f.ENTRY_DATE = !stamp ? FV.missing : distinctDates.size > 1 ? FV.check(stamp.date, 'أكثر من تاريخ بالأختام') : stamp.score >= 4 || stamp.passes >= 2 ? FV.ok(stamp.date) : FV.check(stamp.date, 'الختم مو واضح');
    f.ENTRY_PORT = stamp?.port ?? FV.missing;
    if (!a.passport) notes.push('لگينا الفيزا بس ما لگينا الجواز مالها');
    if (!a.visa && a.passport) notes.push('ما لگينا فيزا لهذا الجواز');
    const dup = existing.find((w) => samePassport(w.passportNo, f.PASSPORT_NO.text) && (!w.nationality || !f.NATIONALITY.text || w.nationality.toUpperCase() === f.NATIONALITY.text.toUpperCase()));
    if (dup) notes.push('موجودة مسبقاً بالتطبيق');
    return {
      key: a.passport?.id ?? a.visa?.id ?? `d${i}`, fields: f, pageIds: [...a.pages],
      passportId: a.passport?.id ?? null, visaId: a.visa?.id ?? null, stampId: stamp?.id ?? null,
      duplicateOf: dup?.id ?? null, action: dup ? 'SKIP' : 'NEW', notes,
    };
  });
}
export const needsReview = (d) => Object.values(d.fields).filter((f) => f.status !== OK).length;
