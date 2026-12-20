// محرك القراءة الضوئية بالمتصفح: Tesseract.js بملفات محلية (بدون نت وبدون أي خادم).
import { createWorker, OEM } from 'tesseract.js';

const base = new URL('./ocr/', document.baseURI).href;

function toCanvas(img) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const ctx = c.getContext('2d'); const id = ctx.createImageData(img.width, img.height);
  for (let i = 0, p = 0; i < img.data.length; i++, p += 4) { const v = img.data[i]; id.data[p] = v; id.data[p + 1] = v; id.data[p + 2] = v; id.data[p + 3] = 255; }
  ctx.putImageData(id, 0, 0); return c;
}

export async function makeEngine() {
  const worker = await createWorker('eng', OEM.LSTM_ONLY, {
    workerPath: base + 'worker.min.js', corePath: base, langPath: base, gzip: true, cacheMethod: 'none', workerBlobURL: false,
  });
  let last = '';
  return {
    async recognize(img, { psm, whitelist = '' }) {
      const key = psm + '|' + whitelist;
      if (key !== last) { await worker.setParameters({ tessedit_pageseg_mode: psm, tessedit_char_whitelist: whitelist, preserve_interword_spaces: '1' }); last = key; }
      const { data } = await worker.recognize(toCanvas(img), {}, { blocks: true, text: false });
      const out = []; let li = 0;
      for (const b of data.blocks || []) for (const p of b.paragraphs) for (const l of p.lines) {
        for (const w of l.words) out.push({ text: w.text, conf: w.confidence, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1, line: li });
        li++;
      }
      return out;
    },
    terminate: () => worker.terminate(),
  };
}
