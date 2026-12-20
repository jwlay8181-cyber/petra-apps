import { h } from 'preact';
import { useState, useRef } from 'preact/hooks';
import { store } from '../store.js';
import { Search, X, Users, UserPlus, ListChecks, Trash2, CircleCheck, Circle, UserRound } from 'lucide-preact';
import { useStore, TopBar, Photo, StatusChip, Empty, Dialog, useFileUrl } from './common.jsx';
import { STATUSES, STATUS_AR, displayName } from '../domain/model.js';
import { nationalityArabic } from '../domain/mrz.js';
import { haptic } from '../platform.js';

const norm = (s) => String(s ?? '').toLowerCase().replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');

/** ضغطة مطولة (نص ثانية) على السطر. */
function useLongPress(onLong) {
  const t = useRef(null), fired = useRef(false), start = useRef(null);
  const clear = () => { clearTimeout(t.current); t.current = null; };
  return {
    fired,
    handlers: {
      onPointerDown: (e) => { fired.current = false; start.current = [e.clientX, e.clientY]; clear(); t.current = setTimeout(() => { fired.current = true; onLong(); }, 500); },
      onPointerMove: (e) => { if (start.current && Math.hypot(e.clientX - start.current[0], e.clientY - start.current[1]) > 10) clear(); },
      onPointerUp: clear, onPointerCancel: clear, onPointerLeave: clear,
      onContextMenu: (e) => e.preventDefault(),
    },
  };
}

// خانة عاملة بشكل أيقونة (مربع مدور مثل أيقونات الآيفون) والاسم جوه
function Row({ w, selecting, selected, onOpen, onToggle, onLong }) {
  const lp = useLongPress(onLong);
  const u = useFileUrl(w.photo);
  return (
    <button class={`wtile ${selected ? 'sel' : ''}`} {...lp.handlers}
      onClick={() => { if (lp.fired.current) return; selecting ? onToggle() : onOpen(); }}>
      <div class="wpic">
        {u ? <img src={u} alt="" /> : <UserRound size={40} />}
        {selecting && <span class="wcheck">{selected ? <CircleCheck size={26} color="var(--expense)" fill="#fff" /> : <Circle size={26} color="#fff" />}</span>}
        {!selecting && <span class={`wstatus schip ${w.status}`}>{STATUS_AR[w.status] ?? w.status}</span>}
      </div>
      <div class="wname ellipsis" dir="auto">{displayName(w)}</div>
      <div class="wsub ellipsis">{w.nationality ? nationalityArabic(w.nationality) : <span class="ltr">{w.passportNo || '—'}</span>}</div>
    </button>
  );
}

export function Workers({ openWorker, addWorker }) {
  const data = useStore((s) => s.data);
  const [q, setQ] = useState('');
  const [st, setSt] = useState('ALL');
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState(() => new Set());
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const qq = norm(q.trim());
  const list = data.workers
    .filter((w) => st === 'ALL' || w.status === st)
    .filter((w) => !qq || [w.nameEn, w.nameAr, w.passportNo, w.nationality, nationalityArabic(w.nationality), w.phone].some((x) => norm(x).includes(qq)))
    .sort((a, b) => displayName(a).localeCompare(displayName(b), 'ar'));
  const counts = Object.fromEntries(STATUSES.map((s) => [s, data.workers.filter((w) => w.status === s).length]));
  const toggle = (id) => { const n = new Set(sel); n.has(id) ? n.delete(id) : n.add(id); setSel(n); };
  const startSelect = (id) => { haptic('light'); setSelecting(true); setSel(new Set(id != null ? [id] : [])); };
  const stop = () => { setSelecting(false); setSel(new Set()); };
  const chosen = data.workers.filter((w) => sel.has(w.id));
  const docsCount = data.documents.filter((d) => sel.has(d.workerId)).length;
  const allShown = list.length > 0 && list.every((w) => sel.has(w.id));
  const remove = async () => {
    setBusy(true);
    for (const w of chosen) await store.deleteWorker(w.id);
    setBusy(false); setConfirm(false); stop();
    store.toast(chosen.length === 1 ? 'انحذف الملف' : `انحذفت ${chosen.length} ملفات`);
  };
  return (
    <div class="screen">
      {selecting
        ? <TopBar title={sel.size ? `محدد ${sel.size}` : 'اختار العاملات'} sub="تحديد للحذف">
            <button class="circle" aria-label="إلغاء التحديد" onClick={stop}><X size={20} /></button>
          </TopBar>
        : <TopBar title="العاملات" sub={`${data.workers.length} عاملة`}>
            {data.workers.length > 0 && <button class="circle" aria-label="تحديد" onClick={() => startSelect(null)}><ListChecks size={20} /></button>}
            <button class="circle" aria-label="إضافة عاملة" onClick={addWorker}><UserPlus size={20} /></button>
          </TopBar>}
      <div class="searchbox"><Search size={18} color="var(--income)" /><input placeholder="ابحث بالاسم، رقم الجواز، الجنسية" value={q} onInput={(e) => setQ(e.currentTarget.value)} />{q && <button aria-label="مسح" onClick={() => setQ('')}><X size={18} /></button>}</div>
      <div class="chips" style="overflow-x:auto;flex-wrap:nowrap;padding-bottom:6px;margin-bottom:6px">
        {selecting && list.length > 0 && <button class="chip" onClick={() => setSel(allShown ? new Set() : new Set([...sel, ...list.map((w) => w.id)]))}>{allShown ? 'شيل التحديد' : 'تحديد الكل'}</button>}
        <button class={`chip ${st === 'ALL' ? 'on' : ''}`} onClick={() => setSt('ALL')}>الكل</button>
        {STATUSES.filter((s) => counts[s]).map((s) => <button key={s} class={`chip ${st === s ? 'on' : ''}`} onClick={() => setSt(s)}>{STATUS_AR[s]} {counts[s]}</button>)}
      </div>
      {!selecting && data.workers.length > 0 && <div class="faint" style="font-size:12px;margin:-2px 4px 8px">اضغط مطولاً على عاملة حتى تحذفها من هنا</div>}
      {!list.length && <Empty icon={Users} title={data.workers.length ? 'ماكو نتائج' : 'ماكو عاملات بعد'} text={data.workers.length ? 'غيّر البحث' : 'استورد جوازات من الرئيسية أو ضيف عاملة'} />}
      <div class="wgrid">{list.map((w) => <Row key={w.id} w={w} selecting={selecting} selected={sel.has(w.id)} onOpen={() => openWorker(w.id)} onToggle={() => toggle(w.id)} onLong={() => (selecting ? toggle(w.id) : startSelect(w.id))} />)}</div>
      {selecting && <div class="sticky-bottom"><button class="btn expense" disabled={!sel.size} onClick={() => setConfirm(true)}><Trash2 size={18} /> حذف {sel.size ? `(${sel.size})` : ''}</button></div>}
      {confirm && (
        <Dialog title={chosen.length === 1 ? `حذف ${displayName(chosen[0])}؟` : `حذف ${chosen.length} عاملات؟`} onClose={() => !busy && setConfirm(false)} actions={<>
          <button class="btn expense" disabled={busy} onClick={remove}>{busy ? 'لحظة…' : 'احذف'}</button>
          <button class="btn outline" disabled={busy} onClick={() => setConfirm(false)}>إلغاء</button>
        </>}><p class="muted">ينحذف {chosen.length === 1 ? 'الملف' : 'الملفات'} ويا كل المستندات ({docsCount} مستند). ما تكدر تتراجع، إلا إذا عندك نسخة احتياطية.</p></Dialog>
      )}
    </div>
  );
}
