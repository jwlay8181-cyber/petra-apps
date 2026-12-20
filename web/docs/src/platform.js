// طبقة المنصة: نفس الكود يشتغل كموقع (PWA) وكتطبيق آيفون أصلي (Capacitor).
// بالتطبيق الأصلي: التخزين بملفات التطبيق نفسه، والمشاركة والاهتزاز وإبقاء الشاشة من النظام.
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { KeepAwake } from '@capacitor-community/keep-awake';

export const isNative = () => Capacitor.isNativePlatform();

const b64 = {
  to: (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); },
  from: (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)),
};

/** مخزن مفاتيح/قيم بملفات التطبيق (Directory.Data، يبقى ويا نسخة الآيفون الاحتياطية). القيم JSON، والـ Uint8Array تنحفظ base64. */
export function fsStore(folder) {
  const path = (k) => `${folder}/${encodeURIComponent(k)}`;
  const enc = (v) => JSON.stringify(v, (_, x) => (x instanceof Uint8Array ? { $b: b64.to(x) } : x));
  const dec = (s) => JSON.parse(s, (_, x) => (x && typeof x === 'object' && typeof x.$b === 'string' && Object.keys(x).length === 1 ? b64.from(x.$b) : x));
  return {
    async get(k) {
      for (const p of [path(k), path(k) + '.tmp']) {
        try { const r = await Filesystem.readFile({ path: p, directory: Directory.Data, encoding: Encoding.UTF8 }); return dec(r.data); } catch { /* نجرب اللي بعده */ }
      }
      return undefined;
    },
    async set(k, v) {
      // نكتب لملف مؤقت ثم نبدله، حتى ما ينقطع الملف إذا انطفى الجهاز بنص الكتابة
      const tmp = path(k) + '.tmp';
      await Filesystem.writeFile({ path: tmp, data: enc(v), directory: Directory.Data, encoding: Encoding.UTF8, recursive: true });
      try { await Filesystem.rename({ from: tmp, to: path(k), directory: Directory.Data, toDirectory: Directory.Data }); }
      catch { await Filesystem.deleteFile({ path: path(k), directory: Directory.Data }).catch(() => {}); await Filesystem.rename({ from: tmp, to: path(k), directory: Directory.Data, toDirectory: Directory.Data }); }
    },
    async del(k) { try { await Filesystem.deleteFile({ path: path(k), directory: Directory.Data }); } catch {} },
    async keys() {
      try { const r = await Filesystem.readdir({ path: folder, directory: Directory.Data }); return r.files.map((f) => decodeURIComponent(f.name)).filter((n) => !n.endsWith('.tmp')); }
      catch { return []; }
    },
    async clear() { try { await Filesystem.rmdir({ path: folder, directory: Directory.Data, recursive: true }); } catch {} },
  };
}

export async function shareText(text) {
  if (isNative()) { try { await Share.share({ text }); } catch {} return true; }
  try { if (navigator.share) { await navigator.share({ text }); return true; } } catch (e) { if (e?.name === 'AbortError') return true; }
  return false;
}

/** ملف للمشاركة أو الحفظ (نسخة احتياطية، مستند). */
export async function shareFile(bytes, name, mime = 'application/octet-stream') {
  if (isNative()) {
    const w = await Filesystem.writeFile({ path: `share/${name}`, data: b64.to(bytes), directory: Directory.Cache, recursive: true });
    try { await Share.share({ title: name, files: [w.uri] }); } catch { /* المستخدم سكّر القائمة */ }
    return;
  }
  const file = new File([bytes], name, { type: mime });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export function haptic(kind = 'success') {
  if (isNative()) {
    if (kind === 'light') Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
    else if (kind === 'warning') Haptics.notification({ type: NotificationType.Warning }).catch(() => {});
    else Haptics.notification({ type: NotificationType.Success }).catch(() => {});
    return;
  }
  navigator.vibrate?.(kind === 'light' ? 15 : [20, 40, 20]);
}

let wake = null;
/** إبقاء الشاشة شاغلة (وضع العرض، الاستيراد). */
export async function keepAwake(on) {
  if (isNative()) { try { on ? await KeepAwake.keepAwake() : await KeepAwake.allowSleep(); } catch {} return; }
  try {
    if (on && 'wakeLock' in navigator && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener?.('release', () => { wake = null; }); }
    else if (!on && wake) { await wake.release(); wake = null; }
  } catch {}
}
export async function rewake() { if (wake === null && keepAwake.wanted) await keepAwake(true); }

export function registerSW() {
  if (isNative() || !('serviceWorker' in navigator) || location.protocol === 'file:') return;
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
