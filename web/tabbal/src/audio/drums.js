// أصوات الطبول مصنوعة بالحساب (بدون تسجيلات جاهزة): دمام، طبلة (دُم/تك/كا)، رق، تصفيق، كك، سنير، هاي هات.
// تطلع Float32Array، وبالمتصفح تتحول AudioBuffer.

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1; }

// فلتر biquad (RBJ)
function biquad(x, sr, type, f, q = 0.707) {
  const w = (2 * Math.PI * f) / sr, cs = Math.cos(w), al = Math.sin(w) / (2 * q);
  let b0, b1, b2;
  if (type === 'lp') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; }
  else if (type === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; }
  else { b0 = al; b1 = 0; b2 = -al; } // bp
  const a0 = 1 + al, a1 = -2 * cs, a2 = 1 - al;
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}
const noise = (n, seed) => { const r = rng(seed), a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = r(); return a; };
function sweep(n, sr, f0, f1, tau) { // نغمة تنزل من f0+f1 إلى f0
  const a = new Float32Array(n); let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / sr; ph += (2 * Math.PI * (f0 + f1 * Math.exp(-t / tau))) / sr; a[i] = Math.sin(ph); }
  return a;
}
const env = (a, sr, tau, attack = 0.001) => a.map((v, i) => { const t = i / sr; return v * Math.min(1, t / attack) * Math.exp(-t / tau); });
const mix = (...parts) => { const n = Math.max(...parts.map(([a]) => a.length)), o = new Float32Array(n); for (const [a, g] of parts) for (let i = 0; i < a.length; i++) o[i] += a[i] * g; return o; };
const sat = (a, k = 1.5) => a.map((v) => Math.tanh(k * v) / Math.tanh(k));
function peak(a, to = 0.9) { let m = 0; for (const v of a) m = Math.max(m, Math.abs(v)); return m ? a.map((v) => (v / m) * to) : a; }

export const VOICES = {
  // الدمام: طبل كبير واطي وطويل
  dammam(sr) {
    const n = Math.round(sr * 0.9);
    const body = env(sweep(n, sr, 50, 80, 0.04), sr, 0.26, 0.002);
    const over = env(sweep(n, sr, 85, 90, 0.025), sr, 0.12, 0.002);
    const hit = env(biquad(noise(n, 11), sr, 'lp', 1200), sr, 0.01);
    return peak(sat(mix([body, 1], [over, 0.4], [hit, 0.45]), 1.4));
  },
  // دُم الطبلة
  dum(sr) {
    const n = Math.round(sr * 0.6);
    const body = env(sweep(n, sr, 80, 45, 0.03), sr, 0.22, 0.001);
    const hit = env(biquad(noise(n, 12), sr, 'bp', 400, 1), sr, 0.02);
    return peak(sat(mix([body, 1], [hit, 0.3])));
  },
  // تك: حافة الطبلة، حاد وقصير
  tek(sr) {
    const n = Math.round(sr * 0.22);
    const ring = env(sweep(n, sr, 620, 200, 0.01), sr, 0.05);
    const snap = env(biquad(noise(n, 13), sr, 'bp', 3400, 1.4), sr, 0.03);
    return peak(mix([snap, 1], [ring, 0.45]), 0.75);
  },
  ka(sr) {
    const n = Math.round(sr * 0.15);
    return peak(env(biquad(noise(n, 14), sr, 'bp', 2400, 1.2), sr, 0.022), 0.5);
  },
  // رق / دف: صنوج معدنية
  riq(sr) {
    const n = Math.round(sr * 0.4), r = rng(15);
    const jing = env(biquad(noise(n, 16), sr, 'hp', 6000), sr, 0.05);
    const metal = mix(...[5300, 7100, 8900, 10400].map((f) => [env(Float32Array.from({ length: n }, (_, i) => Math.sin((2 * Math.PI * f * i) / sr + r())), sr, 0.04), 0.2]));
    return peak(mix([jing, 1], [metal, 0.6]), 0.5);
  },
  clap(sr) {
    const n = Math.round(sr * 0.3), x = biquad(noise(n, 17), sr, 'bp', 1400, 0.9), o = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const bursts = [0, 0.011, 0.022].reduce((a, s) => a + (t >= s ? Math.exp(-(t - s) / 0.006) : 0), 0);
      o[i] = x[i] * (bursts + (t > 0.022 ? 0.6 * Math.exp(-(t - 0.022) / 0.09) : 0));
    }
    return peak(o, 0.7);
  },
  kick(sr) {
    const n = Math.round(sr * 0.5);
    const body = env(sweep(n, sr, 48, 120, 0.035), sr, 0.28, 0.001);
    const click = env(biquad(noise(n, 18), sr, 'hp', 2000), sr, 0.004);
    return peak(sat(mix([body, 1], [click, 0.25]), 1.8));
  },
  snare(sr) {
    const n = Math.round(sr * 0.35);
    const tone = env(sweep(n, sr, 180, 60, 0.02), sr, 0.07);
    const wires = env(biquad(noise(n, 19), sr, 'bp', 2200, 0.7), sr, 0.11);
    return peak(mix([tone, 0.55], [wires, 1]), 0.8);
  },
  hat(sr) { const n = Math.round(sr * 0.08); return peak(env(biquad(noise(n, 20), sr, 'hp', 7500), sr, 0.018), 0.35); },
  ohat(sr) { const n = Math.round(sr * 0.5); return peak(env(biquad(noise(n, 21), sr, 'hp', 7000), sr, 0.2), 0.32); },
  crash(sr) { const n = Math.round(sr * 1.8); return peak(env(biquad(noise(n, 22), sr, 'hp', 4500), sr, 0.7, 0.002), 0.35); },
};

// مستوى كل صوت بالخلطة (حتى الدمام ما يغطي على الكل والصنوج ما تصير ضوضاء)
export const LEVEL = { dammam: 0.75, dum: 0.75, tek: 0.55, ka: 0.4, riq: 0.3, clap: 0.5, kick: 0.85, snare: 0.6, hat: 0.35, ohat: 0.3, crash: 0.3 };

export const VOICE_NAMES = { dammam: 'دمام', dum: 'دُم', tek: 'تك', ka: 'كا', riq: 'رق', clap: 'تصفيق', kick: 'كك', snare: 'سنير', hat: 'هاي هات', ohat: 'هات مفتوح', crash: 'كراش' };

/** كل الأصوات بتردد معين */
export function renderVoices(sr) {
  const out = {};
  for (const [k, f] of Object.entries(VOICES)) out[k] = f(sr);
  return out;
}
