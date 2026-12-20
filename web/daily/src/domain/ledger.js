import { normalizeSearch, normalizeDigits, toInput, formatMoney, CURRENCY_LIST, CURRENCIES } from './money.js';

/** محرك حسابات الصندوق (نفس منطق تطبيق الأندرويد). كل عملة لوحدها. */
export class Ledger {
  constructor(txs, opening = {}) { this.txs = txs; this.opening = opening; }

  cash(c) {
    let total = this.opening[c] || 0;
    for (const t of this.txs) if (t.currency === c) total += t.type === 'INCOME' ? t.amount : -t.amount;
    return total;
  }

  summary(c, from, to) {
    let income = 0, expense = 0, incomeCount = 0, expenseCount = 0;
    for (const t of this.txs) {
      if (t.currency !== c || t.occurredAt < from || t.occurredAt >= to) continue;
      if (t.type === 'INCOME') { income += t.amount; incomeCount++; } else { expense += t.amount; expenseCount++; }
    }
    return { income, expense, incomeCount, expenseCount, net: income - expense };
  }

  series(c, buckets) { return buckets.map(([from, to]) => ({ from, to, ...this.summary(c, from, to) })); }

  byCategory(c, from, to, kind) {
    const type = kind === 'EXPENSE' ? 'EXPENSE' : 'INCOME';
    const m = new Map();
    for (const t of this.txs) if (t.type === type && t.currency === c && t.occurredAt >= from && t.occurredAt < to) m.set(t.categoryId ?? null, (m.get(t.categoryId ?? null) || 0) + t.amount);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }

  byWorker(c, from, to) {
    const m = new Map();
    for (const t of this.txs) {
      if (t.type !== 'INCOME' || t.currency !== c || t.occurredAt < from || t.occurredAt >= to) continue;
      const k = t.workerId ?? null;
      const cur = m.get(k) || { workerId: k, count: 0, amount: 0 };
      cur.count++; cur.amount += t.amount; m.set(k, cur);
    }
    return [...m.values()].sort((a, b) => b.amount - a.amount || b.count - a.count);
  }

  workerJobs(workerId) {
    return this.txs.filter((t) => t.workerId === workerId && t.type === 'INCOME').sort((a, b) => b.occurredAt - a.occurredAt || b.id - a.id);
  }

  workerTotal(workerId, c, from = -Infinity, to = Infinity) {
    let count = 0, amount = 0;
    for (const t of this.txs) if (t.workerId === workerId && t.type === 'INCOME' && t.currency === c && t.occurredAt >= from && t.occurredAt < to) { count++; amount += t.amount; }
    return { workerId, count, amount };
  }

  static validate(t, categories = {}) {
    if (!(t.amount > 0) || !Number.isInteger(t.amount)) return 'المبلغ لازم يكون أكبر من صفر';
    if (t.type === 'EXPENSE' && t.workerId != null) return 'العاملة تنحدد للواردات فقط';
    const cat = t.categoryId != null ? categories[t.categoryId] : null;
    if (cat && (cat.kind === 'INCOME') !== (t.type === 'INCOME')) return 'التصنيف ما يناسب نوع العملية';
    return null;
  }

  search(query, workers, categories) {
    const q = normalizeSearch(query.trim()).toLowerCase();
    const qNum = normalizeDigits(q);
    const sorted = [...this.txs].sort((a, b) => b.occurredAt - a.occurredAt || b.id - a.id);
    if (!q) return sorted;
    return sorted.filter((t) =>
      t.note.toLowerCase().includes(q) || t.party.toLowerCase().includes(q) ||
      (t.workerId != null && (workers[t.workerId]?.name || '').toLowerCase().includes(q)) ||
      (t.categoryId != null && (categories[t.categoryId]?.name || '').toLowerCase().includes(q)) ||
      (qNum && /^[\d.]+$/.test(qNum) && toInput(t.amount, t.currency).includes(qNum)));
  }
}

/** نص ملخص اليوم للمشاركة (واتساب وغيره). */
export function dailyReportText(ledger, from, to, dayTitle, manager, company, categories, workers) {
  let s = `📒 يومية ${company}\n${dayTitle}\nالمدير: ${manager}\n`;
  let any = false;
  for (const c of CURRENCY_LIST) {
    const sm = ledger.summary(c, from, to);
    if (sm.incomeCount === 0 && sm.expenseCount === 0) continue;
    any = true;
    s += `\n— ${CURRENCIES[c].ar} —\n`;
    s += `الواردات: ${formatMoney(sm.income, c)} (${sm.incomeCount} خدمة)\n`;
    s += `المصاريف: ${formatMoney(sm.expense, c)} (${sm.expenseCount})\n`;
    s += `الصافي: ${formatMoney(sm.net, c, true)}\n`;
    const ws = ledger.byWorker(c, from, to);
    if (ws.length) { s += 'حسب العاملة:\n'; for (const w of ws) s += `• ${w.workerId != null ? workers[w.workerId]?.name ?? 'بدون تحديد' : 'بدون تحديد'}: ${formatMoney(w.amount, c)} (${w.count})\n`; }
    const ex = ledger.byCategory(c, from, to, 'EXPENSE');
    if (ex.length) { s += 'المصاريف حسب النوع:\n'; for (const [id, v] of ex) s += `• ${id != null ? categories[id]?.name ?? 'أخرى' : 'أخرى'}: ${formatMoney(v, c)}\n`; }
    s += `رصيد الصندوق الآن: ${formatMoney(ledger.cash(c), c)}\n`;
  }
  if (!any) s += '\nماكو عمليات مسجلة بهذا اليوم.\n';
  return s.trimEnd();
}

/** تماسك البيانات المستعادة قبل ما تستبدل الحالية. */
export function checkSnapshot(s) {
  const ids = new Set();
  for (const t of s.txs) { if (ids.has(t.id)) return 'أرقام عمليات مكررة'; ids.add(t.id); }
  const workerIds = new Set(s.workers.map((w) => w.id));
  const cats = Object.fromEntries(s.categories.map((c) => [c.id, c]));
  for (const t of s.txs) {
    if (t.workerId != null && !workerIds.has(t.workerId)) return 'عملية مرتبطة بعاملة غير موجودة';
    if (!CURRENCIES[t.currency]) return 'عملة غير معروفة';
    const e = Ledger.validate(t, cats); if (e) return e;
  }
  return null;
}
