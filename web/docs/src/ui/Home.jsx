import { h } from 'preact';
import { store } from '../store.js';
import { Lock, ScanLine, Users, FileText, AlarmClock, BadgeCheck, ChevronLeft } from 'lucide-preact';
import { useStore, TopBar, Photo, ExpBadge, Empty, initials } from './common.jsx';
import { SettingKeys, DEFAULT_MANAGER, DEFAULT_COMPANY, displayName } from '../domain/model.js';
import { todayIso, daysBetween, arDate } from '../domain/dates.js';

/** المستندات اللي انتهت أو تنتهي قريباً (جواز خلال 6 أشهر، فيزا وغيرها خلال 30 يوم). */
export function expiring(data) {
  const today = todayIso(); const out = [];
  for (const w of data.workers) {
    if (w.status === 'ENDED') continue;
    if (w.passportExpiry) { const d = daysBetween(today, w.passportExpiry); if (d <= 180) out.push({ w, kind: 'جواز السفر', date: w.passportExpiry, d }); }
    if (w.entryExpiry) { const d = daysBetween(today, w.entryExpiry); if (d <= 30) out.push({ w, kind: 'الدخول', date: w.entryExpiry, d }); }
  }
  for (const x of data.documents) {
    if (!x.expiryDate || x.type === 'PASSPORT' || x.type === 'PAGE' || x.type === 'VISA' || !x.workerId) continue;
    const w = data.workers.find((y) => y.id === x.workerId); if (!w || w.status === 'ENDED') continue;
    const d = daysBetween(today, x.expiryDate); if (d <= 30) out.push({ w, kind: x.type === 'VISA' ? 'الفيزا' : x.title || 'مستند', date: x.expiryDate, d });
  }
  return out.sort((a, b) => a.d - b.d);
}

export function Home({ openImport, openWorker, go }) {
  const data = useStore((s) => s.data);
  const manager = data.settings[SettingKeys.MANAGER] || DEFAULT_MANAGER;
  const company = data.settings[SettingKeys.COMPANY] || DEFAULT_COMPANY;
  const exp = expiring(data);
  const recent = [...data.workers].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);
  return (
    <div class="screen stagger">
      <TopBar title="مستندات العاملات" sub={company}>
        <button class="circle" aria-label="قفل" onClick={() => store.lockNow()}><Lock size={20} /></button>
      </TopBar>
      <div class="badge">
        <div class="avatar">{initials(manager)}</div>
        <div class="who"><small><BadgeCheck size={14} /> مدير التطبيق</small><b>{manager}</b></div>
        <div class="date">{arDate(todayIso())}</div>
      </div>
      <button class="import-card" onClick={openImport}>
        <span class="ic"><ScanLine size={28} /></span>
        <span class="grow"><b>استيراد جوازات</b><small>ملف PDF أو صور، أي عدد صفحات. القراءة بالجهاز نفسه وبدون نت</small></span>
        <ChevronLeft size={20} />
      </button>
      <div class="stats" style="grid-template-columns:repeat(3,1fr)">
        <button class="stat inc" onClick={() => go('workers')}><small><Users size={14} /> العاملات</small><b>{data.workers.length}</b></button>
        <div class="stat" style="background:var(--surface-high)"><small><FileText size={14} /> المستندات</small><b>{data.documents.length}</b></div>
        <div class={`stat ${exp.length ? 'exp' : ''}`} style={exp.length ? '' : 'background:var(--surface-high)'}><small><AlarmClock size={14} /> تنبيهات</small><b>{exp.length}</b></div>
      </div>
      <div class="section-title">تنتهي قريباً <small>{exp.length ? `${exp.length}` : ''}</small></div>
      {!exp.length && <div class="card"><Empty icon={AlarmClock} title="ماكو شي ينتهي قريباً" text="الجوازات خلال 6 أشهر والفيز خلال 30 يوم تطلع هنا" /></div>}
      {exp.slice(0, 8).map((e, i) => (
        <button key={i} class="item" onClick={() => openWorker(e.w.id)}>
          <Photo name={e.w.photo} />
          <div class="grow"><div style="font-weight:600;text-align:right" class="ellipsis" dir="auto">{displayName(e.w)}</div><div class="muted">{e.kind}</div><ExpBadge date={e.date} /></div>
        </button>
      ))}
      {recent.length > 0 && <div class="section-title">آخر العاملات</div>}
      {recent.map((w) => (
        <button key={w.id} class="item" onClick={() => openWorker(w.id)}>
          <Photo name={w.photo} />
          <div class="grow"><div style="font-weight:600;text-align:right" class="ellipsis" dir="auto">{displayName(w)}</div><div class="muted ltr" style="text-align:right">{w.passportNo}</div></div>
        </button>
      ))}
    </div>
  );
}
