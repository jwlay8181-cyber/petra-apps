import { h } from 'preact';
import { shareFile } from '../platform.js';
import { useState, useEffect, useRef } from 'preact/hooks';
import { store } from '../store.js';
import { ArrowRight, Pencil, Trash2, Plus, FileText, Share2, X, Phone, Upload, Camera, ImagePlus } from 'lucide-preact';
import { useStore, Photo, StatusChip, ExpBadge, Dialog, Empty, useFileUrl, DateField } from './common.jsx';
import { STATUSES, STATUS_AR, DOC_TYPES, displayName } from '../domain/model.js';
import { nationalityArabic, NATIONALITY_CODES } from '../domain/mrz.js';
import { arDate, isDate, yearsBetween, todayIso } from '../domain/dates.js';
import pdfjs from '../scan/pdf.js';

export function WorkerDetail({ id, onBack }) {
  const data = useStore((s) => s.data);
  const [edit, setEdit] = useState(false);
  const [del, setDel] = useState(false);
  const [addDoc, setAddDoc] = useState(null); // نوع المستند المختار مسبقاً، أو '' بدون نوع
  const [photoMenu, setPhotoMenu] = useState(false);
  const [view, setView] = useState(null);
  const w = data.workers.find((x) => x.id === id);
  if (!w) return null;
  const docs = data.documents.filter((x) => x.workerId === id).sort((a, b) => order(a.type) - order(b.type) || b.createdAt - a.createdAt);
  const sponsor = data.sponsors.find((s) => s.id === w.sponsorId);
  const kv = [
    ['رقم الجواز', w.passportNo, true], ['الجنسية', w.nationality && nationalityArabic(w.nationality)], [w.birthDate ? `المواليد · العمر ${yearsBetween(w.birthDate, todayIso())}` : 'المواليد', w.birthDate && arDate(w.birthDate)],
    ['إصدار الجواز', w.passportIssue && arDate(w.passportIssue)], ['انتهاء الجواز', w.passportExpiry && arDate(w.passportExpiry)],
    ['تاريخ الدخول', w.entryDate && arDate(w.entryDate)], ['انتهاء الدخول', w.entryExpiry && arDate(w.entryExpiry)], ['الكفيل', sponsor && (sponsor.nameAr || sponsor.nameEn)],
  ].filter((x) => x[1]);
  return (
    <div class="overlay">
      <div class="screen plain stagger">
        <div class="top" style="align-items:center">
          <button class="circle" aria-label="رجوع" onClick={onBack}><ArrowRight size={20} /></button>
          <div class="actions">
            <button class="circle" aria-label="تعديل" onClick={() => setEdit(true)}><Pencil size={18} /></button>
            <button class="circle" aria-label="حذف" onClick={() => setDel(true)}><Trash2 size={18} /></button>
          </div>
        </div>
        <div class="row" style="gap:14px;margin-bottom:14px;align-items:flex-start">
          <button class="photo-edit" aria-label="تغيير الصورة" onClick={() => setPhotoMenu(true)}><Photo name={w.photo} big /><span class="badge"><Camera size={14} /></span></button>
          <div class="grow" style="min-width:0">
            <div style="font-size:22px;font-weight:700;line-height:1.3;text-align:right" dir="auto">{displayName(w)}</div>
            {w.nameAr && <div class="muted">{w.nameEn}</div>}
            <div style="margin:6px 0"><StatusChip s={w.status} /></div>
            <ExpBadge date={w.passportExpiry} prefix="الجواز ينتهي" />
            {w.entryExpiry && <div style="margin-top:4px"><ExpBadge date={w.entryExpiry} prefix="الدخول ينتهي" /></div>}
            {w.phone && <div><a class="ltr" href={`tel:${w.phone}`} style="color:var(--income);display:inline-flex;gap:4px;align-items:center"><Phone size={14} />{w.phone}</a></div>}
          </div>
        </div>
        <div class="chips" style="overflow-x:auto;flex-wrap:nowrap;padding-bottom:6px">
          {STATUSES.map((s) => <button key={s} class={`chip ${w.status === s ? 'on' : ''}`} onClick={() => store.saveWorker({ id, status: s })}>{STATUS_AR[s]}</button>)}
        </div>
        {kv.length > 0 && <div class="grid2" style="margin-top:8px">{kv.map(([k, v, ltr]) => <div class="kv" key={k}><small>{k}</small><b class={ltr ? 'ltr' : ''} style={ltr ? 'text-align:right' : ''}>{v}</b></div>)}</div>}
        <Notes key={id} w={w} />
        <div class="section-title">المستندات <small>{docs.length}</small></div>
        <div class="chips quick-docs">{QUICK_DOCS.map(([t, label]) => <button key={t} class="chip" onClick={() => setAddDoc(t)}><Plus size={14} />{label}</button>)}</div>
        <div class="docs">
          <button class="doc" onClick={() => setAddDoc('')} style="border-style:dashed;align-items:center;justify-content:center;min-height:150px;color:var(--income)"><Plus size={30} /><span style="font-weight:600">إضافة مستند</span></button>
          {docs.map((d) => <DocCard key={d.id} d={d} onOpen={() => setView(d)} />)}
        </div>
      </div>
      {edit && <WorkerForm worker={w} onClose={() => setEdit(false)} />}
      {addDoc != null && <AddDocument workerId={id} initialType={addDoc || undefined} onClose={() => setAddDoc(null)} />}
      {photoMenu && <PhotoMenu w={w} onClose={() => setPhotoMenu(false)} />}
      {view && <Viewer doc={view} onClose={() => setView(null)} />}
      {del && (
        <Dialog title={`حذف ${displayName(w)}؟`} onClose={() => setDel(false)} actions={<>
          <button class="btn expense" onClick={async () => { await store.deleteWorker(id); store.toast('انحذف الملف'); onBack(); }}>احذف</button>
          <button class="btn outline" onClick={() => setDel(false)}>إلغاء</button>
        </>}><p class="muted">ينحذف الملف ويا كل مستنداتها ({docs.length}). ما تكدر تتراجع.</p></Dialog>
      )}
    </div>
  );
}
// أزرار سريعة بملف العاملة للمستندات اللي تنضاف أكثر شي
const QUICK_DOCS = [['VISA', 'سمة الدخول'], ['MEDICAL', 'الفحص الطبي'], ['CONTRACT', 'العقد'], ['RESIDENCE', 'الإقامة'], ['OTHER', 'مستند آخر']];

