// فحص ذاتي يشتغل بس بنسخة الفحص (SELFTEST=1) على محاكي الآيفون بخادم البناء، ويكتب النتيجة بملف.
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { createVault, openVault } from './domain/vault.js';
import { fsStore } from './platform.js';
import { store } from './store.js';
import { encryptBackup, decryptBackup } from './domain/backup.js';

export async function runSelftest() {
  const out = { app: 'daily', ua: navigator.userAgent, href: location.href, checks: [] };
  const check = async (name, fn) => {
    try { const v = await fn(); out.checks.push({ name, ok: v !== false, info: typeof v === 'string' ? v : undefined }); }
    catch (e) { out.checks.push({ name, ok: false, error: String(e?.stack || e?.message || e) }); }
  };
  await check('secure context + crypto.subtle', () => (isSecureContext && !!crypto?.subtle ? 'yes' : false));
  await check('Face ID plugin present', async () => { const st = await (await import('./biometric.js')).bioStatus(); return `available=${st.available} type=${st.type}`; });
  await check('vault (PIN)', async () => { const { meta } = await createVault('123456', 20000); return !!(await openVault(meta, '123456')) && !(await openVault(meta, '000000')); });
  await check('app file storage', async () => { const s = fsStore('selftest'); await s.set('x', { a: 1 }); const r = await s.get('x'); await s.del('x'); return r.a === 1; });
  await check('setup, save, lock, unlock', async () => {
    await store.setupPin('123456');
    await store.saveTx({ type: 'INCOME', currency: 'IQD', amount: 25000, occurredAt: Date.now(), categoryId: 1, workerId: null, party: '', note: 'فحص' });
    await store.saving; store.lockNow();
    if (await store.unlock('000000')) return false;
    return (await store.unlock('123456')) && store.ledger().cash('IQD') === 25000;
  });
  await check('backup round trip', async () => { const b = await encryptBackup(store.state.data, 'Petra#2026', 20000); const s = await decryptBackup(b, 'Petra#2026'); return s.txs.length === 1; });
  out.passed = out.checks.filter((c) => c.ok).length; out.total = out.checks.length;
  await Filesystem.writeFile({ path: 'selftest-result.json', data: JSON.stringify(out, null, 1), directory: Directory.Documents, encoding: Encoding.UTF8 });
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;z-index:999;background:#071423;color:#EAF2FA;padding:60px 18px;font:15px/1.7 system-ui;direction:rtl';
  box.innerHTML = `<h2>فحص ذاتي: ${out.passed}/${out.total}</h2>` + out.checks.map((c) => `<div>${c.ok ? '✅' : '❌'} ${c.name}${c.info ? ' — ' + c.info : ''}${c.error ? '<br><small>' + c.error.slice(0, 200) + '</small>' : ''}</div>`).join('');
  document.body.appendChild(box);
}
