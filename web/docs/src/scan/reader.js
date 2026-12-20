// قراءة صفحة كاملة بدون نت: قراءة عامة، ثم إعادة قراءة مركزة لسطور الـ MRZ وقيم الحقول والأختام.
// engine.recognize(grayImage, {psm, whitelist}) ← [{text, conf, x0, y0, x1, y1, line}]
import { grayFromRGBA, redFromRGBA, autocontrast, crop, rotate, resize, pad } from './raster.js';
import { ocrPage, MrzLocator, Viz, Keys, PortNames, VizDates, PageParser, B, box } from '../domain/pagescan.js';
import { normalizeLine } from '../domain/mrz.js';

const MRZ_WL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<';
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };

/** كلمات ← سطور، ونقسم السطر إذا بيه فراغ كبير (أعمدة مختلفة). */
export function wordsToLines(words, minConf = 25) {
  const byLine = new Map();
  for (const w of words) { if (w.conf < minConf || !w.text.trim()) continue; if (!byLine.has(w.line)) byLine.set(w.line, []); byLine.get(w.line).push(w); }
  const out = [];
  for (const ws of byLine.values()) {
    ws.sort((a, b) => a.x0 - b.x0);
    if (globalThis.DEBUG_WORDS && ws.some((w) => w.text.includes('Country'))) console.error('words', ws.map((w) => `${w.text}[${w.x0}-${w.x1},${w.y0}-${w.y1}]`).join(' '));
    const h = median(ws.map((w) => w.y1 - w.y0)) || 10;
    let seg = [ws[0]];
    const flush = () => { if (!seg.length) return; out.push(...splitLabels(seg).map(segLine)); };
    for (let i = 1; i < ws.length; i++) { if (ws[i].x0 - ws[i - 1].x1 > 1.6 * h) { flush(); seg = []; } seg.push(ws[i]); }
    flush();
  }
  return out;
}

const segLine = (seg) => ({ text: seg.map((w) => w.text).join(' '), box: box(Math.min(...seg.map((w) => w.x0)), Math.min(...seg.map((w) => w.y0)), Math.max(...seg.map((w) => w.x1)), Math.max(...seg.map((w) => w.y1))), conf: Math.min(...seg.map((w) => w.conf)) });
/** عناوين أعمدة مختلفة انقرت سطر واحد (Country Code … Passport No.): نفصلها. */
function splitLabels(seg) {
  if (seg.length < 2) return [seg];
  const txt = (ws) => ws.map((w) => w.text).join(' ');
  if (!Viz.isAnyLabel(txt(seg))) return [seg];
  const groups = (t) => new Set(LABELS.map((ls, i) => (Keys.isLabel(t, ls) ? i : -1)).filter((i) => i >= 0));
  for (let k = seg.length - 1; k >= 1; k--) {
    const left = seg.slice(0, k), right = seg.slice(k);
    const gap = right[0].x0 - Math.max(...left.map((w) => w.x1));
    const h = Math.min(right[0].y1 - right[0].y0, left[left.length - 1].y1 - left[left.length - 1].y0);
    if (gap < 0.5 * h || !/^[A-Z]/.test(right[0].text)) continue;
    const gl = groups(txt(left)), gr = groups(txt(right));
    // عنوان ثنائي اللغة لنفس الحقل (Given Names / Prénoms) ما ينفصل
    if (gl.size && gr.size && ![...gr].some((g) => gl.has(g))) return [...splitLabels(left), right];
  }
  return [seg];
}

const iou = (a, b) => { const i = B.overlapX(a, b) * B.overlapY(a, b); return i / (B.w(a) * B.h(a) + B.w(b) * B.h(b) - i || 1); };
/** يجمع قراءتين: السطر المكرر ناخذ الأوضح منه. */
export function mergeLines(a, b) {
  const out = [...a];
  for (const l of b) {
    const k = out.findIndex((o) => iou(o.box, l.box) > 0.4);
    if (k < 0) out.push(l);
    else if ((l.conf ?? 0) > (out[k].conf ?? 0) + 5) out[k] = l;
  }
  return out;
}

