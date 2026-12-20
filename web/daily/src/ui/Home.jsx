import { h } from 'preact';
import { shareText as shareTextNative } from '../platform.js';
import { useState } from 'preact/hooks';
import { store } from '../store.js';
import { Lock, Eye, EyeOff, Cast, Share2, BadgeCheck } from 'lucide-preact';
import { useStore, Amount, Seg, initials } from './common.jsx';
import { range, addDays, startOfDay, shortDate, dayTitle, DAYS } from '../domain/periods.js';
import { dailyReportText } from '../domain/ledger.js';
import { SettingKeys, DEFAULT_MANAGER, DEFAULT_COMPANY } from '../domain/model.js';
import { formatMoney } from '../domain/money.js';

const SHORT_DAYS = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

export function TopBar({ title, sub, children }) {
  return (
    <div class="top">
      <div class="titles">{sub && <small>{sub}</small>}<h1>{title}</h1></div>
      <div class="actions">{children}</div>
    </div>
  );
}

export function PresentingBanner() {
  const presenting = useStore((s) => s.presenting);
  if (!presenting) return null;
  return <div class="presenting-banner"><Cast size={18} /> وضع العرض شغال: الشاشة تبقى مفتوحة<button onClick={() => store.setPresenting(false)}>إيقاف</button></div>;
}

export async function shareText(text) {
  if (await shareTextNative(text)) return;
  try { await navigator.clipboard.writeText(text); store.toast('انسخ الملخص، الصقه بالواتساب'); } catch { store.toast('ما گدرت أشارك'); }
}

export function Home({ go }) {
  const data = useStore((s) => s.data);
  const prefs = useStore((s) => s.prefs);
  const presenting = useStore((s) => s.presenting);
  const [cur, setCur] = useState('IQD');
  const [sel, setSel] = useState(6);
  const ledger = store.ledger();
  const now = Date.now();
  const [a, b] = range('day', now);
  const today = ledger.summary(cur, a, b);
  const manager = data.settings[SettingKeys.MANAGER] || DEFAULT_MANAGER;
  const company = data.settings[SettingKeys.COMPANY] || DEFAULT_COMPANY;
  const days = Array.from({ length: 7 }, (_, i) => { const s = addDays(startOfDay(now), i - 6); return [s, addDays(s, 1)]; });
  const series = ledger.series(cur, days);
  const max = Math.max(1, ...series.map((x) => Math.max(x.income, x.expense)));
  const hide = prefs.hideBalance && !presenting;
  const workers = Object.fromEntries(data.workers.map((w) => [w.id, w]));
  const cats = Object.fromEntries(data.categories.map((c) => [c.id, c]));

  return (
    <div class="screen stagger">
      <PresentingBanner />
      <TopBar title="دفتر اليومية" sub={company}>
        <button class="circle" aria-label="قفل" onClick={() => store.lockNow()}><Lock size={20} /></button>
        <button class="circle" aria-label={prefs.hideBalance ? 'إظهار الأرصدة' : 'إخفاء الأرصدة'} onClick={() => store.setPrefs({ hideBalance: !prefs.hideBalance })}>{prefs.hideBalance ? <EyeOff size={20} /> : <Eye size={20} />}</button>
        <button class={`circle ${presenting ? 'on' : ''}`} aria-label="وضع العرض" onClick={() => store.setPresenting(!presenting)}><Cast size={20} /></button>
      </TopBar>

      <div class="badge">
        <div class="avatar">{initials(manager)}</div>
        <div class="who"><small><BadgeCheck size={14} /> مدير التطبيق</small><b>{manager}</b></div>
        <div class="date">{shortDate(now)}</div>
      </div>

      <div class="hero">
        <div class="label">رصيد الصندوق</div>
        <div class="cur">دينار عراقي</div>
        <div class="big"><Amount minor={ledger.cash('IQD')} code="IQD" hidden={hide} /></div>
        <hr />
        <div class="cur">دولار أمريكي</div>
        <div class="big"><Amount minor={ledger.cash('USD')} code="USD" hidden={hide} /></div>
      </div>

      <div class="card">
        <div class="row between" style="margin-bottom:12px">
          <div><div style="font-weight:600;font-size:17px">يومية اليوم</div><div class="muted">{today.incomeCount} خدمة · {today.expenseCount} مصروف</div></div>
          <Seg cls="small" items={[['IQD', 'د.ع'], ['USD', '$']]} value={cur} onChange={setCur} />
        </div>
        <div class="stats">
          <div class="stat inc"><small>الواردات</small><b><Amount minor={today.income} code={cur} /></b></div>
          <div class="stat exp"><small>المصاريف</small><b><Amount minor={today.expense} code={cur} /></b></div>
        </div>
        <div class="net"><span>صافي اليوم</span><b class={today.net >= 0 ? 'pos' : 'neg'} style="font-size:22px"><Amount minor={today.net} code={cur} signed /></b></div>
        <div style="height:12px" />
        <button class="btn ghost" onClick={() => shareText(dailyReportText(ledger, a, b, dayTitle(now), manager, company, cats, workers))}><Share2 size={18} /> مشاركة يومية اليوم</button>
      </div>

      <div class="card">
        <div style="font-weight:600;font-size:17px">آخر 7 أيام</div>
        <div class="muted">{series[sel] ? `${DAYS[new Date(series[sel].from).getDay()]}: وارد ${formatMoney(series[sel].income, cur)} · مصروف ${formatMoney(series[sel].expense, cur)}` : 'المس أي عمود لعرض قيمته'}</div>
        <div class="chart">
          {series.map((x, i) => (
            <button key={x.from} class={`col ${i === sel ? 'sel' : ''}`} onClick={() => setSel(i)} aria-label={DAYS[new Date(x.from).getDay()]}>
              <div class="bars">
                <div class="bar i" style={{ height: `${(x.income / max) * 100}%`, animationDelay: `${i * 50}ms` }} />
                <div class="bar e" style={{ height: `${(x.expense / max) * 100}%`, animationDelay: `${i * 50 + 25}ms` }} />
              </div>
              <span class="d">{SHORT_DAYS[new Date(x.from).getDay()]}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
