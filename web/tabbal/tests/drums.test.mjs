import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderVoices } from '../src/audio/drums.js';
import { STYLES, schedule } from '../src/audio/patterns.js';

test('الأصوات سليمة', () => {
  const v = renderVoices(44100);
  for (const [k, a] of Object.entries(v)) {
    let m = 0; for (const x of a) { assert.ok(Number.isFinite(x), k); m = Math.max(m, Math.abs(x)); }
    assert.ok(m > 0.2 && m <= 1, `${k} peak ${m}`);
  }
});
test('كل إيقاع 16 خطوة', () => {
  for (const s of STYLES) { for (const l of s.layers) assert.equal(l.s.length, 16, `${s.id} ${l.v}`); for (const f of s.fill) assert.equal(f.s.length, 4, `${s.id} fill`); }
});
test('الجدولة تمشي ويا الضربات وتبدي من أول المازورة', () => {
  const beats = Array.from({ length: 40 }, (_, i) => 0.5 + i * 0.6);
  const ev = schedule(beats, 1, STYLES[0]);
  assert.ok(ev.length > 50);
  assert.ok(Math.abs(ev[0].t - beats[1]) < 1e-9, 'starts at downbeat');
  assert.equal(ev[0].v, 'dammam');
  // كل الأوقات على شبكة الأرباع
  for (const e of ev) { const q = (e.t - 0.5) / 0.15; assert.ok(Math.abs(q - Math.round(q)) < 1e-6); }
  const light = schedule(beats, 1, STYLES[0], { full: false });
  assert.ok(light.length < ev.length && !light.some((e) => e.v === 'riq'));
});
