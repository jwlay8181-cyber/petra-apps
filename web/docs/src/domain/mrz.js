// منطقة القراءة الآلية (ICAO 9303) — نقل حرفي من Mrz.kt بتطبيق الأندرويد.
import { ymd, year } from './dates.js';

export const MrzFormat = { PASSPORT_TD3: 'PASSPORT_TD3', VISA_A: 'VISA_A', VISA_B: 'VISA_B' };
const FILLER = '<';
const toDigit = { O: '0', Q: '0', D: '0', U: '0', I: '1', L: '1', T: '1', Z: '2', S: '5', B: '8', G: '6', A: '4', E: '3' };
const toAlpha = { 0: 'O', 1: 'I', 2: 'Z', 5: 'S', 8: 'B', 6: 'G', 4: 'A', 3: 'E', 7: 'T' };
const ambiguous = { 0: 'O', O: '0', 1: 'I', I: '1', 5: 'S', S: '5', 8: 'B', B: '8', 2: 'Z', Z: '2', 6: 'G', G: '6', D: '0' };
const isDigit = (c) => c >= '0' && c <= '9';
const isUpper = (c) => c >= 'A' && c <= 'Z';

export function checkDigit(s) {
  const w = [7, 3, 1]; let sum = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    const v = isDigit(c) ? c.charCodeAt(0) - 48 : isUpper(c) ? c.charCodeAt(0) - 55 : 0;
    sum += v * w[i % 3];
  }
  return sum % 10;
}
const checkOk = (field, check) => (isDigit(check) && checkDigit(field) === check.charCodeAt(0) - 48) || (check === FILLER && [...field].every((c) => c === FILLER));

export function normalizeLine(raw) {
  const s = String(raw).toUpperCase().replaceAll('«', '<<').replace(/[‹〈＜≤]/g, '<').replace(/[ \t]/g, '');
  let out = ''; for (const c of s) if (isUpper(c) || isDigit(c) || c === FILLER) out += c; return out;
}

const fit = (s, len) => (s.length >= len ? s.slice(0, len) : s.padEnd(len, FILLER));
const digits = (s) => [...s].map((c) => (isDigit(c) ? c : toDigit[c] ?? c)).join('');
const alphas = (s) => [...s].map((c) => (isUpper(c) || c === FILLER ? c : toAlpha[c] ?? c)).join('');
const digitOrFiller = (c) => (c === FILLER || isDigit(c) ? c : toDigit[c] ?? c);

function repairByCheck(field, check) {
  if (!isDigit(check)) return null;
  const idx = [...field].map((c, i) => (c in ambiguous ? i : -1)).filter((i) => i >= 0);
  if (!idx.length || idx.length > 8) return null;
  for (let mask = 1; mask < 1 << idx.length; mask++) {
    const chars = [...field];
    idx.forEach((p, k) => { if (mask & (1 << k)) chars[p] = ambiguous[chars[p]]; });
    const cand = chars.join('');
    if (checkDigit(cand) === check.charCodeAt(0) - 48) return cand;
  }
  return null;
}

export function parseNames(field) {
  let f = field.replace(/<+$/, '');
  const tail = /[<K]{3,}$/.exec(f);
  if (tail) {
    const v = tail[0]; const k = [...v].filter((c) => c === 'K').length; const fl = [...v].filter((c) => c === FILLER).length;
    if (k >= 2 && k + fl === v.length) {
      const lead = /^K*/.exec(v)[0]; const keep = lead.length === 1 ? lead : '';
      f = f.slice(0, tail.index) + keep;
    }
  }
  f = f.replace(/<+$/, '');
  const i = f.indexOf('<<');
  const p0 = i < 0 ? f : f.slice(0, i); const p1 = i < 0 ? '' : f.slice(i + 2);
  const clean = (x) => x.replaceAll(FILLER, ' ').trim().replace(/\s+/g, ' ');
  return [clean(p0), clean(p1)];
}

function date(s, isBirth, today) {
  if (s.length !== 6 || !/^\d{6}$/.test(s)) return null;
  const yy = +s.slice(0, 2), mm = +s.slice(2, 4), dd = +s.slice(4, 6);
  const y = isBirth ? (yy > year(today) % 100 ? 1900 + yy : 2000 + yy) : yy >= 70 ? 1900 + yy : 2000 + yy;
  return ymd(y, mm, dd);
}

