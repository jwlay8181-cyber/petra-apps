// فتح التطبيق بالبصمة (Face ID) بتطبيق الآيفون الأصلي. بالمتصفح ما تطلع.
import { registerPlugin } from '@capacitor/core';
import { isNative } from './platform.js';

const Secure = registerPlugin('PetraSecure');

/** {available, type, enabled} — type: faceID | touchID */
export async function bioStatus() {
  if (!isNative()) return { available: false, type: 'none', enabled: false };
  try { return await Secure.status(); } catch { return { available: false, type: 'none', enabled: false }; }
}
export const bioName = (type) => (type === 'touchID' ? 'بصمة الإصبع' : 'بصمة الوجه (Face ID)');
export const bioEnable = (pin) => Secure.enable({ secret: pin });
export const bioDisable = () => Secure.disable().catch(() => {});
/** يرجع الرمز إذا البصمة نجحت، أو null إذا انلغت أو ما تطابقت. */
export async function bioUnlock(reason) {
  try { const r = await Secure.unlock({ reason }); return r.secret; }
  catch (e) { if (e?.code === 'notFound') await bioDisable(); return null; }
}
