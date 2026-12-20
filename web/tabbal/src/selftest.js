// فحص ذاتي على محاكي الآيفون: أغنية مصنوعة ← فك ← تحليل ← تشغيل ← خلط، ويكتب النتيجة بملف.
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { engine } from './audio/engine.js';
import { analyzeMono, toMono } from './audio/beat.js';
import { mixToWav } from './audio/mixer.js';

function testWav(bpm, secs = 24, sr = 44100) { // أغنية فحص: كك وسنير بسرعة معروفة
  const n = secs * sr, a = new Float32Array(n);
  for (let t = 0.4, i = 0; t < secs - 0.4; t += 60 / bpm, i++) {
    const at = Math.round(t * sr);
    for (let k = 0; k < sr * 0.2; k++) { const e = Math.exp(-k / 2600); a[at + k] += i % 2 ? 0.5 * (Math.random() * 2 - 1) * Math.exp(-k / 1300) : 0.9 * Math.sin(2 * Math.PI * (55 + 60 * Math.exp(-k / 800)) * k / sr) * e; }
  }
  const b = new ArrayBuffer(44 + n * 2), d = new DataView(b), w = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, sr, true); d.setUint32(28, sr * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) d.setInt16(44 + i * 2, Math.max(-1, Math.min(1, a[i])) * 32767, true);
  return b;
}

export async function runSelftest() {
  const out = { app: 'tabbal', ua: navigator.userAgent, checks: [] };
  const check = async (name, fn) => {
    try { const v = await fn(); out.checks.push({ name, ok: v !== false, info: typeof v === 'string' ? v : undefined }); }
    catch (e) { out.checks.push({ name, ok: false, error: String(e?.stack || e?.message || e) }); }
  };
  let buf, an;
  await check('Web Audio', () => (window.AudioContext || window.webkitAudioContext ? `sr=${engine.ensureCtx().sampleRate}` : false));
  await check('decode audio file', async () => { buf = await engine.decode(testWav(120)); return `${buf.duration.toFixed(1)}s ch=${buf.numberOfChannels}`; });
  await check('analyze in worker', async () => {
    const mono = toMono([buf.getChannelData(0)], buf.sampleRate);
    an = await new Promise((res, rej) => { const w = new Worker('worker.js'); w.onmessage = (e) => (e.data.ok ? res(e.data.r) : rej(new Error(e.data.error))); w.onerror = rej; w.postMessage({ mono }, [mono.buffer]); });
    return Math.abs(an.bpm - 120) < 3 ? `bpm=${an.bpm.toFixed(1)} beats=${an.beats.length}` : false;
  });
  await check('analyze fallback (main thread)', () => Math.abs(analyzeMono(toMono([buf.getChannelData(0)], buf.sampleRate)).bpm - 120) < 3);
  await check('play with drums', async () => {
    engine.load(buf, an); engine.set({ style: 'choubi', full: true }); await engine.play();
    await new Promise((r) => setTimeout(r, 2500));
    const t = engine.time(), live = engine.ei; engine.pause();
    return t > 1.5 && live > 10 ? `t=${t.toFixed(2)} hits=${live} ctx=${engine.ctx.state}` : false;
  });
  await check('export mix', async () => {
    const bytes = await mixToWav([buf.getChannelData(0)], buf.sampleRate, engine.exportEvents(), engine.rawVoices, {});
    await Filesystem.writeFile({ path: 'selftest-mix.wav', data: btoa(String.fromCharCode(...bytes.subarray(0, 3000))), directory: Directory.Cache });
    return bytes.length > 1e6 ? `${(bytes.length / 1e6).toFixed(1)} MB` : false;
  });
  out.passed = out.checks.filter((c) => c.ok).length; out.total = out.checks.length;
  await Filesystem.writeFile({ path: 'selftest-result.json', data: JSON.stringify(out, null, 1), directory: Directory.Documents, encoding: Encoding.UTF8 });
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;z-index:999;background:#120E0A;color:#F6EEDF;padding:60px 18px;font:15px/1.7 system-ui;direction:rtl';
  box.innerHTML = `<h2>فحص ذاتي: ${out.passed}/${out.total}</h2>` + out.checks.map((c) => `<div>${c.ok ? '✅' : '❌'} ${c.name}${c.info ? ' — ' + c.info : ''}${c.error ? '<br><small>' + c.error.slice(0, 200) + '</small>' : ''}</div>`).join('');
  document.body.appendChild(box);
}
