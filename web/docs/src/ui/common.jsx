import { h } from 'preact';
import { useEffect, useState, useRef } from 'preact/hooks';
import { store } from '../store.js';
import { UserRound } from 'lucide-preact';
import { STATUS_AR } from '../domain/model.js';
import { todayIso, daysBetween, arDate, dmy, parseDmy } from '../domain/dates.js';

export function useStore(sel) {
  const [v, setV] = useState(() => sel(store.state));
  const r = useRef(sel); r.current = sel;
  useEffect(() => {
    const off = store.subscribe((s) => setV(r.current(s)));
    // الحالة ممكن تغيرت قبل ما نشترك (مثلاً البيانات انقرت بسرعة وقت البداية): نلحقها
    setV(r.current(store.state));
    return off;
  }, []);
  return v;
}
export function Seg({ items, value, onChange, cls = '' }) {
  return <div class={`seg ${cls}`}>{items.map(([k, label]) => <button key={k} class={value === k ? 'on' : ''} onClick={() => onChange(k)}>{label}</button>)}</div>;
}
export function Dialog({ title, children, onClose, actions }) {
  return (
    <div class="dialog-back" onClick={(e) => e.target === e.currentTarget && onClose?.()}>
      <div class="dialog" role="dialog">{title && <h3>{title}</h3>}{children}{actions && <div class="actions">{actions}</div>}</div>
    </div>
  );
}
export function Empty({ icon: I, title, text }) {
  return <div class="empty">{I && <I size={42} />}<div style="font-weight:600;color:var(--text)">{title}</div>{text && <div class="muted" style="margin-top:4px">{text}</div>}</div>;
}
export function TopBar({ title, sub, children }) {
  return <div class="top"><div class="titles">{sub && <small>{sub}</small>}<h1>{title}</h1></div><div class="actions">{children}</div></div>;
}
/** صورة من ملف مشفر. */
export function useFileUrl(name, mime = 'image/jpeg') {
  const [u, setU] = useState(store.urls.get(name) ?? null);
  useEffect(() => { let on = true; if (name) store.fileUrl(name, mime).then((x) => on && setU(x)).catch(() => {}); else setU(null); return () => { on = false; }; }, [name]);
  return u;
}
export function Photo({ name, big }) {
  const u = useFileUrl(name);
  return <div class={`photo ${big ? 'big' : ''}`}>{u ? <img src={u} alt="" /> : <UserRound size={big ? 40 : 22} />}</div>;
}
export const StatusChip = ({ s }) => <span class={`schip ${s}`}>{STATUS_AR[s] ?? s}</span>;
export function ExpBadge({ date, prefix = 'ينتهي' }) {
  if (!date) return null;
  const d = daysBetween(todayIso(), date);
  const cls = d < 0 ? 'gone' : d <= 60 ? 'soon' : 'ok';
  const txt = d < 0 ? `منتهي من ${arDate(date)}` : d === 0 ? `${prefix} اليوم` : d <= 60 ? `${prefix} بعد ${d} يوم` : `${prefix} ${arDate(date)}`;
  return <span class={`exp-badge ${cls}`}>{txt}</span>;
}
export const initials = (n) => (n || '؟').trim().charAt(0);

export function Switch({ on, onChange, label }) { return <button class={`switch ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />; }

// خانة تاريخ بصيغة يوم/شهر/سنة (بدل منتقي التاريخ مال الآيفون اللي يطلع سنة/شهر/يوم)
export function DateField({ value, onChange, cls = '' }) {
  const [t, setT] = useState(dmy(value));
  const last = useRef(value);
  useEffect(() => { if (value !== last.current) { last.current = value; setT(dmy(value)); } }, [value]);
  const bad = t.trim() !== '' && !parseDmy(t);
  const onInput = (e) => {
    let x = e.currentTarget.value.replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 0x660).replace(/[^\d/]/g, '');
    const digits = x.replace(/\D/g, '');
    // سلاشات تلقائية لما يكتب أرقام بس: 10012026 ← 10/01/2026
    if (!x.includes('/') || x.replace(/\d/g, '').length < 2) {
      if (digits.length > 4) x = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)}`;
      else if (digits.length > 2) x = `${digits.slice(0, 2)}/${digits.slice(2)}`;
      else x = digits;
    }
    setT(x);
    const iso = parseDmy(x);
    if (iso || x === '') { last.current = iso; onChange(iso); }
  };
  return <input class={`${cls} ltr date-field ${bad ? 'bad' : ''}`} inputmode="numeric" placeholder="يوم/شهر/سنة" maxlength={10} value={t} onInput={onInput} />;
}
