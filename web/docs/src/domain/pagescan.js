// قراءة صفحات الجوازات بدون نت — نقل من PageScan.kt (تطبيق الأندرويد) بنفس المنطق.
// المدخل: سطور القراءة الضوئية ومكان كل سطر. المخرج: الجوازات والفيز وأختام الدخول وحالة كل حقل.
import * as Mrz from './mrz.js';
import { ymd, plusYears, plusDays, isDate } from './dates.js';

// ------------------------------------------------------------------ geometry
export const box = (l, t, r, b) => ({ l, t, r, b });
export const B = {
  w: (a) => a.r - a.l, h: (a) => a.b - a.t, cx: (a) => (a.l + a.r) / 2, cy: (a) => (a.t + a.b) / 2,
  union: (a, o) => box(Math.min(a.l, o.l), Math.min(a.t, o.t), Math.max(a.r, o.r), Math.max(a.b, o.b)),
  overlapX: (a, o) => Math.max(0, Math.min(a.r, o.r) - Math.max(a.l, o.l)),
  overlapY: (a, o) => Math.max(0, Math.min(a.b, o.b) - Math.max(a.t, o.t)),
  contains: (a, x, y) => x >= a.l && x <= a.r && y >= a.t && y <= a.b,
  clip: (a, W, H) => box(cl(a.l, W), cl(a.t, H), cl(a.r, W), cl(a.b, H)),
  grow: (a, d) => box(a.l - d, a.t - d, a.r + d, a.b + d),
};
const cl = (v, m) => Math.min(Math.max(v, 0), m);
const unionAll = (bs) => bs.reduce((a, b) => B.union(a, b));
const gapOf = (a, b) => Math.max(0, Math.max(a.l - b.r, b.l - a.r)) + Math.max(0, Math.max(a.t - b.b, b.t - a.b));
const minBy = (arr, f) => { let best, bv = Infinity; for (const x of arr) { const v = f(x); if (v < bv) { bv = v; best = x; } } return best; };
const maxBy = (arr, f) => { let best, bv = -Infinity; for (const x of arr) { const v = f(x); if (v > bv) { bv = v; best = x; } } return best; };
const count = (s, ch) => [...s].filter((c) => c === ch).length;

/** صفحة مقروءة بعد تدويرها مع الساعة بمقدار rotation. */
export function ocrPage(width, height, lines, rotation = 0, scale = 1) {
  return { width, height, lines, rotation, scale };
}
export const uprightW = (p) => Math.trunc((p.rotation % 180 === 0 ? p.width : p.height) * p.scale);
export const uprightH = (p) => Math.trunc((p.rotation % 180 === 0 ? p.height : p.width) * p.scale);
export function toUpright(p, b) {
  const f = (x, y) => (p.rotation === 90 ? [y, p.width - x] : p.rotation === 180 ? [p.width - x, p.height - y] : p.rotation === 270 ? [p.height - y, x] : [x, y]);
  const a = f(b.l, b.t), c = f(b.r, b.b), s = p.scale;
  return box(Math.min(a[0], c[0]) * s, Math.min(a[1], c[1]) * s, Math.max(a[0], c[0]) * s, Math.max(a[1], c[1]) * s);
}
const pageText = (p) => p.lines.map((l) => l.text).join('\n');

// ------------------------------------------------------------------ field values
export const OK = 'OK', CHECK = 'CHECK', MISSING = 'MISSING';
export const FV = {
  missing: Object.freeze({ text: '', status: MISSING, note: '' }),
  ok: (t) => (t == null || !String(t).trim() ? FV.missing : { text: String(t), status: OK, note: '' }),
  check: (t, note = '') => (t == null || !String(t).trim() ? FV.missing : { text: String(t), status: CHECK, note }),
  of: (text, status, note = '') => ({ text, status, note }),
};

export const PFIELDS = [
  ['FULL_NAME', 'الاسم الكامل'], ['PASSPORT_NO', 'رقم الجواز'], ['NATIONALITY', 'الجنسية'], ['SEX', 'الجنس'],
  ['BIRTH_DATE', 'المواليد', true], ['BIRTH_PLACE', 'مكان الولادة'], ['PASSPORT_ISSUE', 'إصدار الجواز', true],
  ['PASSPORT_EXPIRY', 'انتهاء الجواز', true], ['VISA_NO', 'رقم الفيزا'], ['VISA_ISSUE', 'إصدار الفيزا', true],
  ['VISA_EXPIRY', 'انتهاء الفيزا', true], ['ENTRY_DATE', 'تاريخ الدخول', true], ['ENTRY_PORT', 'منفذ الدخول'],
].map(([key, ar, isDate = false]) => ({ key, ar, isDate }));