/** يقرا قصاصة ويرجع السطور بإحداثيات الصفحة. */
async function readCrop(engine, page, rect, { psm, whitelist = '', targetH = 0, lineH = 0, rot = 0, minConf = 25, scale }) {
  const c = crop(page, rect.l, rect.t, rect.r, rect.b);
  if (c.width < 8 || c.height < 8) return [];
  const r = rotate(c, rot);
  const s = scale ?? Math.min(4, Math.max(1, targetH && lineH ? targetH / lineH : 1));
  const P = 12;
  const img = pad(s === 1 ? r : resize(r, s), P);
  const words = await engine.recognize(img, { psm, whitelist });
  if (globalThis.DEBUG_CROP) console.error('crop', psm, img.width, img.height, words.map((w) => `${w.text}:${Math.round(w.conf)}:${w.line}`).join(' '));
  const back = (x, y) => {
    let xr = (x - P) / s, yr = (y - P) / s;
    if (rot === 90) [xr, yr] = [yr, c.height - xr]; else if (rot === 270) [xr, yr] = [c.width - yr, xr]; else if (rot === 180) [xr, yr] = [c.width - xr, c.height - yr];
    return [xr + c.ox, yr + c.oy];
  };
  return wordsToLines(words.map((w) => {
    const [ax, ay] = back(w.x0, w.y0), [bx, by] = back(w.x1, w.y1);
    return { ...w, x0: Math.min(ax, bx), y0: Math.min(ay, by), x1: Math.max(ax, bx), y1: Math.max(ay, by), line: w.line };
  }), minConf);
}