// ملاحظات العاملة: تنكتب بالملف مباشرة وتنحفظ وحدها
function Notes({ w }) {
  const [v, setV] = useState(w.notes || '');
  const [saved, setSaved] = useState(true);
  const t = useRef();
  useEffect(() => () => clearTimeout(t.current), []);
  useEffect(() => { if (saved) setV(w.notes || ''); }, [w.notes]); // تعديل من نموذج الملف
  const save = async (text) => { clearTimeout(t.current); if (text === (w.notes || '')) { setSaved(true); return; } await store.saveWorker({ id: w.id, notes: text }); setSaved(true); };
  return (
    <div class="card notes-card" style="margin-top:10px">
      <div class="row" style="justify-content:space-between"><small class="muted">ملاحظات</small><small class="faint">{saved ? (v ? 'محفوظة' : '') : 'يحفظ…'}</small></div>
      <textarea class="input" rows={3} placeholder="اكتب أي ملاحظة عن العاملة…" value={v}
        onInput={(e) => { const x = e.currentTarget.value; setV(x); setSaved(false); clearTimeout(t.current); t.current = setTimeout(() => save(x), 800); }}
        onBlur={() => save(v)} />
    </div>
  );
}

// تغيير الصورة الشخصية: تنصغر لـ 720 بكسل JPEG حتى ما تاخذ مساحة
async function shrinkImage(file, max = 720) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('الصورة ما تنفتح')); i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85));
    return new Uint8Array(await blob.arrayBuffer());
  } finally { URL.revokeObjectURL(url); }
}
function PhotoMenu({ w, onClose }) {
  const cam = useRef(), lib = useRef();
  const [busy, setBusy] = useState(false);
  const setPhoto = async (bytes) => {
    const old = w.photo;
    const name = bytes ? await store.putFile(bytes) : '';
    await store.saveWorker({ id: w.id, photo: name });
    if (old && old !== name && !store.state.data.documents.some((d) => d.storedName === old)) await store.deleteFile(old);
  };
  const onFile = async (e) => {
    const f = e.currentTarget.files[0]; e.currentTarget.value = ''; if (!f) return;
    setBusy(true);
    try { await setPhoto(await shrinkImage(f)); store.toast('تغيرت الصورة'); onClose(); } catch (err) { store.toast('ما تغيرت: ' + err.message); } finally { setBusy(false); }
  };
  return (
    <Dialog title="الصورة الشخصية" onClose={() => !busy && onClose()} actions={<button class="btn outline" disabled={busy} onClick={onClose}>إلغاء</button>}>
      <input ref={cam} type="file" accept="image/*" capture="environment" style="display:none" onChange={onFile} />
      <input ref={lib} type="file" accept="image/*" style="display:none" onChange={onFile} />
      <div class="grid2">
        <button class="drop" disabled={busy} onClick={() => cam.current.click()}><Camera size={28} /><b>تصوير</b></button>
        <button class="drop" disabled={busy} onClick={() => lib.current.click()}><ImagePlus size={28} /><b>من الصور</b></button>
      </div>
      {w.photo && <button class="btn outline expense-text" style="margin-top:10px" disabled={busy} onClick={async () => { setBusy(true); await setPhoto(null); store.toast('انشالت الصورة'); onClose(); }}>شيل الصورة</button>}
      {busy && <div class="muted" style="margin-top:8px;text-align:center">لحظة…</div>}
    </Dialog>
  );
}

