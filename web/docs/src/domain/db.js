// IndexedDB: 'kv' للخزنة والبيانات المشفرة، و'files' لملفات المستندات (كل ملف مشفر لوحده).
const NAME = 'petra_docs_web';
let dbp = null;
function open() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('files'); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => res(req?.result);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  });
}
const mk = (store) => ({
  get: (k) => tx(store, 'readonly', (s) => s.get(k)),
  set: (k, v) => tx(store, 'readwrite', (s) => s.put(v, k)),
  del: (k) => tx(store, 'readwrite', (s) => s.delete(k)),
  keys: () => tx(store, 'readonly', (s) => s.getAllKeys()),
  clear: () => tx(store, 'readwrite', (s) => s.clear()),
});
import { isNative, fsStore } from '../platform.js';
// بتطبيق الآيفون الأصلي البيانات والملفات تنحفظ بملفات التطبيق (أثبت من تخزين المتصفح)
export const kv = isNative() ? fsStore('petra-docs/kv') : mk('kv');
export const files = isNative() ? fsStore('petra-docs/files') : mk('files');
