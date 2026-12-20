// كشف الإيقاع على أغاني مصنوعة بسرعات ومكانات معروفة
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze, rescaleBeats } from '../src/audio/beat.js';

function rng(seed) { let s = seed; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
// أغنية مصنوعة: كك واطي على أول المازورة، سنير على 2 و4، هاي هات، نغمة ثابتة وضوضاء
function makeSong({ bpm, start = 0.37, secs = 40, sr = 44100, swing = 0, seed = 1 }) {
  const r = rng(seed), n = secs * sr, L = new Float32Array(n), R = new Float32Array(n);
  const beat = 60 / bpm, truth = [];
  for (let t = start, i = 0; t < secs - 0.5; t += beat, i++) {
    truth.push(t);
    const at = Math.round(t * sr);
    const down = i % 4 === 0, snare = i % 2 === 1;
    for (let k = 0; k < sr * 0.25; k++) {
      const env = Math.exp(-k / (sr * 0.06));
      let v = 0;
      if (down || i % 4 === 2) v += (down ? 0.9 : 0.5) * Math.sin(2 * Math.PI * (55 + 60 * Math.exp(-k / 800)) * k / sr) * env;
      if (snare) v += 0.6 * (r() * 2 - 1) * Math.exp(-k / (sr * 0.03));
      L[at + k] += v; R[at + k] += v;
    }
    const off = Math.round((t + beat / 2 + swing) * sr);
    for (let k = 0; k < sr * 0.03 && off + k < n; k++) { const v = 0.12 * (r() * 2 - 1) * Math.exp(-k / 200); L[off + k] += v; R[off + k] += v; }
  }
  for (let i = 0; i < n; i++) { const pad = 0.08 * Math.sin(2 * Math.PI * 220 * i / sr) + 0.02 * (r() * 2 - 1); L[i] += pad; R[i] += pad * 0.9; }
  return { channels: [L, R], sr, truth };
}

function check({ bpm, ...o }) {
  const s = makeSong({ bpm, ...o });
  const a = analyze(s.channels, s.sr);
  const ratio = a.bpm / bpm;
  const ok = [1, 2, 0.5].find((m) => Math.abs(ratio / m - 1) < 0.03);
  assert.ok(ok, `bpm ${a.bpm.toFixed(1)} vs ${bpm}`);
  const truth = ok === 1 ? s.truth : ok === 2 ? rescaleBeats(s.truth, 2) : rescaleBeats(s.truth, 0.5);
  // كل ضربة حقيقية (بعد أول 3 ثواني) يقابلها ضربة مكتشفة ضمن 40 ملي ثانية
  const mid = truth.filter((t) => t > 3 && t < 37);
  const hit = mid.filter((t) => a.beats.some((b) => Math.abs(b - t) < 0.04)).length / mid.length;
  assert.ok(hit > 0.9, `hit ${(hit * 100).toFixed(0)}%`);
  return { a, s, ok };
}

for (const bpm of [72, 96, 100, 120, 128, 140, 168]) test(`سرعة ${bpm}`, () => { check({ bpm, seed: bpm }); });

test('أول المازورة على الكك', () => {
  const { a, s, ok } = check({ bpm: 110, start: 0.8 });
  assert.equal(ok, 1);
  const first = s.truth[0];
  const idx = a.beats.findIndex((b) => Math.abs(b - first) < 0.04);
  // الضربة اللي على أول كك لازم تكون بمرحلة أول المازورة
  assert.equal((idx - a.phase + 400) % 4, 0, `phase ${a.phase} idx ${idx}`);
});

test('سرعة', () => {
  const s = makeSong({ bpm: 120, secs: 300 });
  const t0 = Date.now(); analyze(s.channels, s.sr); const ms = Date.now() - t0;
  console.log('5-min song analysis ms', ms);
  assert.ok(ms < 8000);
});
