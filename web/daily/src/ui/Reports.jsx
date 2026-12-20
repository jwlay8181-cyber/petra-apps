import { h } from 'preact';
import { useState } from 'preact/hooks';
import { store } from '../store.js';
import { ChevronRight, ChevronLeft } from 'lucide-preact';
import { useStore, Amount, Seg, CatIcon } from './common.jsx';
import { TopBar, PresentingBanner } from './Home.jsx';
import { range, shift, periodTitle, addDays, addMonths, MONTHS } from '../domain/periods.js';
import { formatMoney } from '../domain/money.js';

export function Reports() {
  const data = useStore((s) => s.data);
  const [kind, setKind] = useState('month');
  const [anchor, setAnchor] = useState(Date.now());
  const [cur, setCur] = useState('IQD');
  const [sel, setSel] = useState(null);
  const ledger = store.ledger();
  const [a, b] = range(kind, anchor);
  const s = ledger.summary(cur, a, b);
  const workers = Object.fromEntries(data.workers.map((w) => [w.id, w]));
  const cats = Object.fromEntries(data.categories.map((c) => [c.id, c]));
  const byW = ledger.byWorker(cur, a, b);
  const byC = ledger.byCategory(cur, a, b, 'EXPENSE');
  const byI = ledger.byCategory(cur, a, b, 'INCOME');
  const maxW = Math.max(1, ...byW.map((x) => x.amount));
  // أعمدة: أيام الشهر أو أشهر السنة
  let buckets = [];
  if (kind === 'month') { for (let t = a; t < b; t = addDays(t, 1)) buckets.push([t, addDays(t, 1)]); }
  if (kind === 'year') { for (let t = a; t < b; t = addMonths(t, 1)) buckets.push([t, addMonths(t, 1)]); }
  const series = ledger.series(cur, buckets);
  const max = Math.max(1, ...series.map((x) => Math.max(x.income, x.expense)));
  const canNext = shift(kind, anchor, 1) <= Date.now();

  return (
    <div class="screen stagger">
      <PresentingBanner />
      <TopBar title="التقارير" />
      <Seg items={[['day', 'يومي'], ['month', 'شهري'], ['year', 'سنوي']]} value={kind} onChange={(k) => { setKind(k); setSel(null); }} />
      <div class="row between" style="margin:14px 0">
        <button class="circle" aria-label="الفترة السابقة" onClick={() => { setAnchor(shift(kind, anchor, -1)); setSel(null); }}><ChevronRight size={20} /></button>
        <b style="font-size:17px">{periodTitle(kind, a)}</b>
        <button class="circle" aria-label="الفترة التالية" disabled={!canNext} style={canNext ? '' : 'opacity:.35'} onClick={() => canNext && (setAnchor(shift(kind, anchor, 1)), setSel(null))}><ChevronLeft size={20} /></button>
      </div>
      <Seg items={[['IQD', 'دينار د.ع'], ['USD', 'دولار $']]} value={cur} onChange={setCur} />
      <div style="height:12px" />
      <div class="stats">
        <div class="stat inc"><small>الواردات</small><b><Amount minor={s.income} code={cur} /></b></div>
        <div class="stat exp"><small>المصاريف</small><b><Amount minor={s.expense} code={cur} /></b></div>
      </div>
      <div class="card" style="margin-top:12px">
        <div class="row between"><span><b>صافي الربح</b><div class="faint">الواردات ناقص المصاريف</div></span><b class={s.net >= 0 ? 'pos' : 'neg'} style="font-size:20px"><Amount minor={s.net} code={cur} signed /></b></div>
        <div class="row between" style="margin-top:12px"><span class="muted">عدد الخدمات</span><b>{s.incomeCount}</b></div>
        <div class="row between" style="margin-top:8px"><span class="muted">عدد المصاريف</span><b>{s.expenseCount}</b></div>
        <div class="row between" style="margin-top:8px"><span class="muted">معدل الخدمة الوحدة</span><b><Amount minor={s.incomeCount ? Math.round(s.income / s.incomeCount) : 0} code={cur} count={false} /></b></div>
      </div>

      {byW.length > 0 && <div class="card">
        <b>الواردات حسب العاملة</b>
        {byW.map((x) => (
          <div key={String(x.workerId)} style="margin-top:12px">
            <div class="row between"><span>{x.workerId != null ? workers[x.workerId]?.name ?? 'محذوفة' : 'بدون تحديد'}</span><span class="pos num">{formatMoney(x.amount, cur)} <span class="faint">{x.count} خدمة</span></span></div>
            <div class="progress" style="margin-top:6px"><i style={{ width: `${(x.amount / maxW) * 100}%` }} /></div>
          </div>
        ))}
      </div>}

      {byI.length > 0 && <div class="card"><b>الواردات حسب نوع الخدمة</b>
        {byI.map(([id, v]) => <div key={String(id)} class="row" style="margin-top:10px"><span class="ic inc" style="width:34px;height:34px"><CatIcon icon={cats[id]?.icon} size={16} /></span><span class="grow">{cats[id]?.name || 'بدون نوع'}</span><b class="num">{formatMoney(v, cur)}</b></div>)}
      </div>}

      {byC.length > 0 && <div class="card"><b>المصاريف حسب النوع</b>
        {byC.map(([id, v]) => <div key={String(id)} class="row" style="margin-top:10px"><span class="ic exp" style="width:34px;height:34px"><CatIcon icon={cats[id]?.icon} size={16} /></span><span class="grow">{cats[id]?.name || 'بدون نوع'}</span><b class="num neg">{formatMoney(v, cur)}</b></div>)}
      </div>}

      {series.length > 0 && <div class="card">
        <b>{kind === 'month' ? 'حسب الأيام' : 'حسب الأشهر'}</b>
        <div class="muted">{sel != null && series[sel] ? `${kind === 'month' ? new Date(series[sel].from).getDate() + ' ' + MONTHS[new Date(series[sel].from).getMonth()] : MONTHS[new Date(series[sel].from).getMonth()]}: وارد ${formatMoney(series[sel].income, cur)} · مصروف ${formatMoney(series[sel].expense, cur)}` : 'المس أي عمود لعرض قيمته'}</div>
        <div class="chart" style="gap:2px">
          {series.map((x, i) => (
            <button key={x.from} class={`col ${sel === i ? 'sel' : ''}`} onClick={() => setSel(i)} aria-label={String(i + 1)}>
              <div class="bars"><div class="bar i" style={{ height: `${(x.income / max) * 100}%`, width: '45%' }} /><div class="bar e" style={{ height: `${(x.expense / max) * 100}%`, width: '45%' }} /></div>
              {(kind === 'year' || i % 5 === 0) && <span class="d">{kind === 'month' ? i + 1 : i + 1}</span>}
            </button>
          ))}
        </div>
      </div>}
    </div>
  );
}
