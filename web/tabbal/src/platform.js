// طبقة المنصة: نفس الكود موقع، وتطبيق آيفون وأندرويد (Capacitor).
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { KeepAwake } from '@capacitor-community/keep-awake';

export const isNative = () => Capacitor.isNativePlatform();
export const platform = () => Capacitor.getPlatform();

function b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); }

/** يحفظ الملف ويفتح قائمة المشاركة (واتساب، الملفات، تلگرام...). بالمتصفح ينزله. */
export async function saveAndShare(bytes, name, onProgress) {
  if (!isNative()) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' })); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    return { shared: false, downloaded: true };
  }
  const path = `exports/${name}`;
  await Filesystem.deleteFile({ path, directory: Directory.Cache }).catch(() => {});
  // قطع بحجم من مضاعفات 3 حتى الـ base64 ينلصق صح
  const CH = 3 * 1024 * 1024;
  for (let i = 0; i < bytes.length; i += CH) {
    const data = b64(bytes.subarray(i, i + CH));
    if (i === 0) await Filesystem.writeFile({ path, data, directory: Directory.Cache, recursive: true });
    else await Filesystem.appendFile({ path, data, directory: Directory.Cache });
    onProgress?.(Math.min(1, (i + CH) / bytes.length));
  }
  const { uri } = await Filesystem.getUri({ path, directory: Directory.Cache });
  try { await Share.share({ title: name, files: [uri] }); return { shared: true }; }
  catch (e) { if (/cancel/i.test(String(e?.message || e))) return { shared: false, cancelled: true }; throw e; }
}

export async function keepAwake(on) {
  try { if (isNative()) await (on ? KeepAwake.keepAwake() : KeepAwake.allowSleep()); else if (on && navigator.wakeLock) window.__wl = await navigator.wakeLock.request('screen'); else window.__wl?.release?.(); } catch {}
}

export function registerSW() {
  if (isNative() || !('serviceWorker' in navigator) || location.protocol !== 'https:') return;
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
