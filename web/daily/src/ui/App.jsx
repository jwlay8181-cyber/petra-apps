import { h } from 'preact';
import { haptic } from '../platform.js';
import { useState, useEffect } from 'preact/hooks';
import { store } from '../store.js';
import { House, ReceiptText, Users, TrendingUp, Settings as Gear, Plus, Check, Minus } from 'lucide-preact';
import { useStore } from './common.jsx';
import { PinSetup, LockScreen } from './Lock.jsx';
import { Home } from './Home.jsx';
import { Editor } from './Editor.jsx';
import { Transactions, Workers, WorkerDetail } from './Lists.jsx';
import { Reports } from './Reports.jsx';
import { Settings } from './Settings.jsx';

const TABS = [
  ['home', 'الرئيسية', House],
  ['txs', 'العمليات', ReceiptText],
  ['workers', 'العاملات', Users],
  ['reports', 'التقارير', TrendingUp],
  ['settings', 'الإعدادات', Gear],
];

function useTheme() {
  const theme = useStore((s) => s.prefs.theme);
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const t = theme === 'auto' ? (mq.matches ? 'dark' : 'light') : theme;
      document.documentElement.dataset.theme = t;
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'dark' ? '#071423' : '#F3F6FA');
    };
    apply(); mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
}

/** قفل تلقائي لمن يطلع المستخدم من التطبيق (إلا بوضع العرض). */
function useAutoLock() {
  useEffect(() => {
    let hiddenAt = 0;
    const on = () => {
      if (document.hidden) { hiddenAt = Date.now(); return; }
      store.rewake();
      const min = store.state.prefs.autoLockMin ?? 1;
      if (hiddenAt && !store.state.presenting && Date.now() - hiddenAt >= min * 60000) store.lockNow();
      hiddenAt = 0;
    };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
}

function Effects() {
  const effect = useStore((s) => s.effect);
  const [shown, setShown] = useState(null);
  useEffect(() => {
    if (!effect) return;
    setShown(effect);
    haptic(effect.kind === 'INCOME' ? 'success' : 'warning');
    const t = setTimeout(() => setShown(null), 1100);
    return () => clearTimeout(t);
  }, [effect?.at]);
  if (!shown) return null;
  return (
    <>
      <div class={`glow ${shown.kind}`} />
      <div class={`burst ${shown.kind}`}><div class="ring">{shown.kind === 'INCOME' ? <Check size={46} strokeWidth={3} /> : <Minus size={46} strokeWidth={3} />}</div></div>
    </>
  );
}

function Toast() {
  const toast = useStore((s) => s.toast);
  return toast ? <div class="toast" key={toast.id} role="status">{toast.text}</div> : null;
}

function Main() {
  const [tab, setTab] = useState('home');
  const [editor, setEditor] = useState(null); // {tx?, type?}
  const [worker, setWorker] = useState(null);
  const idx = TABS.findIndex((t) => t[0] === tab);
  const openTx = (tx) => setEditor({ tx });
  const go = (t) => { setTab(t); window.scrollTo({ top: 0 }); };
  return (
    <>
      <div key={tab}>
        {tab === 'home' && <Home go={go} />}
        {tab === 'txs' && <Transactions openTx={openTx} />}
        {tab === 'workers' && <Workers openWorker={setWorker} />}
        {tab === 'reports' && <Reports />}
        {tab === 'settings' && <Settings />}
      </div>
      {(tab === 'home' || tab === 'txs') && <button class="fab" aria-label="تسجيل جديد" onClick={() => setEditor({})}><Plus size={30} /></button>}
      <nav class="tabbar">
        <div class="inner">
          <div class="pill" style={{ right: 0, transform: `translateX(${-idx * 100}%)` }}><span /></div>
          {TABS.map(([k, label, I]) => (
            <button key={k} class={tab === k ? 'on' : ''} onClick={() => go(k)} aria-current={tab === k ? 'page' : undefined}><I size={22} />{label}</button>
          ))}
        </div>
      </nav>
      {worker != null && <WorkerDetail id={worker} onBack={() => setWorker(null)} openTx={openTx} />}
      {editor && <Editor tx={editor.tx} initialType={editor.type} onClose={() => setEditor(null)} />}
    </>
  );
}

export function App() {
  const phase = useStore((s) => s.phase);
  useTheme();
  useAutoLock();
  return (
    <>
      {phase === 'loading' && <div class="lock" />}
      {phase === 'setup' && <PinSetup onDone={(p) => store.setupPin(p)} />}
      {phase === 'locked' && <LockScreen />}
      {phase === 'ready' && <Main />}
      <Effects />
      <Toast />
    </>
  );
}