// ------------------------------------------------------------------ dates
export const VizDates = (() => {
  const months = new Map();
  const put = (m, ...k) => k.forEach((x) => months.set(x, m));
  put(1, 'JAN', 'JANV', 'ENE', 'GEN', 'JANUARY'); put(2, 'FEB', 'FEV', 'FEVR', 'FEBR', 'FEBRUARY'); put(3, 'MAR', 'MARS', 'MRZ', 'MARCH');
  put(4, 'APR', 'AVR', 'ABR', 'APRIL'); put(5, 'MAY', 'MAI', 'MEI', 'MAG'); put(6, 'JUN', 'JUIN', 'JUNE'); put(7, 'JUL', 'JUIL', 'JULY');
  put(8, 'AUG', 'AOU', 'AOUT', 'AGO', 'AGU', 'AGT', 'AUGUST'); put(9, 'SEP', 'SEPT', 'SET'); put(10, 'OCT', 'OKT', 'OUT', 'OTT');
  put(11, 'NOV'); put(12, 'DEC', 'DIC', 'DEZ', 'DES');
  const acc = { 'É': 'E', 'È': 'E', 'Ê': 'E', 'Û': 'U', 'Ü': 'U', 'Ô': 'O', 'Ç': 'C', 'Ä': 'A', 'Ö': 'O', 'Á': 'A', 'Í': 'I', 'Ó': 'O' };
  function normalize(s) {
    let x = String(s).toUpperCase().replace(/[:;]/g, ' ').replace(/[ÉÈÊÛÜÔÇÄÖÁÍÓ]/g, (c) => acc[c]);
    x = x.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x6f0));
    x = x.replace(/(?<![A-Z])[0-9OILS|]{2,}(?![A-Z])/g, (t) => ([...t].filter((c) => c >= '0' && c <= '9').length * 2 >= t.length
      ? [...t].map((c) => (c === 'O' ? '0' : c === 'I' || c === 'L' || c === '|' ? '1' : c === 'S' ? '5' : c)).join('') : t));
    return x;
  }
  const ymdRe = /(?<!\d)((?:19|20)\d{2})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})(?!\d)/g;
  const dmyRe = /(?<!\d)(\d{1,2})\s*[-./]\s*(\d{1,2})\s*[-./]\s*((?:19|20)\d{2}|\d{2})(?!\d)/g;
  const dmySp = /(?<!\d)(\d{1,2})\s+(\d{1,2})\s+((?:19|20)\d{2})(?!\d)/g;
  const dMonY = /(?<!\d)(\d{1,2})\s*([A-Z]{3,12})\.?\s*(?:\/\s*([A-Z]{3,5})\.?)?\s*((?:19|20)\d{2}|\d{2})(?!\d)/g;
  const month = (t) => months.get(t) ?? months.get(t.slice(0, 4)) ?? months.get(t.slice(0, 3));
  function findAll(text) {
    const s = normalize(text); const out = [];
    for (const m of s.matchAll(ymdRe)) out.push([m.index, { day: +m[3], month: +m[2], year: +m[1], twoDigit: false }]);
    for (const m of s.matchAll(dmyRe)) {
      let d = +m[1], mo = +m[2]; if (mo > 12 && d <= 12) [d, mo] = [mo, d];
      out.push([m.index, { day: d, month: mo, year: +m[3], twoDigit: m[3].length === 2 }]);
    }
    for (const m of s.matchAll(dmySp)) out.push([m.index, { day: +m[1], month: +m[2], year: +m[3], twoDigit: false }]);
    for (const m of s.matchAll(dMonY)) {
      const mo = month(m[2]) ?? (m[3] ? month(m[3]) : undefined); if (mo == null) continue;
      out.push([m.index, { day: +m[1], month: mo, year: +m[4], twoDigit: m[4].length === 2 }]);
    }
    const seen = new Set();
    return out.filter(([, r]) => r.month >= 1 && r.month <= 12 && r.day >= 1 && r.day <= 31).sort((a, b) => a[0] - b[0]).map((x) => x[1])
      .filter((r) => { const k = `${r.day}|${r.month}|${r.year}|${r.twoDigit}`; if (seen.has(k)) return false; seen.add(k); return true; });
  }
  function resolve(r, today, pastOnly) {
    const ty = +today.slice(0, 4);
    let y = r.year;
    if (r.twoDigit) { const c = 2000 + r.year; y = pastOnly ? (c <= ty ? c : c - 100) : c >= ty - 30 ? c : c + 100; }
    return ymd(y, r.month, r.day);
  }
  function findAllLoose(text) {
    let joined = normalize(text).replace(/(?<!\d)(\d) (\d)(?!\d)/g, '$1$2');
    joined = joined.replace(/(?<!\d)0(\d{2})(?=\s*[A-Z])/g, '$1');
    // 03-12 2026 (فاصل ناقص بالختم)
    joined = joined.replace(/(?<!\d)(\d{1,2})\s*[-./]\s*(\d{1,2})\s+((?:19|20)\d{2})(?!\d)/g, '$1-$2-$3');
    const seen = new Set();
    return [...findAll(text), ...findAll(joined)].filter((r) => { const k = `${r.day}|${r.month}|${r.year}|${r.twoDigit}`; if (seen.has(k)) return false; seen.add(k); return true; });
  }
  return { normalize, findAll, resolve, findAllLoose, isMonth: (w) => months.has(w) };
})();

// ------------------------------------------------------------------ keywords
const isArabicCh = (c) => c >= '\u0600' && c <= '\u06FF';
export const Keys = (() => {
  function squash(s) {
    return [...VizDates.normalize(s).toLowerCase()].filter((c) => (c >= 'a' && c <= 'z') || isArabicCh(c)).join('')
      .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  }
  const tokens = (s) => VizDates.normalize(s).toLowerCase().split(/[^a-z]+/).filter((t) => t.length >= 3);
  function lev(a, b) {
    const d = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let prev = d[0]; d[0] = i;
      for (let j = 1; j <= b.length; j++) { const tmp = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = tmp; }
    }
    return d[b.length];
  }
  function has(line, words) {
    const sq = squash(line); const tk = tokens(line);
    return words.some((w) => ([...w].some(isArabicCh) ? sq.includes(squash(w))
      : sq.includes(w) || (w.length >= 5 && tk.some((t) => Math.abs(t.length - w.length) <= 1 && lev(t, w) <= 1))));
  }
  function isLabel(line, labels) {
    const s = squash(line);
    return labels.some((lab) => {
      const k = squash(lab);
      if (s.includes(k)) return true;
      if (k.length < 8 || s.length < k.length - 1) return false;
      for (let i = 0; i <= s.length - k.length + 1; i++) {
        const w = s.slice(i, Math.min(s.length, i + k.length));
        if (w.length >= k.length - 1 && lev(w, k) <= 1) return true;
      }
      return false;
    });
  }
  return {
    squash, lev, has, isLabel,
    entry: ['entry', 'entree', 'arrival', 'arrivee', 'admitted', 'دخول', 'وصول', 'قدوم'],
    exit: ['exit', 'departure', 'departed', 'sortie', 'مغادره', 'مغادرة', 'خروج'],
    place: ['airport', 'aeroport', 'border', 'crossing', 'مطار', 'منفذ', 'ميناء'],
    country: ['iraq', 'irak', 'republicofiraq', 'العراق'],
    pobLabel: ['placeofbirth', 'lieudenaissance', 'birthplace', 'lugardenacimiento', 'placeofbrth', 'مكانالولاده', 'محلالولاده'],
    issueLabel: ['dateofissue', 'datedelivrance', 'datededelivrance', 'issuedate', 'dateofissuance', 'dateissued', 'تاريخالاصدار'],
    expiryLabel: ['dateofexpiry', 'expirydate', 'dateexpiration', 'dateofexpiration', 'validuntil', 'تاريخالانتهاء', 'تاريخالنفاذ'],
    surnameLabel: ['surname', 'lastname', 'familyname', 'apellidos'],
    givenLabel: ['givennames', 'givenname', 'prenoms', 'forenames', 'firstname', 'nombres'],
  };
})();

