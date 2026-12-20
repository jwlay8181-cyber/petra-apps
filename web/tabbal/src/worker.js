// تحليل الإيقاع بخيط منفصل حتى الشاشة ما توگف
import { analyzeMono } from './audio/beat.js';
self.onmessage = (e) => {
  try { const t = Date.now(); const r = analyzeMono(e.data.mono); self.postMessage({ ok: true, r, ms: Date.now() - t }); }
  catch (err) { self.postMessage({ ok: false, error: String(err?.stack || err) }); }
};
