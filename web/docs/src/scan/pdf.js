// pdf.js مع ملف العامل المحلي (.js حتى يشتغل بالآيفون والمتصفح بنفس الشكل)
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
pdfjs.GlobalWorkerOptions.workerSrc = new URL('./pdf.worker.min.js', document.baseURI).href;
export default pdfjs;
export const getDocument = (o) => pdfjs.getDocument({ isEvalSupported: false, ...o });
