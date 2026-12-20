import { h } from 'preact';
import { useState } from 'preact/hooks';
import { store } from '../store.js';
import { UserPlus, ArrowRight, Pencil, Trash2, X, Contact, Phone, Plus, FileText } from 'lucide-preact';
import { useStore, TopBar, Empty, Dialog, Photo, StatusChip, initials, useFileUrl } from './common.jsx';
import { displayName, DOC_TYPES } from '../domain/model.js';
import { AddDocument, Viewer } from './Worker.jsx';

export function Sponsors({ openSponsor }) {
  const data = useStore((s) => s.data);
  const [adding, setAdding] = useState(false);
  const list = [...data.sponsors].sort((a, b) => (a.nameAr || a.nameEn).localeCompare(b.nameAr || b.nameEn, 'ar'));
  return (
    <div class="screen stagger">
      <TopBar title="الكفلاء" sub={`${data.sponsors.length} كفيل`}><button class="circle" aria-label="إضافة كفيل" onClick={() => setAdding(true)}><UserPlus size={20} /></button></TopBar>
      {!list.length && <div class="card"><Empty icon={Contact} title="ماكو كفلاء بعد" text="ضيف كفيل واربطه بالعاملة من ملفها" /></div>}
      {list.map((s) => {
        const n = data.workers.filter((w) => w.sponsorId === s.id).length;
        return (
          <button key={s.id} class="item" onClick={() => openSponsor(s.id)}>
            <span class="avatar-l" style="background:rgba(217,184,119,.15);color:var(--gold-text)">{initials(s.nameAr || s.nameEn)}</span>
            <div class="grow" style="min-width:0"><div style="font-weight:600" class="ellipsis">{s.nameAr || s.nameEn}</div><div class="muted ellipsis">{[s.phone, n ? `${n} عاملة` : ''].filter(Boolean).join(' · ') || '—'}</div></div>
          </button>
        );
      })}
      {adding && <SponsorForm onClose={() => setAdding(false)} />}
    </div>
  );
}

function SponsorForm({ sponsor, onClose }) {
  const [s, setS] = useState(sponsor ? { ...sponsor } : { nameAr: '', nameEn: '', nationalId: '', phone: '', address: '', notes: '' });
  const f = (k, label, ltr, mode) => <div class="field"><label>{label}</label><input class={`input ${ltr ? 'ltr' : ''}`} inputmode={mode} value={s[k]} onInput={(e) => setS({ ...s, [k]: e.currentTarget.value })} /></div>;
  return (
    <Dialog title={sponsor ? 'تعديل الكفيل' : 'كفيل جديد'} onClose={onClose} actions={<>
      <button class="btn" disabled={!(s.nameAr || s.nameEn).trim()} onClick={async () => { await store.saveSponsor(s); store.toast('انحفظ'); onClose(); }}>حفظ</button>
      <button class="btn outline" onClick={onClose}>إلغاء</button></>}>
      {f('nameAr', 'الاسم')}{f('nameEn', 'الاسم بالإنكليزي', true)}{f('nationalId', 'رقم الهوية', true, 'numeric')}{f('phone', 'الهاتف', true, 'tel')}{f('address', 'العنوان')}{f('notes', 'ملاحظات')}
    </Dialog>
  );
}

export function SponsorDetail({ id, onBack, openWorker }) {
  const data = useStore((s) => s.data);
  const [edit, setEdit] = useState(false); const [del, setDel] = useState(false); const [add, setAdd] = useState(false); const [view, setView] = useState(null);
  const s = data.sponsors.find((x) => x.id === id);
  if (!s) return null;
  const workers = data.workers.filter((w) => w.sponsorId === id);
  const docs = data.documents.filter((d) => d.sponsorId === id && !d.workerId);
  return (
    <div class="overlay">
      <div class="screen plain stagger">
        <div class="top" style="align-items:center">
          <button class="circle" aria-label="رجوع" onClick={onBack}><ArrowRight size={20} /></button>
          <div class="actions"><button class="circle" aria-label="تعديل" onClick={() => setEdit(true)}><Pencil size={18} /></button><button class="circle" aria-label="حذف" onClick={() => setDel(true)}><Trash2 size={18} /></button></div>
        </div>
        <div style="font-size:24px;font-weight:700">{s.nameAr || s.nameEn}</div>
        {s.nameAr && s.nameEn && <div class="muted ltr" style="text-align:right">{s.nameEn}</div>}
        <div class="grid2" style="margin-top:12px">
          {[['رقم الهوية', s.nationalId], ['الهاتف', s.phone], ['العنوان', s.address], ['ملاحظات', s.notes]].filter((x) => x[1]).map(([k, v]) => <div class="kv" key={k}><small>{k}</small><b>{v}</b></div>)}
        </div>
        {s.phone && <a class="btn ghost" style="margin-top:10px" href={`tel:${s.phone}`}><Phone size={18} /> اتصال</a>}
        <div class="section-title">العاملات <small>{workers.length}</small></div>
        {!workers.length && <div class="muted">اربط عاملة بهذا الكفيل من ملفها (تعديل ← الكفيل).</div>}
        {workers.map((w) => <button key={w.id} class="item" onClick={() => openWorker(w.id)}><Photo name={w.photo} /><div class="grow ellipsis" style="font-weight:600;text-align:right" dir="auto">{displayName(w)}</div><StatusChip s={w.status} /></button>)}
        <div class="section-title">مستندات الكفيل <small>{docs.length}</small></div>
        <div class="docs">
          <button class="doc" onClick={() => setAdd(true)} style="border-style:dashed;align-items:center;justify-content:center;min-height:120px;color:var(--income)"><Plus size={28} /><span style="font-weight:600">إضافة مستند</span></button>
          {docs.map((d) => <SDoc key={d.id} d={d} onOpen={() => setView(d)} />)}
        </div>
      </div>
      {edit && <SponsorForm sponsor={s} onClose={() => setEdit(false)} />}
      {add && <AddDocument sponsorId={id} onClose={() => setAdd(false)} />}
      {view && <Viewer doc={view} onClose={() => setView(null)} />}
      {del && <Dialog title="حذف الكفيل؟" onClose={() => setDel(false)} actions={<>
        <button class="btn expense" onClick={async () => { await store.deleteSponsor(id); onBack(); }}>احذف</button><button class="btn outline" onClick={() => setDel(false)}>إلغاء</button></>}>
        <p class="muted">العاملات يبقن بس بدون كفيل، ومستندات الكفيل تنحذف.</p></Dialog>}
    </div>
  );
}
function SDoc({ d, onOpen }) {
  const img = d.mime.startsWith('image/'); const u = useFileUrl(img ? d.storedName : null, d.mime);
  return <button class="doc" onClick={onOpen}><div class="thumb">{img && u ? <img src={u} alt="" /> : <FileText size={30} />}</div><div class="meta"><b>{DOC_TYPES[d.type]}</b></div></button>;
}
