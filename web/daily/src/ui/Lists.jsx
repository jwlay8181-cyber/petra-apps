import { h } from 'preact';
import { useState } from 'preact/hooks';
import { store } from '../store.js';
import { Search, X, ReceiptText, Users, UserPlus, Pencil, Trash2, ArrowRight, Phone } from 'lucide-preact';
import { useStore, Amount, Seg, CatIcon, Dialog, Empty, initials } from './common.jsx';
import { TopBar, PresentingBanner } from './Home.jsx';
import { NewWorkerDialog } from './Editor.jsx';
import { startOfDay, dayTitle, timeText, range } from '../domain/periods.js';

export function TxRow({ t, workers, cats, onOpen }) {
  const inc = t.type === 'INCOME';
  const cat = t.categoryId != null ? cats[t.categoryId] : null;
  const w = t.workerId != null ? workers[t.workerId] : null;
  const title = inc ? (w?.name || cat?.name || 'وارد') : (cat?.name || 'مصروف');
  const sub = [inc && w ? cat?.name : null, t.party, timeText(t.occurredAt)].filter(Boolean).join(' · ');
  return (
    <button class="item" onClick={() => onOpen(t)}>
      <div class={`ic ${inc ? 'inc' : 'exp'}`}><CatIcon icon={cat?.icon} /></div>
      <div class="grow"><div class="ellipsis" style="font-weight:600">{title}</div><div class="muted ellipsis">{sub}{t.note ? ` · ${t.note}` : ''}</div></div>
      <div class={`amt ${inc ? 'pos' : 'neg'}`}><Amount minor={inc ? t.amount : -t.amount} code={t.currency} signed count={false} /></div>
    </button>
  );
}

export function Transactions({ openTx }) {
  const data = useStore((s) => s.data);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('all');
  const workers = Object.fromEntries(data.workers.map((w) => [w.id, w]));
  const cats = Object.fromEntries(data.categories.map((c) => [c.id, c]));
  const list = store.ledger().search(q, workers, cats).filter((t) => kind === 'all' || t.type === kind);
  const groups = [];
  for (const t of list) {
    const d = startOfDay(t.occurredAt);
    if (!groups.length || groups[groups.length - 1].d !== d) groups.push({ d, items: [] });
    groups[groups.length - 1].items.push(t);
  }
  return (
    <div class="screen">
      <PresentingBanner />
      <TopBar title="العمليات" sub={`${data.txs.length} عملية`} />
      <div class="searchbox"><Search size={18} color="var(--income)" /><input placeholder="ابحث بالاسم، المبلغ، الزبون، الملاحظة" value={q} onInput={(e) => setQ(e.currentTarget.value)} />{q && <button aria-label="مسح" onClick={() => setQ('')}><X size={18} /></button>}</div>
      <Seg items={[['all', 'الكل'], ['INCOME', 'الواردات'], ['EXPENSE', 'المصاريف']]} value={kind} onChange={setKind} />
      {!list.length && <Empty icon={ReceiptText} title={data.txs.length ? 'ماكو نتائج' : 'ماكو عمليات بعد'} text={data.txs.length ? 'غيّر البحث' : 'اضغط + حتى تسجل أول وارد'} />}
      {groups.map((g) => (
        <div key={g.d}>
          <div class="daylabel"><span>{dayTitle(g.d)}</span><span>{g.items.length}</span></div>
          {g.items.map((t) => <TxRow key={t.id} t={t} workers={workers} cats={cats} onOpen={openTx} />)}
        </div>
      ))}
    </div>
  );
}