export const PortNames = (() => {
  const ports = [
    [['baghdad', 'بغداد'], 'مطار بغداد الدولي'], [['erbil', 'arbil', 'irbil', 'hewler', 'اربيل'], 'مطار أربيل الدولي'],
    [['basra', 'basrah', 'البصره', 'البصرة'], 'مطار البصرة الدولي'], [['najaf', 'النجف'], 'مطار النجف الأشرف الدولي'],
    [['sulaymaniyah', 'sulaimani', 'sulaimaniya', 'slemani', 'السليمانيه'], 'مطار السليمانية الدولي'], [['mosul', 'الموصل'], 'مطار الموصل الدولي'],
    [['kirkuk', 'كركوك'], 'مطار كركوك'], [['trebil', 'traibil', 'طريبيل'], 'منفذ طريبيل'], [['safwan', 'سفوان'], 'منفذ سفوان'],
    [['zurbatiyah', 'zurbatiya', 'زرباطيه'], 'منفذ زرباطية'], [['mundhiriya', 'munthiriya', 'المنذريه'], 'منفذ المنذرية'],
    [['shalamcheh', 'shalamcha', 'الشلامجه'], 'منفذ الشلامجة'], [['ibrahimkhalil', 'ibrahim', 'ابراهيمالخليل'], 'منفذ إبراهيم الخليل'],
    [['arar', 'عرعر'], 'منفذ عرعر'], [['qaim', 'القائم'], 'منفذ القائم'], [['ummqasr', 'qasr', 'امقصر'], 'ميناء أم قصر'],
    [['mandali', 'مندلي'], 'منفذ مندلي'], [['sheeb', 'الشيب'], 'منفذ الشيب'], [['rabiaa', 'rabia', 'ربيعه'], 'منفذ ربيعة'],
  ];
  const latin = (k) => /^[a-z]+$/.test(k);
  function match(text) {
    const sq = Keys.squash(text);
    const tk = VizDates.normalize(text).toLowerCase().split(/[^a-z]+/).filter((t) => t.length >= 4);
    for (const [keys, name] of ports) for (const k of keys) {
      const ks = Keys.squash(k);
      if (ks.length >= 4 && sq.includes(ks)) return [name, true];
      if (latin(k) && k.length >= 5 && tk.some((t) => Math.abs(t.length - k.length) <= 1 && Keys.lev(t, k) <= 1)) return [name, true];
    }
    if (Keys.has(text, Keys.place)) for (const [keys, name] of ports) for (const k of keys) {
      if (latin(k) && k.length >= 6 && tk.some((t) => t.length >= 4 && t !== k && (k.endsWith(t) || k.startsWith(t)))) return [name, false];
    }
    return null;
  }
  return { match };
})();

// ------------------------------------------------------------------ MRZ with geometry
const isPassportHit = (h) => h.result.format === Mrz.MrzFormat.PASSPORT_TD3;
const hitW = (h) => B.w(h.box);

export const MrzLocator = {
  find(page, today) {
    const mrzish = (n) => n.length >= 12 && (count(n, '<') >= 2 || /^[A-Z0-9<]{9}[0-9<][A-Z<]{3}[0-9OIL]{6}/.test(n));
    const raw = page.lines.map((l) => ({ text: Mrz.normalizeLine(l.text), box: l.box }))
      .filter((c) => mrzish(c.text) && B.w(c.box) >= 2.5 * B.h(c.box))
      .sort((a, b) => B.cy(a.box) - B.cy(b.box) || a.box.l - b.box.l);
    const merged = []; const used = raw.map(() => false);
    for (let i = 0; i < raw.length; i++) {
      if (used[i]) continue;
      let cur = raw[i]; used[i] = true;
      for (;;) {
        const j = raw.findIndex((k, idx) => !used[idx] && B.overlapY(k.box, cur.box) > 0.5 * Math.min(B.h(k.box), B.h(cur.box)) &&
          k.box.l >= cur.box.r - B.h(cur.box) && k.box.l - cur.box.r <= 2 * B.h(cur.box) && cur.text.length + k.text.length <= 45);
        if (j < 0) break;
        used[j] = true; cur = { text: cur.text + raw[j].text, box: B.union(cur.box, raw[j].box) };
      }
      merged.push(cur);
    }
    const hits = []; const taken = new Set();
    for (let i = 0; i < merged.length; i++) {
      const a = merged[i];
      if (taken.has(i) || !a.text || !'PV'.includes(a.text[0])) continue;
      const belowIdx = merged.map((_, k) => k).filter((k) => k !== i && !taken.has(k) && merged[k].box.t > B.cy(a.box) && merged[k].box.t - a.box.b <= 1.6 * B.h(a.box) &&
        B.overlapX(merged[k].box, a.box) >= 0.5 * Math.min(B.w(merged[k].box), B.w(a.box)));
      const below = minBy(belowIdx, (k) => merged[k].box.t);
      if (below == null) continue;
      const b = merged[below];
      const formats = a.text[0] === 'P' ? [Mrz.MrzFormat.PASSPORT_TD3]
        : Math.max(a.text.length, b.text.length) >= 40 ? [Mrz.MrzFormat.VISA_A, Mrz.MrzFormat.VISA_B] : [Mrz.MrzFormat.VISA_B, Mrz.MrzFormat.VISA_A];
      const rs = formats.map((f) => { const len = f === Mrz.MrzFormat.VISA_B ? 36 : 44; return Mrz.parse(a.text.padEnd(len, '<'), b.text.length >= 28 ? b.text.padEnd(len, '<') : b.text, f, today); }).filter(Boolean);
      const r = maxBy(rs, (x) => x.score);
      if (!r || r.score < 2) continue;
      taken.add(i); taken.add(below);
      hits.push({ result: r, box: B.union(a.box, b.box), lineHeight: (B.h(a.box) + B.h(b.box)) / 2 });
    }
    for (let k = 0; k < merged.length; k++) {
      if (taken.has(k)) continue;
      const c = merged[k];
      if (c.text.length < 34 || c.text.length > 46) continue;
      const fmt = c.text.length >= 42 ? Mrz.MrzFormat.PASSPORT_TD3 : Mrz.MrzFormat.VISA_B;
      const r = Mrz.parse('<'.repeat(44), c.text.padEnd(44, '<'), fmt, today);
      if (!r || !r.valid || (fmt === Mrz.MrzFormat.PASSPORT_TD3 && r.checks.composite !== true)) continue;
      r.documentCode = fmt === Mrz.MrzFormat.PASSPORT_TD3 ? 'P' : 'V';
      hits.push({ result: r, box: box(c.box.l, c.box.t - 1.35 * B.h(c.box), c.box.r, c.box.b), lineHeight: B.h(c.box) });
    }
    for (let k = 0; k < merged.length; k++) {
      const c = merged[k];
      if (taken.has(k) || !c.text.startsWith('V') || count(c.text, '<') < 3 || c.text.length < 20) continue;
      if (hits.some((h) => B.overlapY(h.box, c.box) > 0 && B.overlapX(h.box, c.box) > 0)) continue;
      const len = c.text.length > 38 ? 44 : 36;
      const r = Mrz.parse(c.text.padEnd(len, '<'), '<'.repeat(len), len === 36 ? Mrz.MrzFormat.VISA_B : Mrz.MrzFormat.VISA_A, today);
      if (!r || !r.surname.trim()) continue;
      hits.push({ result: r, box: box(c.box.l, c.box.t, c.box.r, c.box.b + 1.35 * B.h(c.box)), lineHeight: B.h(c.box) });
    }
    return hits;
  },
};

