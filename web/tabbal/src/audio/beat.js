// كشف الإيقاع: نطلع من صوت الأغنية سرعتها (BPM) ومكان كل ضربة، وبداية كل مقطع (الضربة الأولى بالمازورة).
// الطريقة: غلاف «بدايات الأصوات» من الطيف (spectral flux) ← السرعة بالارتباط الذاتي ← تتبع الضربات بالبرمجة الديناميكية (Ellis 2007).
// كله JS صافي بدون مكتبات، حتى يشتغل بالتلفون بدون إنترنت ويتجرب بـ node.

const SR = 11025;          // نصغر الصوت لهذا التردد: يكفي للإيقاع ويسرّع الحساب
const N = 1024;            // طول نافذة الطيف
const HOP = 256;           // الخطوة بين النوافذ (~23 ملي ثانية)
export const FPS = SR / HOP;
// الضربة تبين بالغلاف قبل وقتها الحقيقي بشوية (النافذة تشوفها من تدخل)، فنصحح بهذا المقدار (مقاس بالفحوصات)
const CENTER = Math.round(N * 0.74);

/** صوت أحادي بتردد SR من قنوات الأغنية */
export function toMono(channels, sampleRate) {
  const len = channels[0].length, ratio = sampleRate / SR, out = new Float32Array(Math.floor(len / ratio));
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * ratio), b = Math.min(len, Math.floor((i + 1) * ratio));
    let s = 0;
    for (const ch of channels) for (let j = a; j < b; j++) s += ch[j];
    out[i] = s / ((b - a || 1) * channels.length);
  }
  return out;
}

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}

/** غلافين: الكل (للضربات) والواطي <160Hz (للدمام/الكك، حتى نعرف أول المازورة) */
export function onsetEnvelopes(mono) {
  const frames = Math.max(0, Math.floor((mono.length - N) / HOP) + 1);
  const win = new Float32Array(N).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  const bins = N / 2, lowBins = Math.ceil((160 / SR) * N);
  let prev = new Float32Array(bins);
  const all = new Float32Array(frames), low = new Float32Array(frames);
  const re = new Float32Array(N), im = new Float32Array(N);
  for (let f = 0; f < frames; f++) {
    const o = f * HOP;
    for (let i = 0; i < N; i++) { re[i] = mono[o + i] * win[i]; im[i] = 0; }
    fft(re, im);
    const cur = new Float32Array(bins);
    let s = 0, sl = 0;
    for (let k = 1; k < bins; k++) {
      cur[k] = Math.log1p(100 * Math.hypot(re[k], im[k]));
      const d = cur[k] - prev[k];
      if (d > 0) { s += d; if (k <= lowBins) sl += d; }
    }
    all[f] = s; low[f] = sl; prev = cur;
  }
  return { all: normalize(highpass(all)), low: normalize(highpass(low)) };
}

// نشيل المستوى العام البطيء حتى تبقى بس القمم
function highpass(x) {
  const w = Math.round(FPS * 0.5), out = new Float32Array(x.length);
  let acc = 0;
  for (let i = 0; i < x.length; i++) {
    acc += x[i]; if (i >= w) acc -= x[i - w];
    out[i] = Math.max(0, x[i] - acc / Math.min(i + 1, w));
  }
  return out;
}
function normalize(x) {
  let m = 0, s = 0;
  for (const v of x) s += v * v;
  m = Math.sqrt(s / (x.length || 1)) || 1;
  return x.map((v) => v / m);
}

/** السرعة بالضربات بالدقيقة. نفضل حدود 120 (مثل ما يحس بيها الإنسان) */
export function estimateTempo(env0, { min = 60, max = 190 } = {}) {
  // تنعيم خفيف حتى الفترات اللي مو عدد صحيح من الفريمات تبين صح
  const env = new Float32Array(env0.length);
  const sq = (v) => Math.sqrt(v ?? 0); // ضغط القمم حتى ضربة وحدة قوية ما تغطي على الباقي
  for (let i = 0; i < env0.length; i++) env[i] = 0.25 * sq(env0[i - 1]) + 0.5 * sq(env0[i]) + 0.25 * sq(env0[i + 1]);
  const lo = Math.floor((60 / max) * FPS), hi = Math.ceil((60 / min) * FPS);
  let best = 0, bestLag = lo;
  const score = [], raw = [];
  const ac = (lag) => { let s = 0; for (let i = lag; i < env.length; i++) s += env[i] * env[i - lag]; return s / (env.length - lag); };
  for (let lag = Math.floor(lo / 2); lag <= hi; lag++) raw[lag] = ac(lag);
  for (let lag = lo; lag <= hi; lag++) {
    const bpm = (60 * FPS) / lag;
    const w = Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.9) ** 2);
    score[lag] = raw[lag] * w;
    if (score[lag] > best) { best = score[lag]; bestLag = lag; }
  }
  // الكك على 1 و3 يخلي نص السرعة يبين أقوى. إذا نص الفترة بيها ضربات واضحة، السرعة الحقيقية الضعف
  for (let k = 0; k < 2; k++) {
    const h = Math.round(bestLag / 2), hb = (60 * FPS) / h;
    const peak = Math.max(raw[h - 1] ?? 0, raw[h] ?? 0, raw[h + 1] ?? 0);
    if (hb <= 180 && peak > 0.3 * raw[bestLag]) { bestLag = h; best = peak; score[h - 1] = raw[h - 1]; score[h] = peak; score[h + 1] = raw[h + 1]; } else break;
  }
  // دقة أعلى من فريم واحد: قطع مكافئ حول أحسن قيمة
  const a = score[bestLag - 1] ?? best, c = score[bestLag + 1] ?? best;
  const den = a - 2 * best + c;
  const lag = den < 0 ? bestLag + (0.5 * (a - c)) / den : bestLag;
  return (60 * FPS) / lag;
}

