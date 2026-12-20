import { h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { store } from '../store.js';
import { FolderLock, Delete, ScanFace, Fingerprint } from 'lucide-preact';
const bio$ = () => import('../biometric.js');
const bioStatus = async () => (await bio$()).bioStatus();
const bioUnlock = async (r) => (await bio$()).bioUnlock(r);
const bioDisable = async () => (await bio$()).bioDisable();
import { useStore } from './common.jsx';

export function Mark() { return <div class="mark"><FolderLock size={40} /></div>; }

function Pad({ onDigit, onDel, extra }) {
  return (
    <div class="pad">
      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => <button key={d} onClick={() => onDigit(String(d))} aria-label={String(d)}>{d}</button>)}
      {extra || <span />}
      <button onClick={() => onDigit('0')} aria-label="0">0</button>
      <button class="ghost" onClick={onDel} aria-label="مسح"><Delete size={26} /></button>
    </div>
  );
}

function Dots({ n, len = 6, shake }) {
  return <div class={`dots ${shake ? 'shake' : ''}`}>{Array.from({ length: len }, (_, i) => <i key={i} class={i < n ? 'on' : ''} />)}</div>;
}

export function PinSetup({ title = 'أنشئ رمزاً سرياً', onDone, onCancel }) {
  const [first, setFirst] = useState(null);
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);
  const submit = async (p) => {
    if (p.length < 4) { setErr('الرمز من 4 إلى 6 أرقام'); return; }
    if (first == null) { setFirst(p); setPin(''); setErr(''); return; }
    if (p !== first) { setErr('الرمزين مو متطابقين، عيد من جديد'); setFirst(null); setPin(''); setShake(true); setTimeout(() => setShake(false), 450); return; }
    setBusy(true); await onDone(p); setBusy(false);
  };
  const digit = (d) => { if (busy) return; const p = pin + d; setPin(p); setErr(''); if (p.length === 6) submit(p); };
  return (
    <div class="lock">
      <Mark />
      <h2>{first == null ? title : 'أكد الرمز السري'}</h2>
      <p>{first == null ? 'من 4 إلى 6 أرقام، يحمي مستندات العاملات على هذا الجهاز' : 'اكتب نفس الرمز مرة ثانية'}</p>
      <Dots n={pin.length} shake={shake} />
      <div class="err">{busy ? 'لحظة…' : err}</div>
      <Pad onDigit={digit} onDel={() => setPin(pin.slice(0, -1))}
        extra={pin.length >= 4 && pin.length < 6 ? <button class="ghost" onClick={() => submit(pin)}>تم</button> : onCancel ? <button class="ghost" onClick={onCancel}>إلغاء</button> : <span />} />
    </div>
  );
}

export function LockScreen() {
  const company = 'أضواء البتراء';
  const lock = useStore((s) => s.lock);
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);
  const [, tick] = useState(0);
  const remaining = store.lockRemaining();
  useEffect(() => { if (remaining > 0) { const t = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(t); } }, [remaining > 0]);
  const tryPin = async (p) => {
    setBusy(true);
    const ok = await store.unlock(p);
    setBusy(false);
    if (!ok) { setPin(''); setShake(true); setTimeout(() => setShake(false), 450); setErr(store.lockRemaining() > 0 ? '' : 'الرمز غلط'); }
  };
  const digit = (d) => { if (busy || store.lockRemaining() > 0) return; const p = pin + d; setPin(p); setErr(''); if (p.length === 6) tryPin(p); };
  // البصمة: تشتغل لحالها أول ما تطلع شاشة القفل، وزر يعيدها
  const [bio, setBio] = useState(null);
  const tryBio = async () => {
    if (busy || store.lockRemaining() > 0) return;
    const secret = await bioUnlock('افتح التطبيق');
    if (!secret) return;
    setBusy(true);
    const ok = await store.unlock(secret);
    setBusy(false);
    // الرمز تغير بعد ما انحفظ بالبصمة: نطفيها ونرجع للرمز
    if (!ok) { await bioDisable(); setBio(null); setErr('دخّل الرمز، والبصمة فعّلها من جديد من الإعدادات'); }
  };
  useEffect(() => {
    let on = true;
    // شاشة القفل تطلع من جديد كل ما يتقفل التطبيق، فالبصمة تنطلب لحالها كل مرة
    bioStatus().then((st) => { if (!on || !st.enabled || !st.available) return; setBio(st); if (!document.hidden) setTimeout(tryBio, 350); });
    return () => { on = false; };
  }, []);
  const BioIcon = bio?.type === 'touchID' ? Fingerprint : ScanFace;
  return (
    <div class="lock">
      <div class="mark"><FolderLock size={40} /></div>
      <h2>مستندات البتراء</h2>
      <p>{company}{'\n'}أدخل الرمز السري للمتابعة</p>
      <Dots n={pin.length} shake={shake} />
      <div class="err">{remaining > 0 ? `محاولات كثيرة غلط. انتظر ${Math.ceil(remaining / 1000)} ثانية` : busy ? 'لحظة…' : err}</div>
      <Pad onDigit={digit} onDel={() => setPin(pin.slice(0, -1))}
        extra={pin.length >= 4 && pin.length < 6 ? <button class="ghost" onClick={() => tryPin(pin)}>دخول</button>
          : bio ? <button class="ghost" aria-label="فتح بالبصمة" onClick={tryBio}><BioIcon size={30} /></button> : <span />} />
    </div>
  );
}