export function parse(line1, line2, format, today) {
  const len = format === MrzFormat.VISA_B ? 36 : 44;
  if (line1.length < len - 8 || line2.length < len - 8) return null;
  const a = fit(line1, len), b = fit(line2, len);
  const code = a.slice(0, 2).replaceAll(FILLER, '');
  const issuing = alphas(a.slice(2, 5));
  const [surname, givenNames] = parseNames(alphas(a.slice(5)));
  let number = b.slice(0, 9);
  const numberCheck = digitOrFiller(b[9]);
  const nationality = alphas(b.slice(10, 13));
  const birthRaw = digits(b.slice(13, 19)); const birthCheck = digitOrFiller(b[19]);
  const sexRaw = b[20] === 'H' ? 'M' : b[20];
  const expiryRaw = digits(b.slice(21, 27)); const expiryCheck = digitOrFiller(b[27]);
  if (!checkOk(number, numberCheck)) number = repairByCheck(number, numberCheck) ?? number;
  const checks = { number: checkOk(number, numberCheck), birth: checkOk(birthRaw, birthCheck), expiry: checkOk(expiryRaw, expiryCheck) };
  let personal;
  if (format === MrzFormat.PASSPORT_TD3) {
    personal = b.slice(28, 42);
    const personalCheck = digitOrFiller(b[42]); const composite = digitOrFiller(b[43]);
    checks.personal = checkOk(personal, personalCheck);
    const cf = number + numberCheck + birthRaw + birthCheck + expiryRaw + expiryCheck + personal + personalCheck;
    checks.composite = isDigit(composite) && checkDigit(cf) === composite.charCodeAt(0) - 48;
  } else personal = b.slice(28, len);
  return mrzResult({
    format, documentCode: code, issuingState: issuing, surname, givenNames,
    documentNumber: number.replace(/<+$/, '').replaceAll(FILLER, ''),
    nationality: nationality.replaceAll(FILLER, ''),
    birthDate: date(birthRaw, true, today), sex: sexRaw === 'M' || sexRaw === 'F' ? sexRaw : null,
    expiryDate: date(expiryRaw, false, today),
    personalNumber: personal.replace(/^<+|<+$/g, '').replaceAll(FILLER, ' ').trim(),
    checks, lines: [a, b],
  });
}

export function mrzResult(o) {
  return {
    ...o,
    get fullName() { return [this.givenNames, this.surname].filter((x) => x && x.trim()).join(' '); },
    get valid() { return this.checks.number === true && this.checks.birth === true && this.checks.expiry === true; },
    get score() { return Object.values(this.checks).filter(Boolean).length; },
  };
}

/** يدور على الـ MRZ بأي نص. */
export function find(text, today) {
  const raw = String(text).split('\n').map(normalizeLine).filter((l) => l.length >= 20);
  const lines = [];
  for (const l of raw) { if (l.length >= 80 && l.length <= 92 && (l[0] === 'P' || l[0] === 'V')) { lines.push(l.slice(0, 44), l.slice(44)); } else lines.push(l); }
  let best = null;
  for (let i = 0; i < lines.length - 1; i++) {
    const a = lines[i], b = lines[i + 1];
    if (!a || (a[0] !== 'P' && a[0] !== 'V')) continue;
    if ([...a].filter((c) => c === FILLER).length < 2 && [...b].filter((c) => c === FILLER).length < 1) continue;
    const cands = a[0] === 'P' ? [MrzFormat.PASSPORT_TD3] : [MrzFormat.VISA_A, MrzFormat.VISA_B];
    for (const f of cands) { const r = parse(a, b, f, today); if (r && (!best || r.score > best.score)) best = r; }
  }
  return best;
}

const AR = { PHL: 'الفلبين', ETH: 'إثيوبيا', KEN: 'كينيا', UGA: 'أوغندا', IDN: 'إندونيسيا', LKA: 'سريلانكا', BGD: 'بنغلاديش', IND: 'الهند', NPL: 'نيبال', GHA: 'غانا', NGA: 'نيجيريا', SLE: 'سيراليون', TZA: 'تنزانيا', MDG: 'مدغشقر', VNM: 'فيتنام', MMR: 'ميانمار', PAK: 'باكستان', IRQ: 'العراق', SYR: 'سوريا', EGY: 'مصر', SDN: 'السودان', CMR: 'الكاميرون', RWA: 'رواندا', BDI: 'بوروندي', ZWE: 'زيمبابوي', MWI: 'ملاوي', ZMB: 'زامبيا', LBR: 'ليبيريا', CIV: 'ساحل العاج', TGO: 'توغو', BEN: 'بنين', SEN: 'السنغال', MLI: 'مالي', ERI: 'إريتريا', SOM: 'الصومال', JOR: 'الأردن', LBN: 'لبنان', TUR: 'تركيا', IRN: 'إيران', THA: 'تايلاند', KHM: 'كمبوديا', LAO: 'لاوس', CHN: 'الصين', UZB: 'أوزبكستان', MAR: 'المغرب', TUN: 'تونس', D: 'ألمانيا', GBR: 'بريطانيا', USA: 'أمريكا' };
export const nationalityArabic = (code) => AR[code] ?? code;
export const NATIONALITY_CODES = Object.keys(AR);