/** مكان كل ضربة (بالثواني) بالبرمجة الديناميكية */
export function trackBeats(env, bpm, tightness = 100) {
  const period = (60 * FPS) / bpm, n = env.length;
  const score = new Float32Array(n), back = new Int32Array(n).fill(-1);
  const lo = Math.round(period / 2), hi = Math.round(period * 2);
  for (let t = 0; t < n; t++) {
    let best = 0, arg = -1;
    for (let p = t - hi; p <= t - lo; p++) {
      if (p < 0) continue;
      const v = score[p] - tightness * Math.log((t - p) / period) ** 2;
      if (v > best || arg < 0) { best = v; arg = p; }
    }
    score[t] = env[t] + (arg >= 0 ? best : 0);
    back[t] = arg >= 0 && best > 0 ? arg : -1;
  }
  // آخر ضربة: أعلى نتيجة بآخر فترة
  let end = n - 1, top = -Infinity;
  for (let t = Math.max(0, n - Math.round(period)); t < n; t++) if (score[t] > top) { top = score[t]; end = t; }
  const beats = [];
  for (let t = end; t >= 0; t = back[t]) { beats.push(t); if (back[t] < 0) break; }
  beats.reverse();
  // نكمل للبداية إذا الأغنية تبدي هادية
  while (beats.length && beats[0] - period > 0) beats.unshift(Math.round(beats[0] - period));
  return beats.map((f) => (f * HOP + CENTER) / SR);
}

/** أي ضربة من كل 4 هي الأولى بالمازورة: الواطي (دمام/كك/بيس) أقوى عليها */
export function downbeatPhase(beats, low, per = 4) {
  const sums = new Array(per).fill(0);
  beats.forEach((t, i) => {
    const f = Math.round((t * SR - CENTER) / HOP);
    let m = 0;
    for (let k = f - 2; k <= f + 2; k++) m = Math.max(m, low[k] ?? 0);
    sums[i % per] += m;
  });
  return sums.indexOf(Math.max(...sums));
}

/** كل الخطوات مرة وحدة. channels: مصفوفات Float32Array للقنوات */
export function analyze(channels, sampleRate) { return analyzeMono(toMono(channels, sampleRate)); }

/** نفس الشي لصوت أحادي جاهز بتردد SR (يشتغل بالـ worker) */
export function analyzeMono(mono) {
  const { all, low } = onsetEnvelopes(mono);
  const bpm = estimateTempo(all);
  const beats = trackBeats(all, bpm);
  const phase = downbeatPhase(beats, low);
  // ثقة تقريبية: قوة الغلاف على الضربات مقارنة بالمعدل
  let on = 0;
  for (const t of beats) on += all[Math.round((t * SR - CENTER) / HOP)] ?? 0;
  const conf = beats.length ? on / beats.length : 0;
  // السرعة من المعدل على كل الأغنية (أدق من الفرق بين ضربتين)
  const span = beats.length > 8 ? (beats[beats.length - 1] - beats[0]) / (beats.length - 1) : 60 / bpm;
  return { bpm: 60 / span, beats, phase, confidence: conf, duration: mono.length / SR };
}


/** نص السرعة: ×2 أو ÷2 */
export function rescaleBeats(beats, factor) {
  if (factor === 1) return beats;
  if (factor === 0.5) return beats.filter((_, i) => i % 2 === 0);
  const out = [];
  for (let i = 0; i < beats.length; i++) { out.push(beats[i]); if (i + 1 < beats.length) out.push((beats[i] + beats[i + 1]) / 2); }
  return out;
}