// ------------------------------------------------------------------ printed zone (VIZ)
export const Viz = (() => {
  const passportNoLabel = ['passportno', 'passportnumber', 'npasseport', 'nodepasseport', 'noofpassport', 'documentno', 'رقمالجواز'];
  const nationalityLabel = ['nationality', 'nationalite', 'nasyonalidad', 'الجنسيه'];
  const countryCodeLabel = ['countrycode', 'codedupays', 'issuingstate', 'codeofissuingstate'];
  const birthDateLabel = ['dateofbirth', 'datedenaissance', 'birthdate', 'fechadenacimiento', 'tanggallahir', 'تاريخالولاده', 'تاريخالميلاد'];
  const sexLabel = ['sex', 'gender', 'kasarian', 'jeniskelamin', 'الجنس'];
  const visaNoLabel = ['visano', 'visanumber', 'رقمالسمه', 'رقمالفيزا'];
  const fullNameLabel = ['fullname', 'nameofholder', 'الاسمالكامل'];
  const passportOnly = {
    surname: Keys.surnameLabel, given: Keys.givenLabel, number: passportNoLabel, dob: birthDateLabel, pob: Keys.pobLabel, sex: sexLabel,
    authority: ['authority', 'autorite'], code: countryCodeLabel, previous: ['previouspassport'], signature: ['holderssignature', 'signaturedutitulaire'],
  };
  const visaOnly = {
    type: ['visatype'], stay: ['durationofstay'], entries: ['noofentries', 'numberofentries', 'entries'], requester: ['requester'],
    fullname: fullNameLabel, issuing: ['issuingauthority'],
  };
  const shared = { nat: nationalityLabel, issue: Keys.issueLabel, expiry: Keys.expiryLabel };
  const allLabels = [...new Set([...Object.values(passportOnly), ...Object.values(visaOnly), ...Object.values(shared)].flat().map(Keys.squash))];
  const isAnyLabel = (text) => { const s = Keys.squash(text); return allLabels.some((l) => s.includes(l)); };
  const kinds = (text, map) => { const s = Keys.squash(text); return Object.keys(map).filter((k) => map[k].some((l) => s.includes(Keys.squash(l)))); };

  function clusters(page) {
    const labels = page.lines.filter((l) => B.w(l.box) >= B.h(l.box) && isAnyLabel(l.text));
    if (labels.length < 2) return [];
    const hMed = labels.map((l) => B.h(l.box)).sort((a, b) => a - b)[Math.floor(labels.length / 2)];
    const group = labels.map((_, i) => i);
    const find = (i) => { let x = i; while (group[x] !== x) x = group[x]; return x; };
    for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) if (gapOf(labels[i].box, labels[j].box) <= 5 * hMed) group[find(i)] = find(j);
    const groups = new Map();
    labels.forEach((l, i) => { const g = find(i); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(l); });
    const out = [];
    for (const ls of groups.values()) {
      const p = new Set(ls.flatMap((l) => kinds(l.text, passportOnly)));
      const v = new Set(ls.flatMap((l) => kinds(l.text, visaOnly)));
      if (ls.some((l) => Keys.squash(l.text).startsWith('visa'))) v.add('visa');
      const bx = unionAll(ls.map((l) => l.box));
      if (v.size >= 2) out.push({ kind: 'VISA', labels: ls, box: bx });
      else if (p.size >= 3) out.push({ kind: 'PASSPORT', labels: ls, box: bx });
    }
    return out;
  }

  function visaAnchors(page, labelClusters, passportRegions) {
    const out = [...labelClusters];
    const outside = (l) => passportRegions.every((r) => !B.contains(r, B.cx(l.box), B.cy(l.box)));
    const nums = page.lines.filter((l) => B.w(l.box) > B.h(l.box) && visaNumber(l.text) != null && outside(l));
    const stampy = page.lines.filter((l) => Keys.has(l.text, Keys.entry) || Keys.has(l.text, Keys.exit) || Keys.has(l.text, Keys.place) || PortNames.match(l.text) != null);
    const nearStamp = (o) => stampy.includes(o) || stampy.some((st) => gapOf(o.box, st.box) <= 4 * Math.max(1, Math.min(B.h(st.box), B.h(o.box))));
    for (const n of nums) {
      const h = B.h(n.box);
      const near = page.lines.filter((o) => o !== n && B.w(o.box) > B.h(o.box) && outside(o) && !nearStamp(o) &&
        Math.max(0, Math.max(o.box.l - n.box.r, n.box.l - o.box.r)) <= 14 * h && Math.max(0, Math.max(o.box.t - n.box.b, n.box.t - o.box.b)) <= 12 * h);
      const sq = near.map((o) => Keys.squash(o.text));
      let signals = 0;
      if (sq.some((s) => s === 'visa' || s.startsWith('visa') || s.endsWith('visa'))) signals++;
      if (sq.some((s) => s.includes('iraq') || s.includes('العراق'))) signals++;
      if (sq.some((s) => s.includes('ordinary') || s.includes('single') || s.includes('multiple') || s.includes('tourist'))) signals++;
      if (near.filter((o) => VizDates.findAll(o.text).length).length >= 2) signals++;
      if (near.some((o) => isAnyLabel(o.text))) signals++;
      if (signals < 2) continue;
      const parts = [...near.filter((o) => isAnyLabel(o.text) || VizDates.findAll(o.text).length || ((s) => s.includes('visa') || s.includes('iraq') || s.includes('ordinary') || s.includes('single'))(Keys.squash(o.text))), n];
      const bx = unionAll(parts.map((p) => p.box));
      const ex = out.findIndex((c) => c.kind === 'VISA' && B.overlapX(c.box, bx) > 0 && B.overlapY(c.box, bx) > 0);
      if (ex >= 0) out[ex] = { ...out[ex], box: B.union(out[ex].box, bx), labels: [...out[ex].labels, ...parts] };
      else if (!out.some((c) => c.kind === 'VISA' && B.contains(c.box, B.cx(n.box), B.cy(n.box)))) out.push({ kind: 'VISA', labels: parts, box: bx });
    }
    return out.filter((c) => c.kind === 'VISA');
  }

  const ch = (c) => B.h(c.box);
  const passportRegion = (c) => box(c.box.l - 0.9 * ch(c), c.box.t - 0.45 * ch(c), c.box.r + 0.25 * ch(c), c.box.b + 0.5 * ch(c));
  const photoBox = (c) => box(c.box.l - 0.85 * ch(c), c.box.t + 0.1 * ch(c), c.box.l - 0.08 * ch(c), c.box.b + 0.1 * ch(c));
  const visaRegion = (c) => box(c.box.l - 0.45 * B.w(c.box), c.box.t - 0.15 * ch(c), c.box.r + 0.05 * B.w(c.box), c.box.b + 0.45 * ch(c));

  const demonyms = {
    NIGERIAN: 'NGA', NIGERIA: 'NGA', FILIPINO: 'PHL', FILIPINA: 'PHL', PHILIPPINES: 'PHL', KENYAN: 'KEN', KENYA: 'KEN', ETHIOPIAN: 'ETH', ETHIOPIA: 'ETH',
    SRILANKAN: 'LKA', SRILANKA: 'LKA', INDONESIAN: 'IDN', INDONESIA: 'IDN', BANGLADESHI: 'BGD', BANGLADESH: 'BGD', UGANDAN: 'UGA', UGANDA: 'UGA',
    GHANAIAN: 'GHA', GHANA: 'GHA', INDIAN: 'IND', NEPALI: 'NPL', NEPALESE: 'NPL', PAKISTANI: 'PAK', SIERRALEONEAN: 'SLE', TANZANIAN: 'TZA', MALAGASY: 'MDG',
    VIETNAMESE: 'VNM', MYANMAR: 'MMR', BURMESE: 'MMR', CAMEROONIAN: 'CMR', RWANDAN: 'RWA', BURUNDIAN: 'BDI', ZIMBABWEAN: 'ZWE', MALAWIAN: 'MWI', ZAMBIAN: 'ZMB',
    LIBERIAN: 'LBR', IVORIAN: 'CIV', TOGOLESE: 'TGO', BENINESE: 'BEN', SENEGALESE: 'SEN', MALIAN: 'MLI', ERITREAN: 'ERI', SOMALI: 'SOM', SUDANESE: 'SDN',
    EGYPTIAN: 'EGY', SYRIAN: 'SYR', JORDANIAN: 'JOR', LEBANESE: 'LBN', IRAQI: 'IRQ', TURKISH: 'TUR', IRANIAN: 'IRN', THAI: 'THA', CAMBODIAN: 'KHM', LAO: 'LAO',
    CHINESE: 'CHN', UZBEK: 'UZB', MOROCCAN: 'MAR', TUNISIAN: 'TUN', GERMAN: 'D', BRITISH: 'GBR', AMERICAN: 'USA',
  };
  const codes = new Set(Object.values(demonyms));
  const isCountryCode = (c) => codes.has(c) || Mrz.nationalityArabic(c) !== c;
  function nationalityCode(text) {
    const t = [...VizDates.normalize(text)].filter((c) => (c >= 'A' && c <= 'Z') || c === ' ').join('').trim();
    if (!t) return null;
    const sq = t.replaceAll(' ', '');
    if (demonyms[sq]) return demonyms[sq];
    for (const [k, v] of Object.entries(demonyms)) if (k.length >= 6 && Math.abs(sq.length - k.length) <= 1 && Keys.lev(sq, k) <= 1) return v;
    const first = t.split(' ')[0];
    if (first.length === 3 && isCountryCode(first)) return first;
    for (const w of t.split(' ')) if (demonyms[w]) return demonyms[w];
    return null;
  }
  function sexOf(text) {
    const t = VizDates.normalize(text).trim();
    if (t.includes('أنثى') || t.includes('انثى')) return 'F';
    if (t.includes('ذكر')) return 'M';
    const first = t.split(/[\s/]+/)[0] || '';
    if (['F', 'FEMALE', 'FEMME', 'FEMININ'].includes(first)) return 'F';
    if (['M', 'MALE', 'MASCULIN'].includes(first)) return 'M';
    return null;
  }
  function visaNumber(text) { const n = Mrz.normalizeLine(text); return /^[A-Z]{1,3}[0-9]{6,9}$/.test(n) && !VizDates.findAll(text).length ? n : null; }
  return {
    passportNoLabel, nationalityLabel, countryCodeLabel, birthDateLabel, sexLabel, visaNoLabel, fullNameLabel,
    isAnyLabel, clusters, visaAnchors, passportRegion, photoBox, visaRegion, isCountryCode, nationalityCode, sexOf, visaNumber,
  };
})();

