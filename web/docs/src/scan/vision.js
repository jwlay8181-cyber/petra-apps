// محرك القراءة بتطبيق الآيفون الأصلي: Apple Vision على الجهاز نفسه (أدق من Tesseract، وبدون نت).
import { registerPlugin } from '@capacitor/core';

const PetraVision = registerPlugin('PetraVision');

function toJpegB64(img) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const ctx = c.getContext('2d'); const id = ctx.createImageData(img.width, img.height);
  for (let i = 0, p = 0; i < img.data.length; i++, p += 4) { const v = img.data[i]; id.data[p] = v; id.data[p + 1] = v; id.data[p + 2] = v; id.data[p + 3] = 255; }
  ctx.putImageData(id, 0, 0);
  return c.toDataURL('image/jpeg', 0.95).split(',')[1];
}

export async function makeEngine() {
  return {
    single: true, // ما يحتاج قراءتين بطريقتين مثل Tesseract
    async recognize(img) {
      const { words } = await PetraVision.recognize({ image: toJpegB64(img) });
      return words;
    },
    terminate() {},
  };
}
