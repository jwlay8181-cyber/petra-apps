import { h } from 'preact';
import { shareFile } from '../platform.js';
import { useState, useRef } from 'preact/hooks';
import { store } from '../store.js';
import { UserPlus, Building2, KeyRound, Timer, Download, Upload, Share2, ShieldCheck, Info, ChevronLeft, Smartphone, HardDrive, ScanFace } from 'lucide-preact';
import { useStore, Dialog, Seg, TopBar } from './common.jsx';
import { PinSetup } from './Lock.jsx';
import { bioStatus, bioEnable, bioDisable, bioName } from '../biometric.js';
import { useEffect } from 'preact/hooks';
import { SettingKeys, DEFAULT_MANAGER, DEFAULT_COMPANY } from '../domain/model.js';
import { arDate, todayIso } from '../domain/dates.js';

export const VERSION = '1.0.0';
const shortDate = (t) => { const d = new Date(t); return arDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`); };

function Row({ icon: I, title, sub, onClick, end, gold }) {
  return (
    <button class="srow" onClick={onClick}>
      <span class={`ic ${gold ? 'gold' : 'inc'}`} style="width:38px;height:38px"><I size={19} /></span>
      <span class="grow"><div style="font-weight:600">{title}</div>{sub && <div class="muted" style="font-size:13px">{sub}</div>}</span>
      {end ?? <ChevronLeft size={18} color="var(--dim)" />}
    </button>
  );
}

function TextDialog({ title, value, onSave, onClose }) {
  const [v, setV] = useState(value);
  return (
    <Dialog title={title} onClose={onClose} actions={<>
      <button class="btn" disabled={!v.trim()} onClick={() => { onSave(v.trim()); onClose(); }}>حفظ</button>
      <button class="btn outline" onClick={onClose}>إلغاء</button>
    </>}><input class="input" value={v} onInput={(e) => setV(e.currentTarget.value)} autofocus /></Dialog>
  );
}

function BioEnable({ name, onClose, onDone }) {
  const [err, setErr] = useState('');
  return (
    <div class="overlay"><OldPin err={err} onCancel={onClose} title="أكد رمزك" sub={`حتى نفعّل ${name}`} onPin={async (p) => {
      if (!(await store.verifyPin(p))) { setErr('الرمز غلط'); return; }
      try { await bioEnable(p); store.toast(`تفعّلت ${name}`); onDone(true); } catch (e) { store.toast(e?.message || 'ما تفعّلت البصمة'); onDone(false); }
      onClose();
    }} /></div>
  );
}

function ChangePin({ onClose }) {
  const [old, setOld] = useState(null);
  const [err, setErr] = useState('');
  if (old == null) {
    return (
      <div class="overlay"><OldPin err={err} onCancel={onClose} onPin={async (p) => { if (await store.verifyPin(p)) { setOld(p); setErr(''); } else setErr('الرمز الحالي غلط'); }} /></div>
    );
  }
  return (
    <div class="overlay"><PinSetup title="الرمز الجديد" onCancel={onClose} onDone={async (p) => { const ok = await store.changePin(old, p); if (ok && (await bioStatus()).enabled) await bioEnable(p).catch(() => bioDisable()); store.toast(ok ? 'تغيّر الرمز السري' : 'ما تغيّر الرمز'); onClose(); }} /></div>
  );
}

function OldPin({ onPin, onCancel, err, title = 'الرمز الحالي', sub = 'اكتب الرمز الحالي حتى تغيّره' }) {
  const [pin, setPin] = useState('');
  const digit = (d) => { const p = pin + d; setPin(p); if (p.length === 6) { onPin(p); setPin(''); } };
  return (
    <div class="lock">
      <h2>{title}</h2><p>{sub}</p>
      <div class="dots">{Array.from({ length: 6 }, (_, i) => <i key={i} class={i < pin.length ? 'on' : ''} />)}</div>
      <div class="err">{err}</div>
      <div class="pad">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => <button key={d} onClick={() => digit(String(d))}>{d}</button>)}
        {pin.length >= 4 ? <button class="ghost" onClick={() => { onPin(pin); setPin(''); }}>تم</button> : <button class="ghost" onClick={onCancel}>إلغاء</button>}
        <button onClick={() => digit('0')}>0</button>
        <button class="ghost" onClick={() => setPin(pin.slice(0, -1))}>⌫</button>
      </div>
    </div>
  );
}

function download(bytes, name) { return shareFile(bytes, name); }
function BackupDialog({ onClose }) {
  const [p1, setP1] = useState(''); const [p2, setP2] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(0);
  const go = async () => {
    if (p1.length < 6) { setErr('كلمة السر 6 أحرف على الأقل'); return; }
    if (p1 !== p2) { setErr('كلمتين السر مو متطابقات'); return; }
    setBusy(0.01); store.busy = true;
    try { const bytes = await store.exportBackup(p1, (x) => setBusy(Math.max(0.01, x))); await download(bytes, `PetraDocs-${todayIso()}.petradocs`); store.toast('انعملت النسخة الاحتياطية'); onClose(); }
    catch (e) { setErr(e.message); } finally { setBusy(0); store.busy = false; }
  };
  return (
    <Dialog title="نسخة احتياطية مشفرة" onClose={onClose} actions={<>
      <button class="btn" disabled={!!busy} onClick={go}>{busy ? `لحظة… ${Math.round(busy * 100)}%` : 'اعمل النسخة'}</button><button class="btn outline" onClick={onClose}>إلغاء</button>
    </>}>
      <p class="muted" style="margin-top:0">بيها كل العاملات والكفلاء والمستندات. تنفتح بنفس التطبيق، ويه نسخة الأندرويد هم. احفظ كلمة السر، بدونها ما ينفتح الملف.</p>
      <div class="field"><label>كلمة سر النسخة</label><input class="input" type="password" value={p1} onInput={(e) => setP1(e.currentTarget.value)} /></div>
      <div class="field"><label>أعد كلمة السر</label><input class="input" type="password" value={p2} onInput={(e) => setP2(e.currentTarget.value)} /></div>
      {err && <div class="err">{err}</div>}
    </Dialog>
  );
}

function RestoreDialog({ onClose }) {
  const fileRef = useRef();
  const [file, setFile] = useState(null); const [pw, setPw] = useState(''); const [err, setErr] = useState(''); const [found, setFound] = useState(null); const [busy, setBusy] = useState(false);
  const read = async () => {
    setBusy(true); setErr('');
    try { setFound(await store.readBackup(new Uint8Array(await file.arrayBuffer()), pw)); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  if (found) return (
    <Dialog title="استرجاع النسخة؟" onClose={onClose} actions={<>
      <button class="btn expense" disabled={busy} onClick={async () => { setBusy(true); await store.applyBackup(found); store.toast('رجعت البيانات من النسخة'); onClose(); }}>{busy ? 'لحظة…' : 'استرجع'}</button>
      <button class="btn outline" onClick={onClose}>إلغاء</button>
    </>}>
      <p>النسخة بيها <b>{found.snapshot.workers.length}</b> عاملة و <b>{found.snapshot.documents.length}</b> مستند و <b>{found.snapshot.sponsors.length}</b> كفيل.</p>
      <p class="muted">البيانات الحالية بهذا الجهاز راح تتبدل بالي بالنسخة.</p>
    </Dialog>
  );
  return (
    <Dialog title="استرجاع نسخة احتياطية" onClose={onClose} actions={<>
      <button class="btn" disabled={!file || !pw || busy} onClick={read}>{busy ? 'لحظة…' : 'افتح النسخة'}</button><button class="btn outline" onClick={onClose}>إلغاء</button>
    </>}>
      <input ref={fileRef} type="file" accept=".petradocs,application/octet-stream" style="display:none" onChange={(e) => setFile(e.currentTarget.files[0] || null)} />
      <button class="btn outline" onClick={() => fileRef.current.click()}><Upload size={18} /> {file ? file.name : 'اختار ملف .petradocs'}</button>
      <div style="height:12px" />
      <div class="field"><label>كلمة سر النسخة</label><input class="input" type="password" value={pw} onInput={(e) => setPw(e.currentTarget.value)} /></div>
      {err && <div class="err">{err}</div>}
    </Dialog>
  );
}

function InstallHelp({ onClose }) {
  return (
    <Dialog title="تنصيب على الآيفون" onClose={onClose} actions={<button class="btn" onClick={onClose}>تمام</button>}>
      <ol style="padding-inline-start:20px;line-height:1.9;margin:0">
        <li>افتح الرابط بمتصفح <b>Safari</b>.</li>
        <li>اضغط زر المشاركة <Share2 size={15} /> جوه الشاشة.</li>
        <li>اختار <b>«إضافة إلى الشاشة الرئيسية»</b>.</li>
        <li>اضغط <b>إضافة</b>. يطلع أيقونة مستندات البتراء ويشتغل بدون نت.</li>
      </ol>
      <p class="muted">البيانات تنحفظ بهذا الجهاز بس ومشفرة. سوي نسخة احتياطية كل فترة.</p>
    </Dialog>
  );
}

export function Settings() {
  const data = useStore((s) => s.data);
  const prefs = useStore((s) => s.prefs);
  const [dlg, setDlg] = useState(null);
  const [bio, setBio] = useState(null);
  useEffect(() => { bioStatus().then(setBio); }, []);
  const [usage, setUsage] = useState(null);
  const manager = data.settings[SettingKeys.MANAGER] || DEFAULT_MANAGER;
  const company = data.settings[SettingKeys.COMPANY] || DEFAULT_COMPANY;
  const lockText = { 0: 'فوراً', 1: 'بعد دقيقة', 5: 'بعد 5 دقائق', 15: 'بعد 15 دقيقة' };
  const cycleLock = () => { const o = [0, 1, 5, 15]; store.setPrefs({ autoLockMin: o[(o.indexOf(prefs.autoLockMin) + 1) % o.length] }); };
  if (usage == null) navigator.storage?.estimate?.().then((e) => setUsage(e.usage || 0)).catch(() => setUsage(0));
  return (
    <div class="screen stagger">
      <TopBar title="الإعدادات" />
      <div class="section-title">الشركة</div>
      <div class="card list">
        <Row icon={UserPlus} title="مدير التطبيق" sub={manager} onClick={() => setDlg('manager')} />
        <Row icon={Building2} title="اسم الشركة" sub={company} onClick={() => setDlg('company')} />
      </div>
      <div class="section-title">الشكل</div>
      <div class="card"><Seg items={[['auto', 'تلقائي'], ['light', 'فاتح'], ['dark', 'داكن']]} value={prefs.theme} onChange={(t) => store.setPrefs({ theme: t })} /></div>
      <div class="section-title">الحماية</div>
      <div class="card list">
        {bio?.available && <Row icon={ScanFace} title={`فتح بـ${bioName(bio.type)}`} sub={bio.enabled ? 'مفعّلة: التطبيق ينفتح بالبصمة، والرمز يبقى احتياط' : 'بدل ما تكتب الرمز كل مرة'}
          onClick={() => (bio.enabled ? bioDisable().then(() => { setBio({ ...bio, enabled: false }); store.toast('انطفت البصمة'); }) : setDlg('bio'))}
          end={<span class={`switch ${bio.enabled ? 'on' : ''}`} aria-hidden="true" />} />}
        <Row icon={KeyRound} title="تغيير الرمز السري" onClick={() => setDlg('pin')} />
        <Row icon={Timer} title="القفل التلقائي" sub={`لمن تطلع من التطبيق: ${lockText[prefs.autoLockMin] ?? 'بعد دقيقة'}`} onClick={cycleLock} />
      </div>
      <div class="section-title">النسخ الاحتياطي</div>
      <div class="card list">
        <Row icon={Download} title="عمل نسخة احتياطية" sub={prefs.lastBackup ? `آخر نسخة: ${shortDate(prefs.lastBackup)}` : 'ما مسوي نسخة بعد'} onClick={() => setDlg('backup')} />
        <Row icon={Upload} title="استرجاع نسخة" sub="ملف .petradocs من الآيفون أو الأندرويد" onClick={() => setDlg('restore')} />
      </div>
      <div class="section-title">عام</div>
      <div class="card list">
        <Row icon={Smartphone} title="تنصيب على الشاشة الرئيسية" sub="حتى يشتغل مثل تطبيق وبدون نت" onClick={() => setDlg('install')} />
        <Row icon={HardDrive} title="المساحة المستعملة" sub={usage == null ? '…' : `${(usage / 1048576).toFixed(1)} MB`} end={<span />} />
        <Row icon={ShieldCheck} title="الخصوصية" sub="الجوازات تنقرا وتنحفظ مشفرة بهذا الجهاز بس، ما تطلع لأي خادم" end={<span />} />
        <Row icon={Info} title="مستندات البتراء للويب" sub={`الإصدار ${VERSION}`} end={<span />} />
      </div>
      {dlg === 'manager' && <TextDialog title="مدير التطبيق" value={manager} onSave={(v) => store.setSetting(SettingKeys.MANAGER, v)} onClose={() => setDlg(null)} />}
      {dlg === 'company' && <TextDialog title="اسم الشركة" value={company} onSave={(v) => store.setSetting(SettingKeys.COMPANY, v)} onClose={() => setDlg(null)} />}
      {dlg === 'pin' && <ChangePin onClose={() => setDlg(null)} />}
      {dlg === 'bio' && <BioEnable name={bioName(bio?.type)} onClose={() => setDlg(null)} onDone={(ok) => setBio({ ...bio, enabled: ok })} />}
      {dlg === 'backup' && <BackupDialog onClose={() => setDlg(null)} />}
      {dlg === 'restore' && <RestoreDialog onClose={() => setDlg(null)} />}
      {dlg === 'install' && <InstallHelp onClose={() => setDlg(null)} />}
    </div>
  );
}
