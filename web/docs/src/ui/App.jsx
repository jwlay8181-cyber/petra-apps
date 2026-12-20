import { h } from 'preact';
import { haptic } from '../platform.js';
import { useState, useEffect } from 'preact/hooks';
import { store } from '../store.js';
import { House, Users, Contact, Settings as Gear, ScanLine, Check, FileCheck2 } from 'lucide-preact';
import { useStore } from './common.jsx';
import { PinSetup, LockScreen } from './Lock.jsx';
import { Home } from './Home.jsx';
import { Workers } from './Workers.jsx';
import { WorkerDetail, WorkerForm } from './Worker.jsx';
import { Sponsors, SponsorDetail } from './Sponsors.jsx';
import { Settings } from './Settings.jsx';
import { Import } from './Import.jsx';

const TABS = [['home', 'الرئيسية', House], ['workers', 'العاملات', Users], ['sponsors', 'الكفلاء', Contact], ['settings', 'الإعدادات', Gear]];

function useTheme() {
  const theme = useStore((s) => s.prefs.theme);
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => { const t = theme === 'auto' ? (mq.matches ? 'dark' : 'light') : theme; document.documentElement.dataset.theme = t; document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'dark' ? '#071423' : '#F3F6FA'); };
    apply(); mq.addEventListener('change', apply); return () => mq.removeEventListener('change', apply);
  }, [theme]);
}
function useAutoLock() {
  useEffect(() => {
    let hiddenAt = 0;
    const on = () => {
      if (document.hidden) { hiddenAt = Date.now(); return; }
      const min = store.state.prefs.autoLockMin ?? 1;
      if (hiddenAt && Date.now() - hiddenAt >= min * 60000) store.lockNow();
      hiddenAt = 0;
    };
    document.addEventListener('visibilitychange', on); return () => document.removeEventListener('visibilitychange', on);
  }, []);
}
function Effects() {
  const effect = useStore((s) => s.effect);
  const [shown, setShown] = useState(null);
  useEffect(() => { if (!effect) return; setShown(effect); haptic('success'); const t = setTimeout(() => setShown(null), 1100); return () => clearTimeout(t); }, [effect?.at]);
  if (!shown) return null;
  return <><div class="glow INCOME" /><div class="burst INCOME"><div class="ring">{shown.kind === 'doc' ? <FileCheck2 size={44} strokeWidth={2.5} /> : <Check size={46} strokeWidth={3} />}</div></div></>;
}
function Toast() { const t = useStore((s) => s.toast); return t ? <div class="toast" key={t.id} role="status">{t.text}</div> : null; }

function Main() {
  const [tab, setTab] = useState('home');
  const [worker, setWorker] = useState(null);
  const [sponsor, setSponsor] = useState(null);
  const [imp, setImp] = useState(false);
  const [newW, setNewW] = useState(false);
  const idx = TABS.findIndex((t) => t[0] === tab);
  const go = (t) => { setTab(t); window.scrollTo({ top: 0 }); };
  return (
    <>
      <div key={tab}>
        {tab === 'home' && <Home openImport={() => setImp(true)} openWorker={setWorker} go={go} />}
        {tab === 'workers' && <Workers openWorker={setWorker} addWorker={() => setNewW(true)} />}
        {tab === 'sponsors' && <Sponsors openSponsor={setSponsor} />}
        {tab === 'settings' && <Settings />}
      </div>
      {tab === 'home' && <button class="fab" aria-label="استيراد جوازات" onClick={() => setImp(true)}><ScanLine size={28} /></button>}
      <nav class="tabbar"><div class="inner">
        <div class="pill" style={{ right: 0, transform: `translateX(${-idx * 100}%)` }}><span /></div>
        {TABS.map(([k, label, I]) => <button key={k} class={tab === k ? 'on' : ''} onClick={() => go(k)} aria-current={tab === k ? 'page' : undefined}><I size={22} />{label}</button>)}
      </div></nav>
      {sponsor != null && <SponsorDetail id={sponsor} onBack={() => setSponsor(null)} openWorker={(id) => { setSponsor(null); setWorker(id); }} />}
      {worker != null && <WorkerDetail id={worker} onBack={() => setWorker(null)} />}
      {newW && <WorkerForm onClose={() => setNewW(false)} onSaved={(id) => setWorker(id)} />}
      {imp && <Import onClose={() => setImp(false)} openWorker={setWorker} />}
    </>
  );
}

export function App() {
  const phase = useStore((s) => s.phase);
  useTheme(); useAutoLock();
  return (
    <>
      {phase === 'loading' && <div class="lock" />}
      {phase === 'setup' && <PinSetup onDone={(p) => store.setupPin(p)} />}
      {phase === 'locked' && <LockScreen />}
      {phase === 'ready' && <Main />}
      <Effects /><Toast />
    </>
  );
}
