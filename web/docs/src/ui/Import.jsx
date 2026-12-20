import { h } from 'preact';
import { keepAwake, isNative } from '../platform.js';
import { useState, useRef, useEffect } from 'preact/hooks';
import { store } from '../store.js';
import { X, FileUp, Camera, FileText, Check, Trash2, WifiOff, ShieldCheck, UserRound } from 'lucide-preact';
import { useStore, Seg, Dialog, DateField } from './common.jsx';
import { PFIELDS, OK, CHECK, MISSING } from '../domain/pagescan.js';
import { nationalityArabic, NATIONALITY_CODES } from '../domain/mrz.js';
const NAT_SORTED = [...NATIONALITY_CODES].sort((a, b) => nationalityArabic(a).localeCompare(nationalityArabic(b), 'ar'));
import { isDate, arDate } from '../domain/dates.js';

// الحقول اللي تنعرض للمراجعة (القراءة تبقى نفسها، بس نعرض اللي يحتاجه المكتب)
// اختيارية = ما تنقرا من الجواز، تنكتب باليد وفراغها ما يعتبر نقص
const OPTIONAL = { NAME_AR: 'الاسم بالعربي', ENTRY_EXPIRY: 'انتهاء الدخول', PHONE: 'رقم الهاتف' };
const REVIEW = ['NAME_AR', 'FULL_NAME', 'PASSPORT_NO', 'NATIONALITY', 'BIRTH_DATE', 'PASSPORT_ISSUE', 'PASSPORT_EXPIRY', 'ENTRY_DATE', 'ENTRY_EXPIRY', 'PHONE']
  .map((key) => PFIELDS.find((f) => f.key === key) ?? { key, ar: OPTIONAL[key], isDate: key === 'ENTRY_EXPIRY', optional: true });
const fieldOf = (d, f) => d.fields[f.key] ?? { text: '', status: f.optional ? 'OPT' : MISSING, note: '' };

let enginePromise = null;
// بالآيفون (تطبيق أصلي) محرك آبل، وبالمتصفح Tesseract
const getEngine = () => (enginePromise ||= (isNative() ? import('../scan/vision.js') : import('../scan/engine.js')).then((m) => m.makeEngine()).catch((e) => { enginePromise = null; throw e; }));

