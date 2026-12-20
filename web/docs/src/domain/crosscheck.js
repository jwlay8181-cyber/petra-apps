// تدقيق بعد القراءة: نقارن التواريخ ببعضها حتى نقلل التنبيهات الغلط ونمسك الأرقام المقروءة غلط.
// قواعد عامة لكل الجوازات والفيزات (مو لجنسية معينة):
//  1) الجواز يصدر لعدد سنين كامل: الانتهاء = الإصدار + N سنة (أو ناقص يوم). إذا تطابق، الإصدار مضبوط حتى لو العنوان ما انقرا.
//  2) الدخول لازم يكون بين إصدار الفيزا وانتهائها، ومو بالمستقبل. إذا طلع برّا، نشوف أقرب قراءة منطقية للأرقام المتشابهة.
import { OK, CHECK } from './pagescan.js';
import { isDate, plusYears, plusDays, parts, ymd } from './dates.js';

const set = (f, k, v) => { f[k] = v; };

function wholeYears(issue, expiry) {
  for (let n = 1; n <= 10; n++) {
    const e = plusYears(issue, n);
    if (e === expiry || plusDays(e, -1) === expiry) return n;
  }
  return 0;
}

// أرقام تتلخبط بالقراءة من الأختام: 0/8/6/9/2، 1/7، 2/7، 3/8، 5/6
const SIMILAR = { 0: '8692', 1: '74', 2: '70', 3: '8', 4: '1', 5: '6', 6: '058', 7: '12', 8: '0369', 9: '08' };
function variants(date) {
  const [y, m, d] = parts(date);
  const out = new Set();
  const mm = String(m).padStart(2, '0'), dd = String(d).padStart(2, '0');
  const alt = (s) => [...s].flatMap((c, i) => [...(SIMILAR[c] || '')].map((r) => s.slice(0, i) + r + s.slice(i + 1)));
  // رقم واحد بس يتغير (بالشهر أو باليوم)
  for (const m2 of alt(mm)) { const x = ymd(y, +m2, d); if (isDate(x)) out.add(x); }
  for (const d2 of alt(dd)) { const x = ymd(y, m, +d2); if (isDate(x)) out.add(x); }
  if (d <= 12 && d !== m) { const sw = ymd(y, d, m); if (isDate(sw)) out.add(sw); } // يوم/شهر مقلوبين
  return [...out];
}

export function crossCheck(fields, today) {
  const f = fields;
  const val = (k) => (f[k] && f[k].status !== 'MISSING' && isDate(f[k].text) ? f[k].text : null);

  // 1) إصدار الجواز
  const iss = val('PASSPORT_ISSUE'), exp = f.PASSPORT_EXPIRY?.status === OK ? val('PASSPORT_EXPIRY') : null;
  if (iss && exp && f.PASSPORT_ISSUE.status === CHECK) {
    if (wholeYears(iss, exp)) set(f, 'PASSPORT_ISSUE', { text: iss, status: OK, note: '' });
    else {
      // رقم واحد مقروء غلط؟ نقترح التاريخ اللي يطابق مدة الجواز
      const fixes = variants(iss).filter((d) => d <= today && wholeYears(d, exp));
      if (fixes.length === 1) set(f, 'PASSPORT_ISSUE', { text: iss, status: CHECK, note: `ما يطابق مدة الجواز، الأقرب يگول: ${fixes[0]}` });
    }
  }

  // 2) تاريخ الدخول
  const entry = val('ENTRY_DATE');
  if (entry) {
    const vFrom = val('VISA_ISSUE'), vTo = val('VISA_EXPIRY');
    const pIss = val('PASSPORT_ISSUE');
    const ok = (d) => d <= today && (!vFrom || d >= vFrom) && (!vTo || d <= vTo) && (!pIss || d > pIss);
    if (!ok(entry)) {
      const why = entry > today ? 'تاريخ الدخول بالمستقبل' : vFrom && entry < vFrom ? 'الدخول قبل صدور الفيزا'
        : pIss && entry <= pIss ? 'الدخول قبل إصدار الجواز' : 'الدخول بعد انتهاء الفيزا';
      const fixes = (vFrom || vTo || entry > today) ? variants(entry).filter(ok) : [];
      const note = fixes.length === 1 ? `${why}، الأقرب يگول: ${fixes[0]}` : why;
      set(f, 'ENTRY_DATE', { text: entry, status: CHECK, note });
    }
  }
  return f;
}
