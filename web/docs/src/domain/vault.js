// خزنة البيانات: مفتاح عشوائي (DEK) يشفر كل البيانات، وهو نفسه مشفر بمفتاح مشتق من الرمز السري.
// بدون الرمز ما تنقرا البيانات حتى لو أحد سحب ملفات المتصفح.
export const PIN_ITERATIONS = 310000;
const subtle = () => globalThis.crypto.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder();

export const b64 = {
  to: (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); },
  from: (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)),
};

async function kek(pin, salt, iterations) {
  const base = await subtle().importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['wrapKey', 'unwrapKey']);
}

/** أول مرة: مفتاح بيانات جديد مغلف بالرمز. يرجع (meta للحفظ، المفتاح). */
export async function createVault(pin, iterations = PIN_ITERATIONS) {
  const dek = await subtle().generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  const meta = await wrap(dek, pin, iterations);
  const usable = await rewrapUsable(dek);
  return { meta, key: usable };
}

async function wrap(dek, pin, iterations) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const k = await kek(pin, salt, iterations);
  const wrapped = new Uint8Array(await subtle().wrapKey('raw', dek, k, { name: 'AES-GCM', iv }));
  return { v: 1, iterations, salt: b64.to(salt), iv: b64.to(iv), wrapped: b64.to(wrapped) };
}

// نسخة غير قابلة للتصدير من المفتاح للاستعمال اليومي
async function rewrapUsable(dek) {
  const raw = new Uint8Array(await subtle().exportKey('raw', dek));
  const key = await subtle().importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  raw.fill(0);
  return key;
}

/** يفتح الخزنة بالرمز. null إذا الرمز غلط. */
export async function openVault(meta, pin) {
  try {
    const k = await kek(pin, b64.from(meta.salt), meta.iterations);
    const dek = await subtle().unwrapKey('raw', b64.from(meta.wrapped), k, { name: 'AES-GCM', iv: b64.from(meta.iv) }, 'AES-GCM', true, ['encrypt', 'decrypt']);
    return { dek, key: await rewrapUsable(dek) };
  } catch { return null; }
}

/** تغيير الرمز: نفس مفتاح البيانات بغلاف جديد. */
export async function changePin(meta, oldPin, newPin) {
  const o = await openVault(meta, oldPin);
  if (!o) return null;
  return wrap(o.dek, newPin, meta.iterations);
}

export async function seal(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))));
  return { iv: b64.to(iv), ct: b64.to(ct) };
}

export async function unseal(key, box) {
  const pt = await subtle().decrypt({ name: 'AES-GCM', iv: b64.from(box.iv) }, key, b64.from(box.ct));
  return JSON.parse(dec.decode(pt));
}

/** إيقاف بعد محاولات غلط: 5 غلط = 30 ثانية، وكل 5 بعدها تتضاعف. */
export function lockoutMs(fails) {
  if (fails < 5) return 0;
  return 30000 * 2 ** Math.min(6, Math.floor((fails - 5) / 5));
}