function useBlobUrl(bytes) {
  const [u, setU] = useState(null);
  useEffect(() => { if (!bytes) return; const x = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' })); setU(x); return () => URL.revokeObjectURL(x); }, [bytes]);
  return u;
}

export function Import({ onClose, openWorker }) {
  const data = useStore((s) => s.data);
  const [phase, setPhase] = useState('pick');
  const [files, setFiles] = useState([]);
  const [prog, setProg] = useState(null);
  const [res, setRes] = useState(null);
  const [drafts, setDrafts] = useState([]);
  const [done, setDone] = useState(null);
  const [err, setErr] = useState('');
  const [quit, setQuit] = useState(false);
  const pick = useRef(), cam = useRef(), abort = useRef(null), wake = useRef(null);

  const addFiles = (list) => setFiles([...files, ...[...list].filter((f) => /pdf|image/.test(f.type) || /\.(pdf|jpe?g|png|heic|webp)$/i.test(f.name))]);
  const start = async () => {
    setErr(''); setPhase('scan'); store.busy = true;
    await keepAwake(true);
    abort.current = new AbortController();
    try {
      setProg({ step: isNative() ? 'تجهيز القراءة' : 'تحميل محرك القراءة (أول مرة بس)', page: 0, total: 0 });
      const engine = await getEngine();
      const { scanFiles } = await import('../scan/importer.js');
      const t0 = Date.now();
      const r = await scanFiles(files, engine, data.workers, { onProgress: (p) => setProg({ ...p, t0 }), signal: abort.current.signal });
      setRes(r); setDrafts(r.drafts.map((d) => ({ ...d, fields: { ...d.fields } })));
      setPhase('review');
    } catch (e) {
      if (e?.name === 'AbortError') { setPhase('pick'); } else { setErr('صار خطأ بالقراءة: ' + (e?.message || e)); setPhase('pick'); }
    } finally { store.busy = false; await keepAwake(false); }
  };
  const setField = (i, key, text) => setDrafts(drafts.map((d, k) => (k === i ? { ...d, fields: { ...d.fields, [key]: { text, status: text.trim() ? OK : key in OPTIONAL ? 'OPT' : MISSING, note: d.fields[key]?.note && text === d.fields[key].text ? d.fields[key].note : '' } } } : d)));
  const setAction = (i, action) => setDrafts(drafts.map((d, k) => (k === i ? { ...d, action } : d)));
  const save = async () => {
    setPhase('saving'); store.busy = true;
    try {
      const { commit } = await import('../scan/importer.js');
      const r = await commit(store, drafts, res.pages);
      setDone(r); setPhase('done'); store.celebrate('import');
    } catch (e) { setErr('ما انحفظ: ' + e.message); setPhase('review'); } finally { store.busy = false; }
  };
  const close = () => (phase === 'review' ? setQuit(true) : phase === 'scan' ? (abort.current?.abort(), onClose()) : onClose());

  return (
    <div class="overlay">
      <div class="screen plain">
        <div class="top" style="align-items:center">
          <div class="titles"><small>بدون نت · ما تطلع من الجهاز</small><h1 style="font-size:21px">استيراد جوازات</h1></div>
          <div class="actions"><button class="circle" aria-label="إغلاق" onClick={close}><X size={20} /></button></div>
        </div>

        {phase === 'pick' && <>
          <input ref={pick} type="file" multiple accept="application/pdf,image/*" style="display:none" onChange={(e) => { addFiles(e.currentTarget.files); e.currentTarget.value = ''; }} />
          <input ref={cam} type="file" accept="image/*" capture="environment" style="display:none" onChange={(e) => { addFiles(e.currentTarget.files); e.currentTarget.value = ''; }} />
          <div class="grid2">
            <button class="drop" onClick={() => pick.current.click()}><FileUp size={32} /><b>ملف PDF أو صور</b><small>أي عدد صفحات</small></button>
            <button class="drop" onClick={() => cam.current.click()}><Camera size={32} /><b>تصوير صفحة</b><small>صورة واضحة ومعدولة</small></button>
          </div>
          {files.length > 0 && <div class="files-list">{files.map((f, i) => (
            <div class="item" key={i}><span class="ic inc"><FileText size={20} /></span><div class="grow ellipsis">{f.name}<div class="muted">{(f.size / 1048576).toFixed(1)} MB</div></div>
              <button class="circle" aria-label="شيل" onClick={() => setFiles(files.filter((_, k) => k !== i))}><Trash2 size={16} /></button></div>))}</div>}
          {err && <div class="err" style="margin:10px 0">{err}</div>}
          <div class="card" style="margin-top:14px">
            <div class="row"><WifiOff size={18} color="var(--income)" /><span>القراءة كلها بالجهاز نفسه، تشتغل حتى بدون نت.</span></div>
            <div class="row" style="margin-top:8px"><ShieldCheck size={18} color="var(--income)" /><span>الجوازات ما تنرسل لأي خادم ولا تحتاج أي مفتاح.</span></div>
            <div class="muted" style="margin-top:8px;font-size:13px">{isNative() ? 'القراءة بمحرك آبل الموجود بالآيفون.' : 'الصفحة الوحدة تاخذ تقريباً 10 إلى 20 ثانية.'} بعدها تراجع المعلومات قبل الحفظ.</div>
          </div>
          <div class="sticky-bottom"><button class="btn" disabled={!files.length} onClick={start}>ابدأ القراءة</button></div>
        </>}

        {phase === 'scan' && prog && <div style="text-align:center;padding-top:20px">
          <div class="scan-anim" />
          <h2 style="margin:6px 0">{prog.total ? `صفحة ${prog.page} من ${prog.total}` : 'لحظة…'}</h2>
          <div class="muted">{prog.step}</div>
          {prog.total > 0 && <div class="progress" style="margin:16px 0"><i style={{ width: `${Math.max(3, ((prog.page - 1) / prog.total) * 100)}%`, transition: 'width .5s' }} /></div>}
          {prog.file && <div class="faint ellipsis">{prog.file}</div>}
          <div class="muted" style="margin-top:14px;font-size:13px">خلي الشاشة مفتوحة لحد ما يخلص.</div>
          <button class="btn outline" style="margin-top:18px" onClick={() => abort.current?.abort()}>إيقاف</button>
        </div>}

        {(phase === 'review' || phase === 'saving') && res && <>
          <div class="card tight"><b>{res.pages.length} صفحة · {drafts.length} عاملة</b>
            <div class="muted">راجع الحقول الملونة قبل الحفظ. تگدر تعدل أي حقل.</div>
            <div class="legend"><span><i class="dot OK" style="width:8px;height:8px;border-radius:50%;background:var(--income)" /> مقروء</span><span><i style="width:8px;height:8px;border-radius:50%;background:#F5B54A" /> راجعه</span><span><i style="width:8px;height:8px;border-radius:50%;background:var(--expense)" /> ناقص</span></div>
          </div>
          {!drafts.length && <div class="card"><b>ما لگينا جوازات بهذا الملف</b><div class="muted">تأكد إن الصور واضحة ومعدولة، أو ضيف العاملة يدوياً.</div></div>}
          {drafts.map((d, i) => <DraftCard key={d.key} d={d} i={i} res={res} data={data} setField={setField} setAction={setAction} />)}
          {err && <div class="err">{err}</div>}
          {drafts.length > 0 && <div class="sticky-bottom"><button class="btn" disabled={phase === 'saving'} onClick={save}>{phase === 'saving' ? 'جاري الحفظ…' : `حفظ ${drafts.filter((d) => d.action !== 'SKIP').length} عاملة`}</button></div>}
        </>}

        {phase === 'done' && done && <div style="text-align:center;padding-top:30px">
          <div class="mark" style="margin:0 auto 14px;background:var(--income-bg);color:var(--income)"><Check size={42} /></div>
          <h2>تم الحفظ</h2>
          <p class="muted">{done.created} ملف جديد{done.updated ? ` · ${done.updated} تحديث` : ''}{done.skipped ? ` · ${done.skipped} متخطى` : ''} · {done.docs} مستند</p>
          {done.ids.length === 1 && <button class="btn" onClick={() => { onClose(); openWorker(done.ids[0]); }}>افتح الملف</button>}
          <div style="height:10px" /><button class="btn outline" onClick={onClose}>تمام</button>
        </div>}
      </div>
      {quit && <Dialog title="تطلع بدون حفظ؟" onClose={() => setQuit(false)} actions={<>
        <button class="btn expense" onClick={onClose}>اطلع</button><button class="btn outline" onClick={() => setQuit(false)}>ارجع</button></>}><p class="muted">المعلومات المقروءة راح تروح.</p></Dialog>}
    </div>
  );
}

function DraftCard({ d, i, res, data, setField, setAction }) {
  const photoBytes = d.passportId ? Object.assign({}, ...res.pages.map((p) => p.photos))[d.passportId] : null;
  const u = useBlobUrl(photoBytes);
  const dup = d.duplicateOf ? data.workers.find((w) => w.id === d.duplicateOf) : null;
  const review = REVIEW.filter((f) => !f.optional && fieldOf(d, f).status !== OK).length;
  return (
    <div class={`draft ${d.action === 'SKIP' ? 'skip' : ''}`}>
      <div class="head">
        <div class="photo">{u ? <img src={u} alt="" /> : <UserRound size={22} />}</div>
        <div class="grow" style="min-width:0"><b class="ellipsis" style="display:block;text-align:right" dir="auto">{d.fields.NAME_AR?.text?.trim() || d.fields.FULL_NAME?.text || 'بدون اسم'}</b>
          <div class="muted">{review ? `${review} حقل يحتاج مراجعة` : 'كل الحقول مقروءة'} · صفحة {d.pageIds.map((p) => res.pages.find((x) => x.id === p)?.index + 1).join('، ')}</div></div>
      </div>
      {d.notes.map((n) => <div key={n} class="schip VISA_PENDING" style="margin:0 4px 8px 0">{n}</div>)}
      {dup ? <Seg cls="small" items={[['SKIP', 'تخطي'], ['UPDATE', 'تحديث الموجودة'], ['NEW', 'ملف جديد']]} value={d.action} onChange={(a) => setAction(i, a)} />
        : <Seg cls="small" items={[['NEW', 'حفظ'], ['SKIP', 'تخطي']]} value={d.action} onChange={(a) => setAction(i, a)} />}
      {d.action !== 'SKIP' && <div style="margin-top:8px">{REVIEW.map((f) => {
        const fv = fieldOf(d, f);
        const alt = /يگول: (.+)$/.exec(fv.note)?.[1] ?? /السطر السفلي\/الفيزا: (.+)$/.exec(fv.note)?.[1];
        const altVal = alt && f.key === 'SEX' ? (alt === 'أنثى' ? 'F' : alt === 'ذكر' ? 'M' : alt) : alt;
        return (
          <div class={`ffield ${fv.status}`} key={f.key}>
            <label><i class={`dot ${fv.status}`} />{f.ar}</label>
            {f.key === 'NATIONALITY' ? <select value={fv.text} onChange={(e) => setField(i, f.key, e.currentTarget.value)}>
                <option value="">—</option>{NAT_SORTED.map((c) => <option key={c} value={c}>{nationalityArabic(c)}</option>)}
                {fv.text && !NATIONALITY_CODES.includes(fv.text) && <option value={fv.text}>{fv.text}</option>}</select>
              : f.isDate ? <DateField value={isDate(fv.text) ? fv.text : null} onChange={(v) => setField(i, f.key, v ?? '')} />
              : <input class={/NO$|PHONE/.test(f.key) ? 'ltr' : ''} dir={f.key === 'NAME_AR' ? 'rtl' : undefined} inputmode={f.key === 'PHONE' ? 'tel' : undefined} value={fv.text} onInput={(e) => setField(i, f.key, e.currentTarget.value)} placeholder={f.optional ? 'اختياري' : '—'} />}
            {fv.note && fv.status !== OK && <div class="note">
              {fv.note && fv.status !== OK && <span>{fv.note}</span>}
              {altVal && fv.status === CHECK && <button onClick={() => setField(i, f.key, altVal)}>استخدم {f.isDate ? arDate(altVal) || altVal : f.key === 'NATIONALITY' ? nationalityArabic(altVal) : altVal}</button>}
            </div>}
          </div>
        );
      })}</div>}
    </div>
  );
}
