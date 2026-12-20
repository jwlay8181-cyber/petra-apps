// المبالغ أعداد صحيحة بأصغر وحدة: الدينار بدون كسور، والدولار بالسنت. ماكو أرقام عشرية بأي حساب.
export const CURRENCIES = {
  IQD: { code: 'IQD', scale: 0, symbol: 'د.ع', ar: 'دينار', long: 'دينار عراقي' },
  USD: { code: 'USD', scale: 2, symbol: '$', ar: 'دولار', long: 'دولار أمريكي' },
};
export const CURRENCY_LIST = ['IQD', 'USD'];

/** أرقام عربية/فارسية ← لاتينية، ويشيل الفواصل والمسافات. */
export function normalizeDigits(input) {
  let out = '';
  for (const ch of String(input)) {
    const c = ch.codePointAt(0);
    if (c >= 0x660 && c <= 0x669) out += String(c - 0x660);
    else if (c >= 0x6f0 && c <= 0x6f9) out += String(c - 0x6f0);
    else if (ch === '٫') out += '.';
    else if ('٬,، \u00a0\u202f_'.includes(ch)) continue;
    else out += ch;
  }
  return out;
}

/** للبحث: يحول الأرقام العربية بس ويخلي الباقي. */
export function normalizeSearch(input) {
  let out = '';
  for (const ch of String(input)) {
    const c = ch.codePointAt(0);
    if (c >= 0x660 && c <= 0x669) out += String(c - 0x660);
    else if (c >= 0x6f0 && c <= 0x6f9) out += String(c - 0x6f0);
    else out += ch;
  }
  return out;
}

/** يقرا مبلغ: null إذا فارغ أو غلط أو صفر أو بيه كسور أكثر من العملة (بدون تقريب). */
export function parseAmount(input, code) {
  const c = CURRENCIES[code];
  const s = normalizeDigits(String(input).trim());
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  let [int, frac = ''] = s.split('.');
  frac = frac.replace(/0+$/, '');
  if (frac.length > c.scale) return null;
  int = int.replace(/^0+(?=\d)/, '');
  const digits = int + frac.padEnd(c.scale, '0');
  if (digits.length > 15) return null;
  const v = Number(digits);
  return v > 0 ? v : null;
}

function group(intStr) {
  return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function formatPlain(minor, code) {
  const c = CURRENCIES[code];
  const neg = minor < 0;
  const a = Math.abs(minor);
  let s;
  if (c.scale === 0) s = group(String(a));
  else {
    const p = 10 ** c.scale;
    s = group(String(Math.floor(a / p))) + '.' + String(a % p).padStart(c.scale, '0');
  }
  return (neg ? '-' : '') + s;
}

export function formatMoney(minor, code, signed = false) {
  const sign = minor < 0 ? '-' : signed && minor > 0 ? '+' : '';
  return `${sign}${formatPlain(Math.abs(minor), code)} ${CURRENCIES[code].symbol}`;
}

/** نص قابل للتعديل بالحقل (بدون فواصل). */
export function toInput(minor, code) {
  return formatPlain(minor, code).replace(/,/g, '');
}
