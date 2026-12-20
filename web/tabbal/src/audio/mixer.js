// دمج الأغنية ويا الإيقاع بملف WAV (16-bit ستيريو). نشتغل قطعة قطعة حتى ما ناكل ذاكرة التلفون.

/**
 * channels: [L, R] أو [mono] (Float32Array) بتردد sr
 * events: من schedule()، voices: {name: Float32Array} بنفس التردد
 * opts: songGain, drumGain (0..1.5), onProgress(0..1)
 */
import { LEVEL } from './drums.js';

export async function mixToWav(channels, sr, events, voices, { songGain = 1, drumGain = 0.8, onProgress } = {}) {
  const L = channels[0], R = channels[1] ?? channels[0], n = L.length;
  const bytes = 44 + n * 4, buf = new ArrayBuffer(bytes), dv = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); dv.setUint32(4, bytes - 8, true); w(8, 'WAVE'); w(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 2, true); dv.setUint32(24, sr, true);
  dv.setUint32(28, sr * 4, true); dv.setUint16(32, 4, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * 4, true);

  const CH = sr; // قطعة ثانية وحدة
  const cl = new Float32Array(CH), cr = new Float32Array(CH);
  let ei = 0; const active = [];
  const pans = { riq: 0.25, hat: -0.2, ohat: -0.25, tek: 0.12, ka: -0.12, clap: 0.08 };
  for (let start = 0; start < n; start += CH) {
    const len = Math.min(CH, n - start);
    for (let i = 0; i < len; i++) { cl[i] = L[start + i] * songGain; cr[i] = R[start + i] * songGain; }
    // ضربات تبدي بهاي القطعة
    while (ei < events.length && Math.round(events[ei].t * sr) < start + len) { active.push({ at: Math.round(events[ei].t * sr), e: events[ei] }); ei++; }
    for (let a = active.length - 1; a >= 0; a--) {
      const { at, e } = active[a], s = voices[e.v];
      if (!s) { active.splice(a, 1); continue; }
      const p = pans[e.v] ?? 0, lv = LEVEL[e.v] ?? 0.6, gl = e.g * lv * drumGain * (1 - Math.max(0, p)), gr = e.g * lv * drumGain * (1 + Math.min(0, p));
      const from = Math.max(0, start - at), to = Math.min(s.length, start + len - at);
      for (let k = from; k < to; k++) { const i = at + k - start; cl[i] += s[k] * gl; cr[i] += s[k] * gr; }
      if (at + s.length <= start + len) active.splice(a, 1);
    }
    for (let i = 0; i < len; i++) {
      const o = 44 + (start + i) * 4;
      dv.setInt16(o, clip(cl[i]), true); dv.setInt16(o + 2, clip(cr[i]), true);
    }
    onProgress?.((start + len) / n);
    if ((start / CH) % 4 === 3) await new Promise((r) => setTimeout(r, 0)); // نخلي الشاشة تتحدث
  }
  return new Uint8Array(buf);
}
// تقطيع ناعم فوق 0.9 حتى ما يطلع تشويش لما يرتفع الصوت
function clip(x) {
  const a = Math.abs(x), y = a < 0.9 ? x : Math.sign(x) * (0.9 + 0.1 * Math.tanh((a - 0.9) / 0.1));
  return Math.max(-32768, Math.min(32767, Math.round(y * 32767)));
}
