import { h, render } from 'preact';
import { App } from './ui/App.jsx';
import { store } from './store.js';
import { registerSW } from './platform.js';


// ---- تشخيص البداية: إذا التطبيق ما بدا خلال ثواني يطلع سبب واضح بدل شاشة فارغة
window.__boot = 'start';
const fatal = (msg) => {
  console.error('[boot] fatal', msg);
  if (document.getElementById('boot-fatal')) return;
  const box = document.createElement('div'); box.id = 'boot-fatal';
  box.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#071423;color:#EAF2FA;padding:70px 22px;font:15px/1.8 system-ui;direction:rtl;overflow:auto';
  box.innerHTML = '<h2 style="margin:0 0 8px">التطبيق ما گدر يبدي</h2><div style="color:#9FB3C8">صوّر هاي الشاشة ودزها حتى ينصلح.</div><pre style="white-space:pre-wrap;direction:ltr;text-align:left;background:#0E2640;padding:12px;border-radius:12px;font-size:12px"></pre><button style="margin-top:12px;padding:12px 18px;border-radius:12px;border:0;background:#10B981;color:#fff;font-size:16px">إعادة المحاولة</button>';
  box.querySelector('pre').textContent = `${msg}\nstep: ${window.__boot}\n${navigator.userAgent}`;
  box.querySelector('button').onclick = () => location.reload();
  document.body.appendChild(box);
};
addEventListener('error', (e) => store.state.phase === 'loading' && fatal(`${e.message || e.error} @ ${e.filename || ''}:${e.lineno || ''}`));
addEventListener('unhandledrejection', (e) => store.state.phase === 'loading' && fatal(`promise: ${e.reason?.stack || e.reason}`));
setTimeout(() => {
  if (store.state.phase === 'loading') fatal('بقى بخطوة التحميل أكثر من 8 ثواني');
  else if (!document.getElementById('app').innerText.trim()) fatal('الشاشة فارغة بعد 8 ثواني (phase: ' + store.state.phase + ')');
}, 8000);
console.log('[boot] main loaded', navigator.userAgent);

render(<App />, document.getElementById('app'));
window.__boot = 'rendered';
store.init().then(() => { window.__boot = 'ready:' + store.state.phase; console.log('[boot]', window.__boot); }).catch((e) => { fatal('init: ' + (e?.stack || e)); document.getElementById('app').textContent = 'ما گدر يفتح التطبيق: ' + e.message; });

registerSW();
// نسخة الفحص بخادم البناء بس
if (__SELFTEST__) store.init().then(() => import('./selftest.js')).then((m) => setTimeout(() => m.runSelftest(), 500));