export function Workers({ openWorker }) {
  const data = useStore((s) => s.data);
  const [cur, setCur] = useState('IQD');
  const [adding, setAdding] = useState(false);
  const ledger = store.ledger();
  const [a, b] = range('month', Date.now());
  const month = ledger.summary(cur, a, b);
  const rows = data.workers.map((w) => ({ w, s: ledger.workerTotal(w.id, cur, a, b) })).sort((x, y) => y.s.amount - x.s.amount || x.w.name.localeCompare(y.w.name, 'ar'));
  return (
    <div class="screen stagger">
      <PresentingBanner />
      <TopBar title="العاملات"><button class="circle" aria-label="إضافة عاملة" onClick={() => setAdding(true)}><UserPlus size={20} /></button></TopBar>
      <div class="card">
        <div class="row between">
          <div><div class="muted">واردات العاملات هذا الشهر</div><div style="font-size:26px;font-weight:700" class="pos"><Amount minor={month.income} code={cur} /></div><div class="faint">{month.incomeCount} خدمة</div></div>
          <Seg cls="small" items={[['IQD', 'د.ع'], ['USD', '$']]} value={cur} onChange={setCur} />
        </div>
      </div>
      <div class="section-title">القائمة <small>{data.workers.length} عاملة</small></div>
      {!rows.length && <div class="card"><Empty icon={Users} title="ماكو عاملات بعد" text="ضيف عاملة من الزر فوق، أو من شاشة التسجيل" /></div>}
      {rows.map(({ w, s }) => (
        <button key={w.id} class="item" onClick={() => openWorker(w.id)}>
          <span class="avatar-l">{initials(w.name)}</span>
          <div class="grow"><div style="font-weight:600" class="ellipsis">{w.name}</div><div class="muted">{s.count} خدمة هذا الشهر</div></div>
          <div class="amt pos"><Amount minor={s.amount} code={cur} count={false} /></div>
        </button>
      ))}
      {adding && <NewWorkerDialog onClose={() => setAdding(false)} onSaved={() => setAdding(false)} />}
    </div>
  );
}

export function WorkerDetail({ id, onBack, openTx }) {
  const data = useStore((s) => s.data);
  const [editing, setEditing] = useState(false);
  const [del, setDel] = useState(false);
  const w = data.workers.find((x) => x.id === id);
  if (!w) return null;
  const ledger = store.ledger();
  const jobs = ledger.workerJobs(id);
  const [a, b] = range('month', Date.now());
  const workers = Object.fromEntries(data.workers.map((x) => [x.id, x]));
  const cats = Object.fromEntries(data.categories.map((c) => [c.id, c]));
  return (
    <div class="overlay">
      <div class="screen plain stagger">
        <div class="top" style="align-items:center">
          <button class="circle" aria-label="رجوع" onClick={onBack}><ArrowRight size={20} /></button>
          <div class="actions">
            <button class="circle" aria-label="تعديل" onClick={() => setEditing(true)}><Pencil size={18} /></button>
            <button class="circle" aria-label="حذف" onClick={() => setDel(true)}><Trash2 size={18} /></button>
          </div>
        </div>
        <div class="row" style="margin-bottom:14px">
          <span class="avatar-l" style="width:64px;height:64px;font-size:26px">{initials(w.name)}</span>
          <div class="grow"><div style="font-size:24px;font-weight:700">{w.name}</div>
            {w.phone && <a class="muted ltr" href={`tel:${w.phone}`} style="display:inline-flex;gap:4px;align-items:center;color:var(--income)"><Phone size={14} />{w.phone}</a>}
            {w.note && <div class="muted">{w.note}</div>}</div>
        </div>
        <div class="stats">
          {['IQD', 'USD'].map((c) => { const m = ledger.workerTotal(id, c, a, b); const all = ledger.workerTotal(id, c); return (
            <div class="stat inc" key={c}><small>هذا الشهر ({c === 'IQD' ? 'دينار' : 'دولار'})</small><b><Amount minor={m.amount} code={c} /></b><div class="faint">{m.count} خدمة · الكل {all.count}</div></div>
          ); })}
        </div>
        <div class="section-title">الخدمات <small>{jobs.length}</small></div>
        {!jobs.length && <div class="card"><Empty icon={ReceiptText} title="ماكو خدمات مسجلة" /></div>}
        {jobs.map((t) => <TxRow key={t.id} t={t} workers={workers} cats={cats} onOpen={openTx} />)}
      </div>
      {editing && <NewWorkerDialog worker={w} onClose={() => setEditing(false)} onSaved={() => setEditing(false)} />}
      {del && (
        <Dialog title={`حذف ${w.name}؟`} onClose={() => setDel(false)} actions={<>
          <button class="btn expense" onClick={async () => { await store.deleteWorker(id); store.toast('انحذفت العاملة'); onBack(); }}>احذف</button>
          <button class="btn outline" onClick={() => setDel(false)}>إلغاء</button>
        </>}><p class="muted">خدماتها ({jobs.length}) تبقى بالحسابات بس بدون اسم عاملة.</p></Dialog>
      )}
    </div>
  );
}