// ------------------------------------------------------------------ page parsing
const nameTokens = (xs) => new Set(xs.filter(Boolean).flatMap((s) => s.toUpperCase().split(/[^A-Z]+/)).filter((t) => t.length >= 2));
export const passportNameTokens = (p) => nameTokens([p.surnameViz, p.givenViz, p.mrz?.result.surname, p.mrz?.result.givenNames]);
export const visaNameTokens = (v) => nameTokens([v.fullNameViz, v.mrz?.result.surname, v.mrz?.result.givenNames]);
export const passportDob = (p) => (isDate(p.birthDate.text) ? p.birthDate.text : null);

const looksLabel = (l) => Viz.isAnyLabel(l.text) || (l.text.includes('/') && /\p{Ll}/u.test(l.text));
const cleanName = (s) => VizDates.normalize(s).replace(/[^A-Z' -]/g, ' ').replace(/\s+/g, ' ').trim();

function valueBelow(label, pool, accept) {
  const h = B.h(label.box);
  // القيمة ما تكون تحت عنوان ثاني بنفس العمود
  const stops = pool.filter((o) => o !== label && looksLabel(o) && o.box.t >= label.box.t + 0.9 * h && B.overlapX(o.box, label.box) > 0.3 * Math.min(B.w(o.box), B.w(label.box))).map((o) => o.box.t);
  const stop = stops.length ? Math.min(...stops) : Infinity;
  const c = pool.filter((v) => v !== label && v.box.t >= label.box.t + 0.5 * h && v.box.t <= label.box.b + 2.6 * h && v.box.t < stop &&
    B.overlapX(v.box, label.box) > 0 && v.box.l < label.box.r && accept(v));
  c.sort((a, b) => (a.box.t - label.box.b) - (b.box.t - label.box.b) || B.overlapX(b.box, label.box) - B.overlapX(a.box, label.box));
  return c[0] ?? null;
}
function valueRight(label, pool, accept) {
  const h = B.h(label.box);
  return minBy(pool.filter((v) => v !== label && B.overlapY(v.box, label.box) >= 0.5 * Math.min(B.h(v.box), h) && v.box.l >= label.box.r - 0.5 * h && v.box.l - label.box.r <= 8 * h && accept(v)), (v) => v.box.l) ?? null;
}
function labelValue(pool, labels, accept) {
  for (const lab of pool.filter((l) => Keys.isLabel(l.text, labels))) {
    const ci = lab.text.indexOf(':');
    const after = ci >= 0 ? lab.text.slice(ci + 1).trim() : '';
    if (after.length >= 1) { const v = { text: after, box: lab.box }; if (accept(v)) return [lab, v]; }
    const b = valueBelow(lab, pool, (x) => !looksLabel(x) && accept(x)); if (b) return [lab, b];
    const r = valueRight(lab, pool, (x) => !looksLabel(x) && accept(x)); if (r) return [lab, r];
  }
  return null;
}
function merged(viz, mrz, mrzOk, show = (x) => x) {
  const has = (x) => x != null && String(x).trim() !== '';
  if (has(viz) && has(mrz) && viz === mrz) return FV.ok(viz);
  if (has(viz) && has(mrz) && mrzOk) return FV.of(viz, CHECK, `السطر السفلي يگول: ${show(mrz)}`);
  if (has(viz)) return FV.ok(viz);
  if (has(mrz) && mrzOk) return FV.of(mrz, OK, 'من السطر السفلي');
  if (has(mrz)) return FV.check(mrz, 'من السطر السفلي وما متأكد');
  return FV.missing;
}
/** قراءة ضعيفة الوضوح (القارئ يعطي نسبة ثقة): الحقل اللي ما يتأكد من السطر السفلي يتعلّم للمراجعة. */
const WEAK = 70;
const weak = (line) => typeof line?.conf === 'number' && line.conf < WEAK;
const soft = (fv, line, confirmed) => (fv.status === OK && !fv.note && !confirmed && weak(line) ? { ...fv, status: CHECK, note: 'القراءة مو واضحة، تأكد منها' } : fv);

function passportNumber(text) {
  const parts = text.replace(/\s+/g, ' ').split(' ');
  const best = maxBy(parts, (t) => [...t].filter((c) => c >= '0' && c <= '9').length) ?? '';
  const toks = Mrz.normalizeLine(best);
  if (toks.length < 6 || toks.length > 10 || [...toks].filter((c) => c >= '0' && c <= '9').length < 5) return null;
  const head = /^[A-Z]*/.exec(toks)[0].slice(0, 2);
  const tail = [...toks.slice(head.length)].map((c) => ({ O: '0', Q: '0', D: '0', I: '1', L: '1', S: '5', Z: '2' })[c] ?? c).join('');
  return head + tail;
}

const photoBoxM = (m) => { const w = B.w(m.box), t = m.box.t, l = m.box.l; return box(l - 0.01 * w, t - 0.47 * w, l + 0.27 * w, t - 0.09 * w); };
const passportRegionM = (m) => box(m.box.l - 0.04 * hitW(m), m.box.b - 0.74 * hitW(m), m.box.r + 0.05 * hitW(m), m.box.b + 0.05 * hitW(m));
const visaRegionM = (m) => (m.result.format === Mrz.MrzFormat.VISA_B
  ? box(m.box.l - 0.05 * hitW(m), m.box.t - 0.68 * hitW(m), m.box.r + 0.17 * hitW(m), m.box.b + 0.10 * hitW(m))
  : box(m.box.l - 0.05 * hitW(m), m.box.t - 0.75 * hitW(m), m.box.r + 0.06 * hitW(m), m.box.b + 0.08 * hitW(m)));

function passport(id, c, m, page, today, W, H) {
  const region = B.clip(m && c ? B.union(passportRegionM(m), c.box) : m ? passportRegionM(m) : Viz.passportRegion(c), W, H);
  const pool = page.lines.filter((l) => B.contains(region, B.cx(l.box), B.cy(l.box)) && (!m || l.box.b <= m.box.t + 0.3 * m.lineHeight));
  const L = (labels, accept) => labelValue(pool, labels, accept);
  const r = m?.result;
  const surname = ((x) => x && cleanName(x[1].text))(L(Keys.surnameLabel, (v) => cleanName(v.text).length >= 2)) || null;
  const given = ((x) => x && cleanName(x[1].text))(L(Keys.givenLabel, (v) => cleanName(v.text).length >= 2)) || null;
  const numV = L(Viz.passportNoLabel, (v) => passportNumber(v.text) != null);
  const number = soft(merged(numV && passportNumber(numV[1].text), r?.documentNumber || null, r?.checks.number === true), numV?.[1], r?.documentNumber && numV && passportNumber(numV[1].text) === r.documentNumber);
  let natViz = ((x) => x && Viz.nationalityCode(x[1].text))(L(Viz.nationalityLabel, (v) => Viz.nationalityCode(v.text) != null));
  if (!natViz) {
    const cc = L(Viz.countryCodeLabel, (v) => { const t = Mrz.normalizeLine(v.text).slice(0, 3); return /^[A-Z]{3}$/.test(t) && Viz.isCountryCode(t); });
    natViz = cc ? Mrz.normalizeLine(cc[1].text).slice(0, 3) : null;
  }
  const nationality = merged(natViz, r?.nationality?.length === 3 ? r.nationality : null, r != null && r.score >= 3);
  const dates = (l, past) => VizDates.findAll(l.text).map((x) => VizDates.resolve(x, today, past)).filter(Boolean);
  const y12 = plusYears(today, -12), y90 = plusYears(today, -90), y15 = plusYears(today, -15);
  const dobV = L(Viz.birthDateLabel, (v) => dates(v, true).some((d) => d < y12 && d > y90));
  const dobViz = dobV ? dates(dobV[1], true).find((d) => d < y12) : null;
  const birthDate = soft(merged(dobViz, r?.birthDate ?? null, r?.checks.birth === true), dobV?.[1], dobViz && dobViz === r?.birthDate);
  const expV = L(Keys.expiryLabel, (v) => dates(v, false).some((d) => d > y15));
  const expViz = expV ? dates(expV[1], false).find((d) => d > y15) : null;
  const expiry = soft(merged(expViz, r?.expiryDate ?? null, r?.checks.expiry === true), expV?.[1], expViz && expViz === r?.expiryDate);
  const expDate = isDate(expiry.text) ? expiry.text : null;

  let sexViz = ((x) => x && Viz.sexOf(x[1].text))(L(Viz.sexLabel, (v) => Viz.sexOf(v.text) != null)) || null;
  if (!sexViz) {
    for (const lab of pool.filter((l) => Keys.isLabel(l.text, Viz.sexLabel))) {
      const lh = B.h(lab.box);
      const v = pool.find((x) => x !== lab && x.box.t >= lab.box.t + 0.5 * lh && x.box.t <= lab.box.b + 2.6 * lh && Math.abs(x.box.l - lab.box.l) <= 1.5 * lh && !looksLabel(x));
      if (!v) continue;
      const t = cleanName(v.text);
      if (t.length >= 4 && 'MF'.includes(t[0]) && v.box.r > lab.box.r + 2 * lh) { sexViz = t[0]; break; }
    }
  }
  const sex = merged(sexViz, r?.sex ?? null, r != null && r.score >= 3, (x) => (x === 'F' ? 'أنثى' : x === 'M' ? 'ذكر' : x));

  let pob = FV.missing;
  const monthOnly = (t) => cleanName(t).split(' ').filter(Boolean).every((w) => VizDates.isMonth(w) || w.length <= 1);
  const pv = L(Keys.pobLabel, (v) => VizDates.findAll(v.text).length === 0 && [...cleanName(v.text)].filter((c) => /[A-Z]/.test(c)).length >= 2 && !monthOnly(v.text));
  if (pv) {
    const [lab, v] = pv;
    let value = cleanName(v.text).replaceAll("'", ''); let status = OK;
    const tokens = value.split(' ');
    const sx = sex.text[0];
    const sq = Keys.squash(lab.text); const pIdx = sq.indexOf('place');
    const labelHasSex = sq.includes('sex') && sq.indexOf('sex') < (pIdx < 0 ? Infinity : pIdx);
    if (tokens.length > 1 && tokens[0].length === 1 && 'MFX'.includes(tokens[0])) value = tokens.slice(1).join(' ');
    else if (tokens.length === 1 && value.length >= 4 && sx && value[0] === sx && (labelHasSex || v.box.l < lab.box.l - 1.5 * B.h(lab.box))) { value = value.slice(1); status = CHECK; }
    if (value.length >= 2) pob = soft(FV.of(value, status, status === CHECK ? 'انفصل عن حرف الجنس تلقائياً' : ''), v, false);
  }

  const dob = isDate(birthDate.text) ? birthDate.text : null;
  const plausibleIssue = (d) => {
    if (d > today || d === dob) return false;
    if (!expDate) return true;
    return d < expDate && d >= plusYears(expDate, -11) && d <= plusYears(expDate, -3);
  };
  let issue = FV.missing;
  const labeled = L(Keys.issueLabel, (v) => dates(v, true).some(plausibleIssue));
  if (labeled) issue = soft(FV.ok(dates(labeled[1], true).find(plausibleIssue)), labeled[1], false);
  else {
    const cands = [...new Set(pool.flatMap((l) => dates(l, true)).filter((d) => plausibleIssue(d) && d !== expDate))];
    if (cands.length === 1) issue = FV.check(cands[0], 'انقرا بدون العنوان');
  }
  const photo = B.clip(m ? photoBoxM(m) : Viz.photoBox(c), W, H);
  return { id, mrz: m ?? null, region, photo, surnameViz: surname, givenViz: given, number, nationality, birthDate, sex, expiry, birthPlace: pob, issueDate: issue };
}

function visa(id, c, m, page, today, W, H) {
  const region = B.clip(m && c ? B.union(visaRegionM(m), c.box) : m ? visaRegionM(m) : Viz.visaRegion(c), W, H);
  const pool = page.lines.filter((l) => B.contains(region, B.cx(l.box), B.cy(l.box)) && (!m || l.box.b <= m.box.t + 0.3 * m.lineHeight));
  const L = (labels, accept) => labelValue(pool, labels, accept);
  const r = m && (m.result.birthDate != null || m.result.documentNumber) ? m.result : null;
  let numViz = ((x) => x && Viz.visaNumber(x[1].text))(L(Viz.visaNoLabel, (v) => Viz.visaNumber(v.text) != null)) || null;
  if (!numViz) for (const l of [...pool].sort((a, b) => a.box.t - b.box.t)) { const n = Viz.visaNumber(l.text); if (n && !looksLabel(l)) { numViz = n; break; } }
  const number = merged(numViz, r?.documentNumber || null, r?.checks.number === true);
  const dates = pool.flatMap((l) => VizDates.findAll(l.text).map((x) => VizDates.resolve(x, today, false)).filter(Boolean).map((d) => ({ line: l, date: d })));
  const resolveFirst = (v) => VizDates.findAll(v.text).map((x) => VizDates.resolve(x, today, false)).find(Boolean) ?? null;
  const expLab = L(Keys.expiryLabel, (v) => resolveFirst(v) != null);
  let expViz = expLab ? resolveFirst(expLab[1]) : null;
  if (!expViz) { const ds = [...new Set(dates.map((d) => d.date))].sort(); if (ds.length >= 2) expViz = ds[ds.length - 1]; }
  let expiry = merged(expViz, r?.expiryDate ?? null, r?.checks.expiry === true);
  if (expiry.status === OK && !expLab && !r) expiry = { ...expiry, status: CHECK, note: 'انقرا بدون العنوان' };
  const exp = isDate(expiry.text) ? expiry.text : null;
  const expLine = dates.find((d) => d.date === exp)?.line;
  const dob = r?.birthDate ?? null;
  const cands = dates.filter((d) => exp && d.date < exp && d.date >= plusYears(exp, -6) && d.date !== dob && d.date <= today);
  let issue = FV.missing;
  let byLabel = null;
  for (const lab of pool.filter((l) => Keys.isLabel(l.text, Keys.issueLabel))) {
    const x = minBy(cands.filter((d) => d.line.box.t >= lab.box.t && d.line.box.t <= lab.box.b + 2.6 * B.h(lab.box) && B.overlapX(d.line.box, lab.box) > 0), (d) => d.line.box.t);
    if (x) { byLabel = x; break; }
  }
  if (byLabel) issue = soft(FV.ok(byLabel.date), byLabel.line, false);
  else {
    const distinct = [...new Set(cands.map((d) => d.date))];
    if (distinct.length === 1) {
      const cc = cands[0];
      const structural = expLine && cc.line.box.b <= expLine.box.t + 0.3 * B.h(expLine.box) && expLine.box.t - cc.line.box.b <= 3 * B.h(expLine.box) &&
        B.overlapX(cc.line.box, expLine.box) > 0.4 * Math.min(B.w(cc.line.box), B.w(expLine.box));
      issue = structural ? FV.ok(cc.date) : FV.check(cc.date, 'انقرا بدون العنوان');
    } else if (distinct.length > 1) issue = FV.check(distinct.sort()[distinct.length - 1], 'أكثر من تاريخ بالفيزا');
  }
  let fullName = ((x) => x && cleanName(x[1].text))(L(Viz.fullNameLabel, (v) => cleanName(v.text).split(' ').filter((t) => t.length >= 2).length >= 2)) || null;
  if (!fullName && m) {
    const mr = m.result;
    fullName = pool.map((l) => cleanName(l.text)).find((n) => {
      const toks = n.split(' ').filter((t) => t.length >= 2);
      return toks.length >= 2 && toks.some((t) => mr.surname.split(' ').includes(t) || mr.givenNames.split(' ').includes(t));
    }) ?? null;
  }
  const nat = ((x) => x && Viz.nationalityCode(x[1].text))(L(Viz.nationalityLabel, (v) => Viz.nationalityCode(v.text) != null)) || (m?.result.nationality?.length === 3 ? m.result.nationality : '');
  return { id, mrz: m ?? null, region, number, issueDate: issue, expiry, fullNameViz: fullName, nationality: nat, birthDate: dob };
}

function stamps(id, passes, blocked, visas, passports, today) {
  const dobs = new Set([...visas.map((v) => v.birthDate), ...passports.map(passportDob)].filter(Boolean));
  const vi = visas.map((v) => v.issueDate.text).filter(isDate).sort();
  const ve = visas.map((v) => v.expiry.text).filter(isDate).sort();
  const visaIssue = vi[0] ?? null, visaExp = ve[ve.length - 1] ?? null;
  const plausible = (d) => {
    if (dobs.has(d) || d > plusDays(today, 1)) return false;
    if (visaIssue && d < plusDays(visaIssue, -1)) return false;
    if (visaExp && d > plusDays(visaExp, 1)) return false;
    return d >= plusYears(today, -3);
  };
  const found = [];
  for (const p of passes) {
    const lines = p.lines.filter((l) => { const u = toUpright(p, l.box); return blocked.every((b) => !B.contains(b, B.cx(u), B.cy(u))); });
    for (const dl of lines) {
      const ds = VizDates.findAllLoose(dl.text).map((x) => VizDates.resolve(x, today, true)).filter(Boolean).filter(plausible);
      if (!ds.length) continue;
      const h = Math.max(Math.min(B.h(dl.box), B.w(dl.box)), 8);
      const all = [...lines.filter((o) => o !== dl && gapOf(o.box, dl.box) <= 4 * h), dl];
      if (all.some((l) => Keys.has(l.text, Keys.exit)) && !all.some((l) => Keys.has(l.text, Keys.entry))) continue;
      let score = 0;
      if (all.some((l) => Keys.has(l.text, Keys.entry))) score += 3;
      if (all.some((l) => Keys.has(l.text, Keys.place) || PortNames.match(l.text) != null)) score += 2;
      if (all.some((l) => Keys.has(l.text, Keys.country))) score += 1;
      if (score < 2) continue;
      const pm = maxBy(all.map((l) => PortNames.match(l.text)).filter(Boolean), (x) => (x[1] ? 1 : 0));
      let port;
      if (pm && pm[1]) port = FV.ok(pm[0]);
      else if (pm) port = FV.check(pm[0], 'اسم المنفذ مقروء جزئياً');
      else { const pl = all.find((l) => Keys.has(l.text, Keys.place)); port = pl ? FV.check(VizDates.normalize(pl.text).trim(), 'اسم المنفذ ما انعرف') : FV.missing; }
      const bx = B.grow(unionAll(all.map((l) => toUpright(p, l.box))), 1.5 * h);
      for (const d of ds) found.push({ date: d, port, region: bx, score });
    }
  }
  if (!found.length) return [];
  const byDate = new Map();
  for (const f of found) { if (!byDate.has(f.date)) byDate.set(f.date, []); byDate.get(f.date).push(f); }
  return [...byDate.entries()].map(([d, list]) => {
    const best = maxBy(list, (x) => x.score + (x.port.status === OK ? 1 : 0));
    const port = list.find((x) => x.port.status === OK)?.port ?? best.port;
    return { id: `${id}/S${d}`, date: d, port, region: best.region, score: best.score, passes: list.length };
  }).sort((a, b) => (b.score * 10 + b.passes) - (a.score * 10 + a.passes) || (b.date > a.date ? 1 : b.date < a.date ? -1 : 0));
}

export const PageParser = {
  photoBox: photoBoxM,
  bestOrientation(passes, today) {
    const scored = passes.map((p) => [p.rotation, MrzLocator.find(p, today).reduce((s, h) => s + h.result.score + 1, 0)]).filter((x) => x[1] > 0);
    const best = maxBy(scored, (x) => x[1]);
    return best ? best[0] : null;
  },
  rebase(passes, r) {
    const main = passes.find((p) => p.rotation === r);
    const all = passes.map((q) => ({ ...q, rotation: (q.rotation - r + 360) % 360, scale: q.scale / main.scale }));
    return [all.find((p) => p.rotation === 0), all.filter((p) => p.rotation !== 0)];
  },
  parsePasses(id, index, passes, today) {
    const zero = passes.find((p) => p.rotation === 0);
    const r = MrzLocator.find(zero, today).length ? 0 : this.bestOrientation(passes, today) ?? 0;
    const [main, extra] = this.rebase(passes, r);
    return this.parse(id, index, main, extra, today);
  },
  parse(id, index, page, extra = [], today) {
    const W = uprightW(page), H = uprightH(page);
    const hits = MrzLocator.find(page, today);
    const clusters = Viz.clusters(page);
    const usedMrz = new Set();
    const passports = [];
    for (const c of clusters.filter((x) => x.kind === 'PASSPORT')) {
      const m = minBy(hits.filter((h) => isPassportHit(h) && !usedMrz.has(h) && B.overlapX(h.box, c.box) > 0 && h.box.t >= c.box.t && h.box.t - c.box.b <= 0.6 * hitW(h)), (h) => h.box.t - c.box.b);
      if (m) usedMrz.add(m);
      passports.push(passport(`${id}/P${passports.length}`, c, m, page, today, W, H));
    }
    for (const m of hits.filter((h) => isPassportHit(h) && !usedMrz.has(h))) passports.push(passport(`${id}/P${passports.length}`, null, m, page, today, W, H));
    const visas = [];
    const visaClusters = Viz.visaAnchors(page, clusters.filter((x) => x.kind === 'VISA'), passports.map((p) => p.region));
    for (const c of visaClusters) {
      const m = minBy(hits.filter((h) => !isPassportHit(h) && !usedMrz.has(h) && B.overlapX(h.box, c.box) > 0 && h.box.t >= c.box.t - B.h(c.box) && h.box.t - c.box.b <= 0.6 * hitW(h)), (h) => h.box.t - c.box.b);
      if (m) usedMrz.add(m);
      visas.push(visa(`${id}/V${visas.length}`, c, m, page, today, W, H));
    }
    for (const m of hits.filter((h) => !isPassportHit(h) && !usedMrz.has(h))) visas.push(visa(`${id}/V${visas.length}`, null, m, page, today, W, H));
    const blocked = [...passports.map((p) => p.region), ...visas.map((v) => v.region)];
    const st = stamps(id, [page, ...extra], blocked, visas, passports, today);
    return { id, index, width: W, height: H, passports, visas, stamps: st, text: pageText(page) };
  },
};