const mrzish = (t) => { const n = normalizeLine(t); return n.length >= 12 && ([...n].filter((c) => c === '<').length >= 2 || (n.length >= 24 && [...n].filter((c) => /\d/.test(c)).length >= 8)); };
/** حشو '<' مقروء K/L/C بآخر السطر. */
function cleanFiller(t) {
  return t.replace(/[<KLCEI(\[{]{4,}$/, (m) => {
    const fill = [...m].filter((c) => c === '<').length, lk = [...m].filter((c) => 'LKC<'.includes(c)).length;
    return fill >= m.length * 0.3 || (m.length >= 6 && lk >= m.length * 0.8) ? '<'.repeat(m.length) : m;
  });
}

// ---------------------------------------------------------------- steps
async function refineMrz(engine, img, lines, W, H, today) {
  const cands = lines.filter((l) => mrzish(l.text) && B.w(l.box) >= 2.5 * B.h(l.box));
  // صفحة جواز/فيزا بدون سطور MRZ مقروءة: ندور عليها تحت العناوين
  const page = ocrPage(W, H, lines);
  const hits = MrzLocator.find(page, today);
  for (const c of Viz.clusters(page)) {
    if (hits.some((m) => B.overlapX(m.box, c.box) > 0 && m.box.t >= c.box.t)) continue;
    if (cands.some((l) => B.overlapX(l.box, c.box) > 0 && l.box.t >= c.box.b && l.box.t - c.box.b <= 0.9 * B.h(c.box))) continue;
    const ch = B.h(c.box);
    const reg = B.clip(box(c.box.l - (c.kind === 'PASSPORT' ? 0.9 : 0.5) * ch, c.box.b, c.box.r + 0.3 * ch, c.box.b + 0.75 * ch), W, H);
    const lh = median(c.labels.map((l) => B.h(l.box))) * 1.6;
    const got = (await readCrop(engine, img, reg, { psm: '6', whitelist: MRZ_WL, targetH: 34, lineH: lh, minConf: 0 }))
      .map((l) => ({ ...l, text: cleanFiller(normalizeLine(l.text)) })).filter((l) => l.text.length >= 28 && mrzish(l.text));
    if (globalThis.DEBUG_SCAN) console.error('mrz-search', c.kind, JSON.stringify(reg), got.map((g) => g.text).join(' | '));
    cands.push(...got.map((g) => ({ ...g, fresh: true })));
  }
  if (!cands.length) return lines;
  lines = [...lines, ...cands.filter((c) => c.fresh)];
  // نجمع السطور القريبة عمودياً وتتداخل أفقياً بشرائط
  const bands = [];
  for (const c of cands.sort((a, b) => a.box.t - b.box.t)) {
    const h = B.h(c.box);
    const b = bands.find((x) => B.overlapX(x.box, c.box) > 0.3 * Math.min(B.w(x.box), B.w(c.box)) && c.box.t - x.box.b <= 2 * h);
    if (b) { b.box = B.union(b.box, c.box); b.hs.push(h); } else bands.push({ box: c.box, hs: [h] });
  }
  let out = lines;
  for (const b of bands) {
    const h = median(b.hs);
    const rect = B.clip(box(b.box.l - 2 * h, b.box.t - 1.5 * h, b.box.r + 2 * h, b.box.b + 1.5 * h), W, H);
    const got = (await readCrop(engine, img, rect, { psm: '6', whitelist: MRZ_WL, targetH: 34, lineH: h, minConf: 0 }))
      .map((l) => ({ ...l, text: cleanFiller(normalizeLine(l.text)) })).filter((l) => l.text.length >= 20);
    if (!got.length) continue;
    out = out.filter((l) => !(mrzish(l.text) && B.contains(rect, B.cx(l.box), B.cy(l.box))));
    out = [...out, ...got];
  }
  return out;
}

const LABELS = [Keys.surnameLabel, Keys.givenLabel, Viz.passportNoLabel, Viz.nationalityLabel, Viz.countryCodeLabel, Viz.birthDateLabel, Viz.sexLabel,
  Keys.pobLabel, Keys.issueLabel, Keys.expiryLabel, Viz.visaNoLabel, Viz.fullNameLabel, ['authority', 'autorite']];

/** إعادة قراءة مركزة لقيمة كل حقل (سطر القيمة نفسه، أعرض شوية) — تكمل الكلمات اللي فاتت بالقراءة العامة. */
async function rereadValues(engine, img, lines, W, H) {
  const labels = lines.filter((l) => B.w(l.box) >= B.h(l.box) && LABELS.some((ls) => Keys.isLabel(l.text, ls)));
  const isLab = (l) => Viz.isAnyLabel(l.text) || (l.text.includes('/') && /\p{Ll}/u.test(l.text));
  let out = lines;
  const done = new Set();
  for (const lab of labels) {
    const h = B.h(lab.box);
    const stops = out.filter((o) => o !== lab && isLab(o) && o.box.t >= lab.box.t + 0.9 * h && B.overlapX(o.box, lab.box) > 0.3 * Math.min(B.w(o.box), B.w(lab.box))).map((o) => o.box.t);
    const stop = stops.length ? Math.min(...stops) : Infinity;
    const cands = out.filter((v) => v !== lab && !isLab(v) && !done.has(v) && v.box.t >= lab.box.t + 0.5 * h && v.box.t <= lab.box.b + 2.6 * h && v.box.t < stop &&
      B.overlapX(v.box, lab.box) > 0 && v.box.l < lab.box.r);
    cands.sort((a, b) => a.box.t - b.box.t);
    let v = cands[0];
    if (!v) {
      // ما انقرت قيمة تحت العنوان: نقرا المكان اللي تحته مباشرة
      const rl = out.filter((o) => o !== lab && isLab(o) && B.overlapY(o.box, lab.box) > 0.4 * Math.min(B.h(o.box), h) && o.box.l > lab.box.r + 0.3 * h && o.box.l - lab.box.r <= 12 * h).map((o) => o.box.l);
      const rect = B.clip(box(lab.box.l - 0.4 * h, lab.box.b - 0.2 * h, rl.length ? Math.min(...rl) - 0.3 * h : Math.max(lab.box.r + 4 * h, lab.box.l + 10 * h), Math.min(stop + 0.2 * h, lab.box.b + 1.9 * h)), W, H);
      if (B.h(rect) < 0.8 * h) continue;
      const all = (await readCrop(engine, img, rect, { psm: '6', targetH: 36, lineH: h, minConf: 40 })).filter((g) => !isLab(g) && g.box.t >= lab.box.t + 0.5 * h && /[A-Z0-9]{2,}/.test(g.text));
      if (globalThis.DEBUG_SCAN) console.error('below', JSON.stringify(lab.text), '→', all.map((g) => g.text).join(' | '));
      if (all.length) { const nl = all.sort((a, b) => a.box.t - b.box.t)[0]; done.add(nl); out.push(nl); }
      continue;
    }
    const vh = Math.min(B.h(v.box), 1.6 * h);
    const rightLabs = out.filter((o) => o !== lab && isLab(o) && B.overlapY(o.box, lab.box) > 0.4 * Math.min(B.h(o.box), h) && o.box.l > lab.box.r + 0.5 * h).map((o) => o.box.l);
    const x0 = Math.min(lab.box.l, v.box.l) - 0.4 * vh;
    const near = rightLabs.filter((x) => x - v.box.r <= 12 * vh);
    const x1 = Math.min(W, near.length ? Math.min(...near) - 0.3 * vh : Math.max(v.box.r + 4 * vh, x0 + 1.6 * B.w(lab.box)));
    const rect = B.clip(box(x0, v.box.t - 0.3 * vh, Math.max(x1, v.box.r + 0.3 * vh), v.box.b + 0.3 * vh), W, H);
    // قراءة كتلة (PSM 6) لأن القصاصة ممكن بيها أطراف السطر اللي فوقها؛ ناخذ السطر اللي بمكان القيمة
    const all = (await readCrop(engine, img, rect, { psm: '6', targetH: 36, lineH: vh, minConf: 30 })).filter((g) => !isLab(g));
    const best = all.reduce((b, g) => (B.overlapY(g.box, v.box) > (b ? B.overlapY(b.box, v.box) : 0.3 * B.h(v.box)) ? g : b), null);
    const got = best ? [best] : [];
    if (globalThis.DEBUG_SCAN) console.error('reread', JSON.stringify(lab.text), JSON.stringify(v.text), JSON.stringify(v.box), JSON.stringify(rect), '→', got.map((g) => g.text).join(' | '));
    if (!got.length) continue;
    const joined = got.map((g) => g.text).join(' ');
    // نبدّل بس إذا القراءة الجديدة أطول أو بنفس الطول (ما نخسر شي)
    if (joined.replace(/\W/g, '').length < v.text.replace(/\W/g, '').length) continue;
    out = out.filter((l) => l !== v && !(B.contains(rect, B.cx(l.box), B.cy(l.box)) && !isLab(l)));
    const nl = { text: joined, box: B.union(v.box, got.map((g) => g.box).reduce((a, b) => B.union(a, b))), conf: Math.min(...got.map((g) => g.conf)) };
    done.add(nl);
    out.push(nl);
  }
  return out;
}

async function stampPass(engine, views, page, W, H, today) {
  const pre = PageParser.parse('pre', 0, page, [], today);
  const blocked = [...pre.passports.map((p) => p.region), ...pre.visas.map((v) => v.region)];
  const free = page.lines.filter((l) => blocked.every((b) => !B.contains(b, B.cx(l.box), B.cy(l.box))));
  const seeds = free.filter((l) => /\d.*\d.*\d.*\d/.test(VizDates.normalize(l.text)) || Keys.has(l.text, Keys.entry) || Keys.has(l.text, Keys.place) || Keys.has(l.text, Keys.country) || PortNames.match(l.text));
  const regions = [];
  for (const sd of seeds) {
    const h = Math.min(30, Math.max(12, Math.min(B.h(sd.box), B.w(sd.box))));
    let r = B.grow(sd.box, 6 * h);
    // الختم عادة ربع عرض الصفحة تقريباً: نكبر المنطقة لهذا الحد حول المكان
    const mw = 0.28 * W, mh = 0.34 * H;
    if (B.w(r) < mw) r = box(B.cx(r) - mw / 2, r.t, B.cx(r) + mw / 2, r.b);
    if (B.h(r) < mh) r = box(r.l, B.cy(r) - mh / 2, r.r, B.cy(r) + mh / 2);
    r = B.clip(r, W, H);
    const ex = regions.find((x) => B.overlapX(x, r) > 0 && B.overlapY(x, r) > 0);
    if (ex) Object.assign(ex, B.union(ex, r)); else regions.push(r);
  }
  const lines = [];
  for (const r of regions.filter((x) => B.w(x) * B.h(x) <= 0.3 * W * H).slice(0, 3)) {
    // الأختام بحبر ملوّن: نقرا الصورة العادية والقناة الحمراء، وبالعرض للكلمات العمودية
    lines.push(...await readCrop(engine, views.gray, r, { psm: '6', scale: 1, minConf: 20 }));
    lines.push(...await readCrop(engine, views.gray, r, { psm: '11', scale: 1, minConf: 20 }));
    lines.push(...await readCrop(engine, views.red, r, { psm: '11', scale: 1, minConf: 20 }));
    for (const rot of [90, 270]) lines.push(...await readCrop(engine, views.gray, r, { psm: '11', rot, scale: 1, minConf: 30 }));
  }
  if (globalThis.DEBUG_SCAN) console.error('stamp', regions.map((r) => JSON.stringify(r)).join(' '), '→', lines.map((l) => l.text).join(' | '));
  return lines.length ? ocrPage(W, H, lines, 0, 1) : null;
}

/** نقطة البداية: صورة الصفحة (RGBA) ← {upright, extra, image} جاهزة لـ PageParser. */
export async function readPage(rgba, engine, { today, onStep = () => {}, maxSide = 2000 } = {}) {
  let gray = grayFromRGBA(rgba);
  let red = redFromRGBA(rgba);
  const k = maxSide / Math.max(gray.width, gray.height);
  if (k < 1) { gray = resize(gray, k); red = resize(red, k); }
  let img = autocontrast(gray);
  red = autocontrast(red);
  // قراءتين بطريقتين مختلفتين ونجمعهن (كل وحدة تلگط أشياء تفوت الثانية)
  const full = async (im, both = true) => {
    const a = wordsToLines(await engine.recognize(im, { psm: '11', whitelist: '' }));
    return both && !engine.single ? mergeLines(a, wordsToLines(await engine.recognize(im, { psm: '3', whitelist: '' }))) : a;
  };
  onStep('قراءة الصفحة');
  let lines = await full(img);
  let page = ocrPage(img.width, img.height, lines);
  let rotation = 0;
  const signal = (p) => MrzLocator.find(p, today).reduce((s, h) => s + h.result.score + 1, 0) + 3 * Viz.clusters(p).length;
  if (signal(page) === 0) {
    // الصفحة ممكن مقلوبة أو بالعرض
    onStep('تعديل اتجاه الصفحة');
    let best = { s: 0 };
    for (const rot of [90, 270, 180]) {
      const im = rotate(img, rot); const ls = await full(im, false); const p = ocrPage(im.width, im.height, ls);
      const s = signal(p); if (s > best.s) best = { s, rot, im, ls };
    }
    if (best.s > 0) { img = best.im; red = rotate(red, best.rot); rotation = best.rot; lines = await full(img); }
  }
  const W = img.width, H = img.height;
  onStep('قراءة السطرين السفليين');
  lines = await refineMrz(engine, img, lines, W, H, today);
  onStep('قراءة الحقول');
  lines = await rereadValues(engine, img, lines, W, H);
  page = ocrPage(W, H, lines);
  onStep('البحث عن ختم الدخول');
  const sp = await stampPass(engine, { gray: img, red }, page, W, H, today);
  return { upright: page, extra: sp ? [sp] : [], image: img, rotation, scale: Math.min(1, k) };
}
