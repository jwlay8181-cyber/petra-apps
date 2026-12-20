// تواريخ بصيغة 'YYYY-MM-DD' (تنقارن كنص). مثل LocalDate بالكوتلن.
const pad = (n, w = 2) => String(n).padStart(w, '0');
const dim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export function ymd(y, m, d) {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  if (m < 1 || m > 12 || d < 1 || d > dim(y, m) || y < 1 || y > 9999) return null;
  return `${pad(y, 4)}-${pad(m)}-${pad(d)}`;
}
export const parts = (s) => s.split('-').map(Number);
export const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && ymd(...parts(s)) === s;
export function plusYears(s, n) { const [y, m, d] = parts(s); return ymd(y + n, m, Math.min(d, dim(y + n, m))); }
export function plusDays(s, n) { const [y, m, d] = parts(s); const t = new Date(Date.UTC(y, m - 1, d + n)); return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); }
export function todayIso(now = new Date()) { return ymd(now.getFullYear(), now.getMonth() + 1, now.getDate()); }
export const year = (s) => parts(s)[0];
export function yearsBetween(a, b) { // مثل Period.between(a, b).years
  const [y1, m1, d1] = parts(a); const [y2, m2, d2] = parts(b);
  let y = y2 - y1; if (m2 < m1 || (m2 === m1 && d2 < d1)) y--; return y;
}
export function daysBetween(a, b) { const [y1, m1, d1] = parts(a); const [y2, m2, d2] = parts(b); return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000); }
const MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
// العرض بصيغة يوم/شهر/سنة: 10/01/2026 (معزولة حتى ما تنقلب وسط الكلام العربي)
export const dmy = (s) => { if (!isDate(s)) return ''; const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; };
export function arDate(s) { return isDate(s) ? `\u2066${dmy(s)}\u2069` : ''; }
/** "10/01/2026" ← "2026-01-10"، أو null إذا التاريخ ناقص أو مو صحيح */
export function parseDmy(t) {
  const m = /^\s*(\d{1,2})\s*[/.\-]\s*(\d{1,2})\s*[/.\-]\s*(\d{4})\s*$/.exec(String(t ?? '').replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 0x660));
  if (!m) return null; const x = ymd(+m[3], +m[2], +m[1]); return isDate(x) ? x : null;
}
