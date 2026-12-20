// أغنية فحص: لحن وكوردات وبيس وطبل بسيط بسرعة معروفة (تنحفظ WAV، والفحص يحولها MP3)
import { writeFileSync } from 'node:fs';
export function song({ bpm = 104, secs = 40, sr = 44100, start = 0.6 } = {}) {
  const n = secs * sr, L = new Float32Array(n), R = new Float32Array(n), beat = 60 / bpm;
  let s = 7; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;
  const chords = [[220, 277, 330], [196, 247, 294], [174.6, 220, 262], [196, 247, 294]];
  const mel = [440, 494, 523, 494, 440, 392, 440, 330];
  for (let i = 0, t = start; t < secs - 1; i++, t += beat) {
    const at = Math.round(t * sr), bar = Math.floor(i / 4), ch = chords[bar % 4];
    for (let k = 0; k < beat * sr && at + k < n; k++) {
      const tt = k / sr, e = Math.exp(-tt * 3);
      let v = ch.reduce((a, f) => a + Math.sin(2 * Math.PI * f * (t + tt)) , 0) * 0.05;
      v += Math.sin(2 * Math.PI * (ch[0] / 2) * (t + tt)) * 0.12 * e;                // بيس
      v += Math.sin(2 * Math.PI * mel[i % 8] * (t + tt)) * 0.08 * Math.exp(-tt * 2); // لحن
      if (i % 2 === 0) v += 0.6 * Math.sin(2 * Math.PI * (50 + 70 * Math.exp(-tt * 30)) * tt) * Math.exp(-tt * 9);
      else v += 0.3 * r() * Math.exp(-tt * 25);
      L[at + k] += v; R[at + k] += v * 0.95;
    }
  }
  return { L, R, sr, n };
}
export function wav({ L, R, sr, n }) {
  const b = new ArrayBuffer(44 + n * 4), d = new DataView(b), w = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); d.setUint32(4, 36 + n * 4, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true);
  d.setUint32(24, sr, true); d.setUint32(28, sr * 4, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) { d.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); d.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true); }
  return new Uint8Array(b);
}
if (process.argv[2]) writeFileSync(process.argv[2], wav(song({ bpm: +(process.argv[3] || 104) })));
