// ملفات (PDF أو صور) ← صفحات: صورة ملونة بحجم معقول جاهزة للقراءة والقص.
import pdfjs from './pdf.js';
const MAX = 2000;

const isPdf = (f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
export async function countPages(file) {
  if (!isPdf(file)) return 1;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false });
  const pdf = await task.promise; const n = pdf.numPages; await task.destroy(); return n;
}

/** يمر على صفحات الملف وحدة وحدة (حتى ما تتحمل كلها بالذاكرة). */
export async function* pagesOf(file) {
  if (isPdf(file)) {
    const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false });
    const pdf = await task.promise;
    try {
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const vp1 = page.getViewport({ scale: 1 });
        const scale = Math.min(4, MAX / Math.max(vp1.width, vp1.height));
        const vp = page.getViewport({ scale });
        const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        await page.render({ canvasContext: ctx, viewport: vp, canvas: c }).promise;
        page.cleanup();
        yield c;
      }
    } finally { await task.destroy(); }
  } else {
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
    yield c;
  }
}

export const rgbaOf = (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height); return { width: c.width, height: c.height, data: d.data }; };

/** تدوير لوحة مع الساعة. */
export function rotateCanvas(c, deg) {
  if (!deg) return c;
  const o = document.createElement('canvas');
  [o.width, o.height] = deg % 180 ? [c.height, c.width] : [c.width, c.height];
  const ctx = o.getContext('2d'); ctx.translate(o.width / 2, o.height / 2); ctx.rotate((deg * Math.PI) / 180); ctx.drawImage(c, -c.width / 2, -c.height / 2);
  return o;
}

export function jpegOf(c, box, maxSide = 1600, q = 0.85) {
  const l = Math.max(0, Math.floor(box?.l ?? 0)), t = Math.max(0, Math.floor(box?.t ?? 0));
  const r = Math.min(c.width, Math.ceil(box?.r ?? c.width)), b = Math.min(c.height, Math.ceil(box?.b ?? c.height));
  const w = r - l, h = b - t; if (w < 4 || h < 4) return Promise.resolve(null);
  const s = Math.min(1, maxSide / Math.max(w, h));
  const o = document.createElement('canvas'); o.width = Math.round(w * s); o.height = Math.round(h * s);
  o.getContext('2d').drawImage(c, l, t, w, h, 0, 0, o.width, o.height);
  return new Promise((res) => o.toBlob(async (blob) => res(blob ? new Uint8Array(await blob.arrayBuffer()) : null), 'image/jpeg', q));
}
