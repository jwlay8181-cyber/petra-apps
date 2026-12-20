// الإيقاعات: كل مازورة 16 خطوة (4 ضربات × 4). X قوي، x متوسط، o خفيف، . سكوت.
// extra: true = بس بوضع «كامل». fill = آخر ضربة من كل 8 مازورات.

export const STYLES = [
  {
    id: 'choubi', name: 'جوبي', group: 'عراقي', desc: 'دبكة عراقية حماسية',
    layers: [
      { v: 'dammam', s: 'X.....X.X.....X.' },
      { v: 'tek', s: '....X..x....X.x.' },
      { v: 'riq', s: 'x.o.x.o.x.o.x.o.', extra: true },
      { v: 'clap', s: '....X.......X...', extra: true },
    ],
    fill: [{ v: 'tek', s: 'XxXx' }, { v: 'dammam', s: '...X' }],
  },
  {
    id: 'hayweh', name: 'هيوة', group: 'عراقي', desc: 'بصراوي ثقيل',
    layers: [
      { v: 'dammam', s: 'X..X..X.....X...' },
      { v: 'tek', s: '......X...X...X.' },
      { v: 'clap', s: '....X..X....X...', extra: true },
      { v: 'riq', s: 'x..x..x.x..x..x.', extra: true },
    ],
    fill: [{ v: 'dammam', s: 'X.X.' }, { v: 'clap', s: '.X.X' }],
  },
  {
    id: 'radh', name: 'ردح', group: 'عراقي', desc: 'سريع للأفراح',
    layers: [
      { v: 'dammam', s: 'X...X...X...X...' },
      { v: 'tek', s: '..X...X...X..XX.' },
      { v: 'riq', s: 'xoxoxoxoxoxoxoxo', extra: true },
      { v: 'clap', s: '....x.......x...', extra: true },
    ],
    fill: [{ v: 'tek', s: 'XXXX' }, { v: 'dammam', s: 'X..X' }],
  },
  {
    id: 'maqsum', name: 'مقسوم', group: 'عراقي', desc: 'طبلة شرقية',
    layers: [
      { v: 'dum', s: 'X.......X.......' },
      { v: 'tek', s: '..X...X.....X...' },
      { v: 'ka', s: '....o.....o...o.', extra: true },
      { v: 'riq', s: 'x.x.x.x.x.x.x.x.', extra: true },
      { v: 'dammam', s: 'X...............', extra: true },
    ],
    fill: [{ v: 'tek', s: 'XxXx' }, { v: 'dum', s: '...X' }],
  },
  {
    id: 'mine', name: 'إيقاعي', group: 'عراقي', desc: 'من الفيديو اللي دزيته',
    // مأخوذ من تحليل فيديو حفلة: دم ثقيل على 1 و3، دم-دم على 2 و4، وتك قبلها بربع ضربة
    layers: [
      { v: 'dammam', s: 'X...xo..X...xo..' },
      { v: 'tek', s: '...xX..o...xX..o' },
      { v: 'riq', s: 'x.o.x.o.x.o.x.o.', extra: true },
      { v: 'clap', s: '....x.......x...', extra: true },
    ],
    fill: [{ v: 'tek', s: 'XxXX' }, { v: 'dammam', s: 'X..X' }],
  },
  {
    id: 'pop', name: 'بوب', group: 'غربي', desc: 'كك وسنير وهاي هات',
    layers: [
      { v: 'kick', s: 'X.......X.x.....' },
      { v: 'snare', s: '....X.......X...' },
      { v: 'hat', s: 'x.x.x.x.x.x.x.x.' },
      { v: 'ohat', s: '..............x.', extra: true },
      { v: 'hat', s: '.o.o.o.o.o.o.o.o', extra: true },
    ],
    fill: [{ v: 'snare', s: 'xXXX' }],
  },
  {
    id: 'remix', name: 'ريمكس', group: 'غربي', desc: 'كك على كل ضربة',
    layers: [
      { v: 'kick', s: 'X...X...X...X...' },
      { v: 'clap', s: '....X.......X...' },
      { v: 'ohat', s: '..x...x...x...x.' },
      { v: 'hat', s: 'o.o.o.o.o.o.o.o.', extra: true },
      { v: 'snare', s: '....o.......o..o', extra: true },
    ],
    fill: [{ v: 'snare', s: 'XXXX' }, { v: 'kick', s: 'X.X.' }],
    crash: true,
  },
];
export const styleById = (id) => STYLES.find((s) => s.id === id) ?? STYLES[0];

const VEL = { X: 1, x: 0.62, o: 0.35 };

/**
 * كل الضربات على وقت الأغنية.
 * beats: أوقات الضربات بالثواني، phase: أي ضربة أول المازورة (0..3)
 * يرجع [{t, v (اسم الصوت), g (القوة)}] مرتبة بالوقت
 */
export function schedule(beats, phase, style, { full = true, from = 0, to = Infinity } = {}) {
  const out = [];
  if (beats.length < 2) return out;
  const per = beats.length > 1 ? beats[1] - beats[0] : 0.5;
  // نبدي من أول ضربة بمرحلة المازورة الصح
  for (let i = phase % 4; i + 0 < beats.length; i += 4) {
    const bar = (i - (phase % 4)) / 4;
    const isFill = bar % 8 === 7;
    for (let b = 0; b < 4; b++) {
      const bi = i + b;
      if (bi >= beats.length) break;
      const t0 = beats[bi], t1 = beats[bi + 1] ?? t0 + (beats[bi] - beats[bi - 1] || per);
      if (t1 < from || t0 > to) continue;
      for (let k = 0; k < 4; k++) {
        const step = b * 4 + k, t = t0 + ((t1 - t0) * k) / 4;
        if (t < from || t > to) continue;
        const layers = isFill && b === 3 ? style.fill.map((f) => ({ v: f.v, s: '.'.repeat(12) + f.s })) : style.layers.filter((l) => full || !l.extra);
        for (const l of layers) { const c = l.s[step]; if (VEL[c]) out.push({ t, v: l.v, g: VEL[c] }); }
        // الفل يكمل ويا الطبقات الأساسية بالدمام/الكك بأول الضربة
        if (isFill && b === 3 && k === 0) for (const l of style.layers.slice(0, 1)) { const c = l.s[step]; if (VEL[c]) out.push({ t, v: l.v, g: VEL[c] }); }
        if (style.crash && full && step === 0 && bar % 8 === 0) out.push({ t, v: 'crash', g: 0.8 });
      }
    }
  }
  return out.sort((a, b) => a.t - b.t);
}
