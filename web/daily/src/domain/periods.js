// فترات بالتوقيت المحلي للموبايل.
export const MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
export const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

export const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };
export const startOfMonth = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); };
export const addMonths = (t, n) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth() + n, 1).getTime(); };
export const startOfYear = (t) => new Date(new Date(t).getFullYear(), 0, 1).getTime();
export const addYears = (t, n) => new Date(new Date(t).getFullYear() + n, 0, 1).getTime();

/** مدى الفترة [من، إلى) */
export function range(kind, anchor) {
  if (kind === 'day') { const s = startOfDay(anchor); return [s, addDays(s, 1)]; }
  if (kind === 'month') { const s = startOfMonth(anchor); return [s, addMonths(s, 1)]; }
  const s = startOfYear(anchor); return [s, addYears(s, 1)];
}
export function shift(kind, anchor, n) {
  if (kind === 'day') return addDays(startOfDay(anchor), n);
  if (kind === 'month') return addMonths(anchor, n);
  return addYears(anchor, n);
}

export function dayTitle(t) { const d = new Date(t); return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; }
export function shortDate(t) { const d = new Date(t); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; }
export function monthTitle(t) { const d = new Date(t); return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`; }
export function periodTitle(kind, t) { return kind === 'day' ? dayTitle(t) : kind === 'month' ? monthTitle(t) : String(new Date(t).getFullYear()); }
export function timeText(t) { const d = new Date(t); const h = d.getHours(); const m = String(d.getMinutes()).padStart(2, '0'); return `${h % 12 || 12}:${m} ${h < 12 ? 'ص' : 'م'}`; }
export function isoDate(t) { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
export function fromIso(s, keepTimeOf) {
  const [y, m, d] = s.split('-').map(Number);
  const k = keepTimeOf ? new Date(keepTimeOf) : new Date();
  return new Date(y, m - 1, d, k.getHours(), k.getMinutes()).getTime();
}
