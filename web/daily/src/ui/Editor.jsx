import { h } from 'preact';
import { useState, useRef, useEffect } from 'preact/hooks';
import { store } from '../store.js';
import { X, Plus, Calendar, Trash2 } from 'lucide-preact';
import { useStore, Seg, CatIcon, Dialog, initials } from './common.jsx';
import { parseAmount, toInput } from '../domain/money.js';
import { Ledger } from '../domain/ledger.js';
import { isoDate, fromIso, startOfDay, addDays } from '../domain/periods.js';

const LAST_CAT = 'petra_daily_last_cat';

export function Editor({ tx, initialType = 'INCOME', onClose }) {
  const data = useStore((s) => s.data);
  const [type, setType] = useState(tx?.type || initialType);
  const [cur, setCur] = useState(tx?.currency || 'IQD');
  const [amount, setAmount] = useState(tx ? toInput(tx.amount, tx.currency) : '');
  const [workerId, setWorkerId] = useState(tx?.workerId ?? null);
  const last = JSON.parse(localStorage.getItem(LAST_CAT) || '{}');
  const [categoryId, setCategoryId] = useState(tx?.categoryId ?? last[tx?.type || initialType] ?? null);
  const [party, setParty] = useState(tx?.party || '');
  const [note, setNote] = useState(tx?.note || '');
  const [when, setWhen] = useState(tx?.occurredAt || Date.now());
  const [err, setErr] = useState('');
  const [newWorker, setNewWorker] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const amountRef = useRef();
  useEffect(() => { if (!tx) setTimeout(() => amountRef.current?.focus(), 350); }, []);

  const inc = type === 'INCOME';
  const cats = data.categories.filter((c) => c.kind === type).sort((a, b) => a.sort - b.sort);
  const switchType = (t) => {
    setType(t);
    if (t === 'EXPENSE') setWorkerId(null);
    const c = data.categories.find((x) => x.id === categoryId);
    if (c && c.kind !== t) setCategoryId(last[t] ?? null);
  };
  const today = startOfDay(Date.now());
  const dayKind = startOfDay(when) === today ? 'today' : startOfDay(when) === addDays(today, -1) ? 'yesterday' : 'other';

  const save = async () => {
    const minor = parseAmount(amount, cur);
    if (minor == null) { setErr(cur === 'USD' ? 'اكتب مبلغ صحيح (سنتين بالكثير)' : 'اكتب مبلغ صحيح بدون كسور'); amountRef.current?.focus(); return; }
    const t = { id: tx?.id, type, currency: cur, amount: minor, occurredAt: when, categoryId, workerId: inc ? workerId : null, party: party.trim(), note: note.trim() };
    const e = Ledger.validate(t, Object.fromEntries(data.categories.map((c) => [c.id, c])));
    if (e) { setErr(e); return; }
    if (categoryId != null) localStorage.setItem(LAST_CAT, JSON.stringify({ ...last, [type]: categoryId }));
    await store.saveTx(t);
    onClose();
  };

  return (
    <div class="overlay">
      <div class="screen plain">
        <div class="top" style="align-items:center">
          <div class="titles"><h1 style="font-size:20px">{tx ? 'تعديل العملية' : 'تسجيل جديد'}</h1></div>
          <div class="actions"><button class="circle" aria-label="إغلاق" onClick={onClose}><X size={20} /></button></div>
        </div>
        <Seg cls={inc ? '' : 'expense'} items={[['INCOME', 'وارد يومي'], ['EXPENSE', 'مصروف / مشتريات']]} value={type} onChange={switchType} />
        <div style="height:14px" />
        <div class={`amount-box ${inc ? '' : 'exp'}`}>
          <small>{inc ? 'المبلغ المستلم' : 'المبلغ المصروف'}</small>
          <input ref={amountRef} class="num ltr" inputmode="decimal" placeholder="0" value={amount} aria-label="المبلغ"
            onInput={(e) => { setAmount(e.currentTarget.value); setErr(''); }} />
          <div class="row" style="justify-content:center;gap:10px">
            <button class="chip ltr" onClick={() => setAmount((amount || '') + '000')}>+000</button>
            <Seg cls={`small ${inc ? '' : 'expense'}`} items={[['IQD', 'دينار د.ع'], ['USD', 'دولار $']]} value={cur} onChange={setCur} />
          </div>
          {err && <div class="err" style="margin-top:8px">{err}</div>}
        </div>

        {inc && (
          <div class="field">
            <label>العاملة</label>
            <div class="workers-pick">
              <button class="wp" onClick={() => setNewWorker(true)}><span class="avatar-l" style="border:2px dashed var(--income);color:var(--income);background:transparent"><Plus size={22} /></span>جديدة</button>
              {data.workers.map((w) => (
                <button key={w.id} class={`wp ${workerId === w.id ? 'on' : ''}`} onClick={() => setWorkerId(workerId === w.id ? null : w.id)}>
                  <span class="avatar-l">{initials(w.name)}</span><span class="ellipsis" style="max-width:64px">{w.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div class="field">
          <label>{inc ? 'نوع الخدمة' : 'نوع المصروف'}</label>
          <div class="grid3">
            {cats.map((c) => (
              <button key={c.id} class={`tile ${categoryId === c.id ? 'on' : ''} ${inc ? '' : 'exp'}`} onClick={() => setCategoryId(categoryId === c.id ? null : c.id)}>
                <CatIcon icon={c.icon} size={22} /><span>{c.name}</span>
              </button>
            ))}
          </div>
        </div>

        <div class="field">
          <label>{inc ? 'الزبون / البيت' : 'المحل / الجهة'}</label>
          <input class="input" value={party} onInput={(e) => setParty(e.currentTarget.value)} placeholder="اختياري" />
        </div>

        <div class="field">
          <label>التاريخ</label>
          <div class="chips">
            <button class={`chip ${dayKind === 'today' ? 'on' : ''} ${inc ? '' : 'exp'}`} onClick={() => setWhen(Date.now())}>اليوم</button>
            <button class={`chip ${dayKind === 'yesterday' ? 'on' : ''} ${inc ? '' : 'exp'}`} onClick={() => setWhen(addDays(Date.now(), -1))}>أمس</button>
            <label class={`chip ${dayKind === 'other' ? 'on' : ''} ${inc ? '' : 'exp'}`} style="position:relative">
              <Calendar size={16} /> {dayKind === 'other' ? isoDate(when) : 'تاريخ آخر'}
              <input type="date" value={isoDate(when)} max={isoDate(Date.now())} aria-label="اختيار تاريخ"
                style="position:absolute;inset:0;opacity:0" onChange={(e) => e.currentTarget.value && setWhen(fromIso(e.currentTarget.value, Date.now()))} />
            </label>
          </div>
        </div>

        <div class="field">
          <label>ملاحظة</label>
          <textarea class="input" value={note} onInput={(e) => setNote(e.currentTarget.value)} placeholder="اختياري" />
        </div>

        <button class={`btn ${inc ? '' : 'expense'}`} onClick={save}>{tx ? 'حفظ التعديل' : inc ? 'حفظ الوارد' : 'حفظ المصروف'}</button>
        {tx && <><div style="height:10px" /><button class="btn danger" onClick={() => setConfirmDel(true)}><Trash2 size={18} /> حذف العملية</button></>}
      </div>

      {newWorker && <NewWorkerDialog onClose={() => setNewWorker(false)} onSaved={(id) => { setWorkerId(id); setNewWorker(false); }} />}
      {confirmDel && (
        <Dialog title="حذف العملية؟" onClose={() => setConfirmDel(false)} actions={<>
          <button class="btn expense" onClick={async () => { await store.deleteTx(tx.id); store.toast('انحذفت العملية'); onClose(); }}>احذف</button>
          <button class="btn outline" onClick={() => setConfirmDel(false)}>إلغاء</button>
        </>}><p class="muted">ما تكدر تتراجع بعد الحذف.</p></Dialog>
      )}
    </div>
  );
}

export function NewWorkerDialog({ worker, onClose, onSaved }) {
  const [name, setName] = useState(worker?.name || '');
  const [phone, setPhone] = useState(worker?.phone || '');
  const [note, setNote] = useState(worker?.note || '');
  const save = async () => {
    if (!name.trim()) return;
    const id = await store.saveWorker({ id: worker?.id, name: name.trim(), phone: phone.trim(), note: note.trim() });
    onSaved?.(id);
  };
  return (
    <Dialog title={worker ? 'تعديل العاملة' : 'عاملة جديدة'} onClose={onClose} actions={<>
      <button class="btn" disabled={!name.trim()} onClick={save}>حفظ</button>
      <button class="btn outline" onClick={onClose}>إلغاء</button>
    </>}>
      <div class="field"><label>الاسم</label><input class="input" value={name} onInput={(e) => setName(e.currentTarget.value)} autofocus /></div>
      <div class="field"><label>الهاتف</label><input class="input ltr" inputmode="tel" value={phone} onInput={(e) => setPhone(e.currentTarget.value)} placeholder="اختياري" /></div>
      <div class="field"><label>ملاحظة</label><input class="input" value={note} onInput={(e) => setNote(e.currentTarget.value)} placeholder="اختياري" /></div>
    </Dialog>
  );
}
