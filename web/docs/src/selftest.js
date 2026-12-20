// فحص ذاتي يشتغل بس بنسخة الفحص (SELFTEST=1) على محاكي الآيفون بخادم البناء، ويكتب النتيجة بملف.
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { createVault, openVault } from './domain/vault.js';
import { fsStore } from './platform.js';
import { store } from './store.js';
import { encryptBackup, decryptBackup } from './domain/backup.js';
import { PFIELDS, MISSING, OK } from './domain/pagescan.js';

export async function runSelftest() {
  const out = { app: 'docs', ua: navigator.userAgent, href: location.href, checks: [] };
  const check = async (name, fn) => {
    const t = Date.now();
    try { const v = await fn(); out.checks.push({ name, ok: v !== false, info: typeof v === 'string' ? v : undefined, ms: Date.now() - t }); }
    catch (e) { out.checks.push({ name, ok: false, error: String(e?.stack || e?.message || e), ms: Date.now() - t }); }
  };
  await check('secure context + crypto.subtle', () => (isSecureContext && !!crypto?.subtle ? 'yes' : false));
  await check('Face ID plugin present', async () => { const st = await (await import('./biometric.js')).bioStatus(); return `available=${st.available} type=${st.type}`; });
  await check('vault (PIN)', async () => { const { meta } = await createVault('123456', 20000); return !!(await openVault(meta, '123456')) && !(await openVault(meta, '000000')); });
  await check('app file storage', async () => {
    const s = fsStore('selftest'); const v = { a: 'نص', b: Uint8Array.of(1, 2, 250) };
    await s.set('x', v); await s.set('x', v); const r = await s.get('x'); const keys = await s.keys(); await s.del('x');
    return r.a === 'نص' && r.b[2] === 250 && keys.includes('x') && (await s.get('x')) === undefined;
  });
  await check('setup, save, lock, unlock', async () => {
    await store.setupPin('123456');
    await store.saveWorker({ nameEn: 'SELF TEST' });
    const name = await store.putFile(Uint8Array.of(9, 8, 7));
    await store.saving; store.lockNow();
    if (await store.unlock('000000')) return false;
    const ok = await store.unlock('123456');
    const f = await store.getFile(name);
    return ok && store.state.data.workers.some((w) => w.nameEn === 'SELF TEST') && f?.[2] === 7;
  });
  await check('backup round trip', async () => {
    const b = await encryptBackup(store.state.data, [['a.enc', Uint8Array.of(1, 2, 3)]], 'Petra#2026', 20000);
    const r = await decryptBackup(b, 'Petra#2026'); return r.snapshot.workers.length === store.state.data.workers.length && r.files.get('a.enc')[2] === 3;
  });
  await check('Apple Vision: import synthetic PDF', async () => {
    const blob = await (await fetch('./selftest/mixed.pdf')).blob();
    const truth = await (await fetch('./selftest/truth_mixed.json')).json();
    const engine = await (await import('./scan/vision.js')).makeEngine();
    const { scanFiles } = await import('./scan/importer.js');
    const t0 = Date.now();
    const r = await scanFiles([new File([blob], 'mixed.pdf', { type: 'application/pdf' })], engine, []);
    let correct = 0, wrong = 0, wrongFlagged = 0, missing = 0; const wrongs = [];
    for (const t of truth) {
      const d = r.drafts.find((x) => x.fields.PASSPORT_NO.text === t.PASSPORT_NO) ?? r.drafts.find((x) => x.fields.FULL_NAME.text === t.FULL_NAME);
      for (const { key } of PFIELDS) {
        const exp = t[key]; if (exp == null) continue;
        const fv = d?.fields[key];
        if (!fv || fv.status === MISSING) missing++;
        else if (fv.text === exp || fv.text.replaceAll(' ', '') === exp.replaceAll(' ', '')) correct++;
        else { wrong++; if (fv.status !== OK) wrongFlagged++; wrongs.push(`${t.FULL_NAME} ${key}: ${fv.text} ≠ ${exp} (${fv.status})`); }
      }
    }
    out.ocr = { ms: Date.now() - t0, pages: r.pages.length, drafts: r.drafts.length, persons: truth.length, correct, wrong, wrongFlagged, missing, wrongs };
    return `${correct} صح، ${wrong} غلط (${wrongFlagged} مأشرة)، ${missing} ناقص، ${Math.round((Date.now() - t0) / 1000)} ثانية`;
  });
  out.passed = out.checks.filter((c) => c.ok).length; out.total = out.checks.length;
  await Filesystem.writeFile({ path: 'selftest-result.json', data: JSON.stringify(out, null, 1), directory: Directory.Documents, encoding: Encoding.UTF8 });
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;z-index:999;background:#071423;color:#EAF2FA;padding:60px 18px;font:15px/1.7 system-ui;overflow:auto;direction:rtl';
  box.innerHTML = `<h2>فحص ذاتي: ${out.passed}/${out.total}</h2>` + out.checks.map((c) => `<div>${c.ok ? '✅' : '❌'} ${c.name}${c.info ? ' — ' + c.info : ''}${c.error ? '<br><small>' + c.error.slice(0, 200) + '</small>' : ''}</div>`).join('');
  document.body.appendChild(box);
}
