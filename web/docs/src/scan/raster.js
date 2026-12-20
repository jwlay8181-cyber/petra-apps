// عمليات صور بسيطة على صور رمادية (Uint8) — نفس الكود بالمتصفح وبالاختبار.
export function grayFromRGBA({ width, height, data }) {
  const g = new Uint8ClampedArray(width * height);
  for (let i = 0, p = 0; i < g.length; i++, p += 4) g[i] = (data[p] * 299 + data[p + 1] * 587 + data[p + 2] * 114) / 1000;
  return { width, height, data: g };
}
export function redFromRGBA({ width, height, data }) {
  const g = new Uint8ClampedArray(width * height);
  for (let i = 0, p = 0; i < g.length; i++, p += 4) g[i] = data[p];
  return { width, height, data: g };
}
/** تمديد التباين: 1% أغمق ← أسود، 1% أفتح ← أبيض. */
export function autocontrast(img, cut = 0.01) {
  const hist = new Uint32Array(256); for (const v of img.data) hist[v]++;
  const n = img.data.length; let lo = 0, hi = 255, acc = 0;
  while (lo < 255 && (acc += hist[lo]) < n * cut) lo++;
  acc = 0; while (hi > 0 && (acc += hist[hi]) < n * cut) hi--;
  if (hi <= lo) return img;
  const lut = new Uint8ClampedArray(256); for (let v = 0; v < 256; v++) lut[v] = ((v - lo) * 255) / (hi - lo);
  const out = new Uint8ClampedArray(n); for (let i = 0; i < n; i++) out[i] = lut[img.data[i]];
  return { width: img.width, height: img.height, data: out };
}
export function crop(img, l, t, r, b) {
  l = Math.max(0, Math.floor(l)); t = Math.max(0, Math.floor(t)); r = Math.min(img.width, Math.ceil(r)); b = Math.min(img.height, Math.ceil(b));
  const w = Math.max(1, r - l), h = Math.max(1, b - t); const out = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) out.set(img.data.subarray((t + y) * img.width + l, (t + y) * img.width + l + w), y * w);
  return { width: w, height: h, data: out, ox: l, oy: t };
}
/** تدوير مع الساعة 90/180/270. */
export function rotate(img, deg) {
  const { width: W, height: H, data } = img;
  if (deg % 360 === 0) return img;
  const out = new Uint8ClampedArray(W * H);
  if (deg === 180) { for (let i = 0; i < W * H; i++) out[i] = data[W * H - 1 - i]; return { width: W, height: H, data: out }; }
  // صورة جديدة بعرض H وطول W
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = data[y * W + x];
    if (deg === 90) out[x * H + (H - 1 - y)] = v; else out[(W - 1 - x) * H + y] = v;
  }
  return { width: H, height: W, data: out };
}
export function resize(img, s) {
  const w = Math.max(1, Math.round(img.width * s)), h = Math.max(1, Math.round(img.height * s));
  const out = new Uint8ClampedArray(w * h); const { width: W, height: H, data } = img;
  if (s < 1) { // تصغير بالمعدل
    const k = 1 / s;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x * k), y0 = Math.floor(y * k), x1 = Math.min(W, Math.floor((x + 1) * k)), y1 = Math.min(H, Math.floor((y + 1) * k));
      let sum = 0, c = 0; for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { sum += data[yy * W + xx]; c++; }
      out[y * w + x] = c ? sum / c : 255;
    }
  } else for (let y = 0; y < h; y++) {
    const fy = Math.min(H - 1, (y + 0.5) / s - 0.5), y0 = Math.max(0, Math.floor(fy)), y1 = Math.min(H - 1, y0 + 1), dy = Math.max(0, fy - y0);
    for (let x = 0; x < w; x++) {
      const fx = Math.min(W - 1, (x + 0.5) / s - 0.5), x0 = Math.max(0, Math.floor(fx)), x1 = Math.min(W - 1, x0 + 1), dx = Math.max(0, fx - x0);
      const a = data[y0 * W + x0], b = data[y0 * W + x1], c = data[y1 * W + x0], d = data[y1 * W + x1];
      out[y * w + x] = (a * (1 - dx) + b * dx) * (1 - dy) + (c * (1 - dx) + d * dx) * dy;
    }
  }
  return { width: w, height: h, data: out };
}
/** إطار أبيض حول القصاصة (يساعد القارئ على الحروف اللي على الحافة). */
export function pad(img, p) {
  const w = img.width + 2 * p, h = img.height + 2 * p; const out = new Uint8ClampedArray(w * h).fill(255);
  for (let y = 0; y < img.height; y++) out.set(img.data.subarray(y * img.width, (y + 1) * img.width), (y + p) * w + p);
  return { width: w, height: h, data: out };
}