const ORDER = ['PASSPORT', 'VISA', 'ENTRY_STAMP', 'CONTRACT', 'RESIDENCE', 'MEDICAL', 'SPONSOR_ID', 'PHOTO', 'OTHER', 'PAGE'];
const order = (t) => ORDER.indexOf(t);

function DocCard({ d, onOpen }) {
  const img = d.mime.startsWith('image/');
  const u = useFileUrl(img ? d.storedName : null, d.mime);
  return (
    <button class="doc" onClick={onOpen}>
      <div class="thumb">{img && u ? <img src={u} alt="" /> : <FileText size={34} />}</div>
      <div class="meta"><b>{DOC_TYPES[d.type]}</b>{d.number && <div class="muted ltr" style="text-align:right">{d.number}</div>}<ExpBadge date={d.expiryDate} /></div>
    </button>
  );
}

// ------------------------------------------------------------ عرض المستند
export function Viewer({ doc, onClose }) {
  const [bytes, setBytes] = useState(null);
  const [edit, setEdit] = useState(false);
  const [del, setDel] = useState(false);
  const body = useRef();
  const isImg = doc.mime.startsWith('image/');
  const u = useFileUrl(isImg ? doc.storedName : null, doc.mime);
  useEffect(() => { store.getFile(doc.storedName).then(setBytes); }, [doc.storedName]);
  useEffect(() => {
    if (isImg || !bytes || !body.current) return;
    let stop = false; let task;
    (async () => {
      try {
        task = pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false }); const pdf = await task.promise;
        for (let i = 1; i <= pdf.numPages && !stop; i++) {
          const p = await pdf.getPage(i); const vp1 = p.getViewport({ scale: 1 });
          const vp = p.getViewport({ scale: Math.min(3, (body.current.clientWidth * 2) / vp1.width) });
          const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
          await p.render({ canvasContext: c.getContext('2d'), viewport: vp, canvas: c }).promise;
          if (!stop) body.current.appendChild(c);
        }
      } catch { store.toast('ما گدرت أفتح الملف'); }
    })();
    return () => { stop = true; task?.destroy(); };
  }, [bytes]);
  const share = async () => {
    const ext = isImg ? 'jpg' : 'pdf';
    const name = `${DOC_TYPES[doc.type]}${doc.number ? ' ' + doc.number : ''}.${ext}`.replace(/[\\/:*?"<>|]/g, ' ');
    await shareFile(bytes, name, doc.mime);
  };
  return (
    <div class="viewer">
      <div class="bar">
        <button class="circle" aria-label="إغلاق" onClick={onClose}><X size={20} /></button>
        <div class="grow"><b>{doc.title || DOC_TYPES[doc.type]}</b><div style="font-size:12px;opacity:.7">{doc.fileName}</div></div>
        <button class="circle" aria-label="مشاركة" disabled={!bytes} onClick={share}><Share2 size={18} /></button>
        <button class="circle" aria-label="تعديل" onClick={() => setEdit(true)}><Pencil size={18} /></button>
        <button class="circle" aria-label="حذف" onClick={() => setDel(true)}><Trash2 size={18} /></button>
      </div>
      <div class="body" ref={body}>{isImg && u && <img src={u} alt="" />}</div>
      {edit && <DocForm doc={doc} onClose={() => setEdit(false)} />}
      {del && <Dialog title="حذف المستند؟" onClose={() => setDel(false)} actions={<>
        <button class="btn expense" onClick={async () => { await store.deleteDocument(doc.id); store.toast('انحذف المستند'); onClose(); }}>احذف</button>
        <button class="btn outline" onClick={() => setDel(false)}>إلغاء</button></>} />}
    </div>
  );
}

// ------------------------------------------------------------ نماذج
function DateInput({ value, onChange }) {
  return <DateField cls="input" value={value} onChange={onChange} />;
}
const TYPES_FOR_ADD = ['PASSPORT', 'VISA', 'CONTRACT', 'RESIDENCE', 'MEDICAL', 'ENTRY_STAMP', 'SPONSOR_ID', 'PHOTO', 'OTHER'];

function DocForm({ doc, onClose }) {
  const [d, setD] = useState({ ...doc });
  const set = (k) => (v) => setD({ ...d, [k]: v });
  return (
    <Dialog title="معلومات المستند" onClose={onClose} actions={<>
      <button class="btn" onClick={async () => { await store.saveDocument(d); store.toast('انحفظ'); onClose(); }}>حفظ</button>
      <button class="btn outline" onClick={onClose}>إلغاء</button></>}>
      <div class="field"><label>النوع</label><select class="input" value={d.type} onChange={(e) => set('type')(e.currentTarget.value)}>{Object.entries(DOC_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      <div class="field"><label>العنوان</label><input class="input" value={d.title} onInput={(e) => set('title')(e.currentTarget.value)} /></div>
      <div class="field"><label>الرقم</label><input class="input ltr" value={d.number} onInput={(e) => set('number')(e.currentTarget.value)} /></div>
      <div class="grid2"><div class="field"><label>الإصدار</label><DateInput value={d.issueDate} onChange={set('issueDate')} /></div><div class="field"><label>الانتهاء</label><DateInput value={d.expiryDate} onChange={set('expiryDate')} /></div></div>
    </Dialog>
  );
}

export function AddDocument({ workerId, sponsorId, initialType, onClose }) {
  const [file, setFile] = useState(null);
  const [type, setType] = useState(initialType || (sponsorId && !workerId ? 'SPONSOR_ID' : 'CONTRACT'));
  const [number, setNumber] = useState(''); const [issue, setIssue] = useState(null); const [expiry, setExpiry] = useState(null);
  const [busy, setBusy] = useState(false);
  const pick = useRef(), cam = useRef();
  const save = async () => {
    setBusy(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const mime = file.type || (/\.pdf$/i.test(file.name) ? 'application/pdf' : 'image/jpeg');
      await store.addDocument({ type, workerId: workerId ?? null, sponsorId: sponsorId ?? null, title: DOC_TYPES[type], fileName: file.name, mime, number: number.trim(), issueDate: issue, expiryDate: expiry, source: 'MANUAL' }, bytes);
      store.toast('انضاف المستند'); store.celebrate('doc'); onClose();
    } catch (e) { store.toast('ما انحفظ: ' + e.message); } finally { setBusy(false); }
  };
  return (
    <div class="overlay">
      <div class="screen plain">
        <div class="top" style="align-items:center"><div class="titles"><h1 style="font-size:20px">{initialType ? `إضافة ${DOC_TYPES[initialType]}` : 'إضافة مستند'}</h1></div><div class="actions"><button class="circle" aria-label="إغلاق" onClick={onClose}><X size={20} /></button></div></div>
        <input ref={pick} type="file" accept="application/pdf,image/*" style="display:none" onChange={(e) => setFile(e.currentTarget.files[0] || null)} />
        <input ref={cam} type="file" accept="image/*" capture="environment" style="display:none" onChange={(e) => setFile(e.currentTarget.files[0] || null)} />
        <div class="grid2">
          <button class="drop" onClick={() => cam.current.click()}><Camera size={30} /><b>تصوير</b></button>
          <button class="drop" onClick={() => pick.current.click()}><Upload size={30} /><b>من الملفات</b></button>
        </div>
        {file && <div class="item" style="margin-top:10px"><span class="ic inc"><FileText size={20} /></span><div class="grow ellipsis">{file.name}</div></div>}
        <div class="field" style="margin-top:14px"><label>نوع المستند</label>
          <div class="chips">{TYPES_FOR_ADD.map((t) => <button key={t} class={`chip ${type === t ? 'on' : ''}`} onClick={() => setType(t)}>{DOC_TYPES[t]}</button>)}</div></div>
        <div class="field"><label>الرقم</label><input class="input ltr" value={number} onInput={(e) => setNumber(e.currentTarget.value)} placeholder="اختياري" /></div>
        <div class="grid2"><div class="field"><label>تاريخ الإصدار</label><DateInput value={issue} onChange={setIssue} /></div><div class="field"><label>تاريخ الانتهاء</label><DateInput value={expiry} onChange={setExpiry} /></div></div>
        <button class="btn" disabled={!file || busy} onClick={save}>{busy ? 'لحظة…' : 'حفظ المستند'}</button>
      </div>
    </div>
  );
}

export function WorkerForm({ worker, onClose, onSaved }) {
  const data = useStore((s) => s.data);
  const [w, setW] = useState(worker ? { ...worker } : { nameEn: '', nameAr: '', passportNo: '', nationality: '', birthDate: null, sex: 'F', passportIssue: null, passportExpiry: null, birthPlace: '', entryDate: null, entryExpiry: null, entryPort: '', phone: '', notes: '', sponsorId: null, status: 'NEW' });
  const set = (k) => (v) => setW({ ...w, [k]: v });
  const inp = (k, ltr) => <input class={`input ${ltr ? 'ltr' : ''}`} value={w[k] ?? ''} onInput={(e) => set(k)(e.currentTarget.value)} />;
  const ok = (w.nameEn || w.nameAr || '').trim().length > 0;
  return (
    <div class="overlay">
      <div class="screen plain">
        <div class="top" style="align-items:center"><div class="titles"><h1 style="font-size:20px">{worker ? 'تعديل الملف' : 'عاملة جديدة'}</h1></div><div class="actions"><button class="circle" aria-label="إغلاق" onClick={onClose}><X size={20} /></button></div></div>
        <div class="field"><label>الاسم بالعربي (يظهر بالقائمة)</label>{inp('nameAr')}</div>
        <div class="field"><label>الاسم (إنكليزي كما بالجواز)</label>{inp('nameEn', true)}</div>
        <div class="field"><label>رقم الهاتف</label><input class="input ltr" inputmode="tel" value={w.phone} onInput={(e) => set('phone')(e.currentTarget.value)} /></div>
        <div class="grid2">
          <div class="field"><label>رقم الجواز</label>{inp('passportNo', true)}</div>
          <div class="field"><label>الجنسية</label><select class="input" value={w.nationality} onChange={(e) => set('nationality')(e.currentTarget.value)}>
            <option value="">—</option>{NATIONALITY_CODES.map((c) => <option key={c} value={c}>{nationalityArabic(c)}</option>)}{w.nationality && !NATIONALITY_CODES.includes(w.nationality) && <option value={w.nationality}>{w.nationality}</option>}</select></div>
        </div>
        <div class="field"><label>المواليد</label><DateInput value={w.birthDate} onChange={set('birthDate')} /></div>
        <div class="grid2">
          <div class="field"><label>إصدار الجواز</label><DateInput value={w.passportIssue} onChange={set('passportIssue')} /></div>
          <div class="field"><label>انتهاء الجواز</label><DateInput value={w.passportExpiry} onChange={set('passportExpiry')} /></div>
        </div>
        <div class="grid2">
          <div class="field"><label>تاريخ الدخول</label><DateInput value={w.entryDate} onChange={set('entryDate')} /></div>
          <div class="field"><label>انتهاء الدخول</label><DateInput value={w.entryExpiry} onChange={set('entryExpiry')} /></div>
        </div>
        <div class="field"><label>الكفيل</label><select class="input" value={w.sponsorId ?? ''} onChange={(e) => set('sponsorId')(e.currentTarget.value ? +e.currentTarget.value : null)}>
          <option value="">بدون</option>{data.sponsors.map((s) => <option key={s.id} value={s.id}>{s.nameAr || s.nameEn}</option>)}</select></div>
        <div class="field"><label>ملاحظات</label><textarea class="input" value={w.notes} onInput={(e) => set('notes')(e.currentTarget.value)} /></div>
        <button class="btn" disabled={!ok} onClick={async () => { const id = await store.saveWorker(w); store.toast('انحفظ الملف'); onSaved?.(id); onClose(); }}>حفظ</button>
      </div>
    </div>
  );
}
