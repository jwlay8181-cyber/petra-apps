import { h } from 'preact';
import { useEffect, useState, useRef } from 'preact/hooks';
import { store } from '../store.js';
import { Sparkles, Brush, Baby, PersonStanding, Shirt, Package, SprayCan, Wrench, CarTaxiFront, Banknote, Store, Receipt, Megaphone, Coffee, CircleDollarSign } from 'lucide-preact';
import { formatPlain, CURRENCIES } from '../domain/money.js';

export function useStore(sel) {
  const [v, setV] = useState(() => sel(store.state));
  const selRef = useRef(sel); selRef.current = sel;
  useEffect(() => {
    const off = store.subscribe((s) => setV(selRef.current(s)));
    // الحالة ممكن تغيرت قبل ما نشترك (مثلاً البيانات انقرت بسرعة وقت البداية): نلحقها
    setV(selRef.current(store.state));
    return off;
  }, []);
  return v;
}

export const CAT_ICONS = { clean: Brush, deep: Sparkles, baby: Baby, elder: PersonStanding, iron: Shirt, supplies: SprayCan, tools: Wrench, taxi: CarTaxiFront, wages: Banknote, rent: Store, bill: Receipt, ads: Megaphone, food: Coffee, other: Package };
export function CatIcon({ icon, size = 20 }) { const I = CAT_ICONS[icon] || CircleDollarSign; return <I size={size} />; }

/** مبلغ ويا رمز العملة (الرمز أصغر)، يعد لفوق لمن يتغير. */
export function Amount({ minor, code, signed, cls = '', hidden, count = true }) {
  const [shown, setShown] = useState(minor);
  const prev = useRef(minor);
  useEffect(() => {
    if (!count || prev.current === minor) { setShown(minor); prev.current = minor; return; }
    const from = prev.current, to = minor, t0 = performance.now(), dur = 600;
    let raf;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      const v = Math.round(from + (to - from) * e);
      setShown(CURRENCIES[code].scale ? v : v);
      if (k < 1) raf = requestAnimationFrame(step); else prev.current = to;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [minor]);
  const sign = shown < 0 ? '-' : signed && shown > 0 ? '+' : '';
  return (
    <span class={`num ${cls}`}>
      <span class="ltr">{hidden ? '••••••' : sign + formatPlain(Math.abs(shown), code)}</span>
      <span class="sym"> {CURRENCIES[code].symbol}</span>
    </span>
  );
}

export function Seg({ items, value, onChange, cls = '' }) {
  return (
    <div class={`seg ${cls}`}>
      {items.map(([k, label]) => <button key={k} class={value === k ? 'on' : ''} onClick={() => onChange(k)}>{label}</button>)}
    </div>
  );
}

export function Switch({ on, onChange, label }) {
  return <button class={`switch ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}

export function Dialog({ title, children, onClose, actions }) {
  return (
    <div class="dialog-back" onClick={(e) => e.target === e.currentTarget && onClose?.()}>
      <div class="dialog" role="dialog">
        {title && <h3>{title}</h3>}
        {children}
        {actions && <div class="actions">{actions}</div>}
      </div>
    </div>
  );
}

export function Empty({ icon: I, title, text }) {
  return <div class="empty">{I && <I size={42} />}<div style="font-weight:600;color:var(--text)">{title}</div>{text && <div class="muted" style="margin-top:4px">{text}</div>}</div>;
}

export function initials(name) { return (name || '؟').trim().charAt(0); }
