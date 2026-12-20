// النسخة الاحتياطية .petradocs — نفس صيغة تطبيق الأندرويد بالضبط (Crypto.kt):
// ترويسة "PETRADOC"|1|iterations|salt16، ثم أرشيف مشفر قطع AES-256-GCM (كل قطعة 256KB وبيانات مصادقتها الترويسة+رقمها+علامة الأخيرة).
import { docTypeOf, statusOf } from './model.js';
import { ymd } from './dates.js';

const MAGIC = new TextEncoder().encode('PETRADOC');
const VERSION = 1, CHUNK = 256 * 1024;
export const ITERATIONS = 210000;
export class BackupError extends Error {}
const subtle = () => globalThis.crypto.subtle;

async function derive(password, salt, iterations) {
  const base = await subtle().importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
function aad(header, index, last) {
  const a = new Uint8Array(header.length + 9); a.set(header); const dv = new DataView(a.buffer);
  dv.setBigInt64(header.length, BigInt(index)); a[header.length + 8] = last ? 1 : 0; return a;
}

// ---------------------------------------------------------- بايتات مثل DataOutputStream
class W {
  constructor() { this.parts = []; this.len = 0; }
  bytes(u8) { this.parts.push(u8); this.len += u8.length; }
  int(v) { const b = new Uint8Array(4); new DataView(b.buffer).setInt32(0, v); this.bytes(b); }
  long(v) { const b = new Uint8Array(8); new DataView(b.buffer).setBigInt64(0, BigInt(v)); this.bytes(b); }
  bool(v) { this.bytes(Uint8Array.of(v ? 1 : 0)); }
  byte(v) { this.bytes(Uint8Array.of(v)); }
  str(s) { const b = new TextEncoder().encode(s ?? ''); this.int(b.length); this.bytes(b); }
  utf(s) { // writeUTF (UTF-8 معدل + طول بايتين)
    const out = []; for (const ch of s) { const c = ch.codePointAt(0);
      const units = c > 0xffff ? [0xd800 + ((c - 0x10000) >> 10), 0xdc00 + ((c - 0x10000) & 0x3ff)] : [c];
      for (const u of units) { if (u >= 1 && u <= 0x7f) out.push(u); else if (u <= 0x7ff) out.push(0xc0 | (u >> 6), 0x80 | (u & 0x3f)); else out.push(0xe0 | (u >> 12), 0x80 | ((u >> 6) & 0x3f), 0x80 | (u & 0x3f)); } }
    const b = new Uint8Array(2); new DataView(b.buffer).setUint16(0, out.length); this.bytes(b); this.bytes(Uint8Array.from(out));
  }
  nlong(v) { this.bool(v != null); if (v != null) this.long(v); }
  date(iso) { this.nlong(iso ? epochDay(iso) : null); }
  done() { const o = new Uint8Array(this.len); let p = 0; for (const x of this.parts) { o.set(x, p); p += x.length; } return o; }
}
class R {
  constructor(u8) { this.u = u8; this.dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); this.p = 0; }
  need(n) { if (this.p + n > this.u.length) throw new BackupError('الملف تالف'); }
  int() { this.need(4); const v = this.dv.getInt32(this.p); this.p += 4; return v; }
  long() { this.need(8); const v = Number(this.dv.getBigInt64(this.p)); this.p += 8; return v; }
  bool() { this.need(1); return this.u[this.p++] !== 0; }
  byte() { this.need(1); return this.dv.getInt8(this.p++); }
  bytes(n) { this.need(n); const b = this.u.subarray(this.p, this.p + n); this.p += n; return b; }
  str() { const n = this.int(); if (n < 0 || n > 4000000) throw new BackupError('الملف تالف'); return new TextDecoder().decode(this.bytes(n)); }
  utf() { this.need(2); const n = this.dv.getUint16(this.p); this.p += 2; const b = this.bytes(n); let s = '';
    for (let i = 0; i < b.length;) { const x = b[i]; if (x < 0x80) { s += String.fromCharCode(x); i++; } else if ((x & 0xe0) === 0xc0) { s += String.fromCharCode(((x & 0x1f) << 6) | (b[i + 1] & 0x3f)); i += 2; } else { s += String.fromCharCode(((x & 0x0f) << 12) | ((b[i + 1] & 0x3f) << 6) | (b[i + 2] & 0x3f)); i += 3; } }
    return s; }
  count() { const n = this.int(); if (n < 0 || n > 1000000) throw new BackupError('الملف تالف'); return n; }
  nlong() { return this.bool() ? this.long() : null; }
  date() { const d = this.nlong(); return d == null ? null : fromEpochDay(d); }
}
const epochDay = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 86400000); };
const fromEpochDay = (n) => { const t = new Date(n * 86400000); return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); };

// «انتهاء الدخول» مو موجود بصيغة الأندرويد، فينحفظ بمفتاح إعدادات حتى تبقى الصيغة نفسها
const ENTRY_EXPIRY_KEY = 'ios_entry_expiry';
export function serialize(s) {
  const d = new W();
  d.int(2);
  const ee = Object.fromEntries(s.workers.filter((w) => w.entryExpiry).map((w) => [w.id, w.entryExpiry]));
  const settings = { ...s.settings }; delete settings[ENTRY_EXPIRY_KEY];
  if (Object.keys(ee).length) settings[ENTRY_EXPIRY_KEY] = JSON.stringify(ee);
  const keys = Object.keys(settings).sort();
  d.int(keys.length); for (const k of keys) { d.str(k); d.str(String(settings[k])); }
  d.int(s.workers.length);
  for (const w of s.workers) {
    d.long(w.id); d.str(w.nameEn); d.str(w.nameAr); d.str(w.passportNo); d.str(w.nationality); d.date(w.birthDate); d.str(w.sex ?? '');
    d.date(w.passportExpiry); d.nlong(w.sponsorId); d.str(w.status); d.str(w.phone); d.str(w.notes); d.long(w.createdAt);
    d.str(w.birthPlace); d.date(w.passportIssue); d.date(w.entryDate); d.str(w.entryPort); d.str(w.photo);
  }
  d.int(s.sponsors.length);
  for (const p of s.sponsors) { d.long(p.id); d.str(p.nameAr); d.str(p.nameEn); d.str(p.nationalId); d.str(p.phone); d.str(p.address); d.str(p.notes); d.long(p.createdAt); }
  d.int(s.documents.length);
  for (const x of s.documents) {
    d.long(x.id); d.str(x.type); d.nlong(x.workerId); d.nlong(x.sponsorId); d.str(x.title); d.str(x.fileName); d.str(x.storedName); d.str(x.mime);
    d.int(x.pages); d.str(x.number); d.date(x.issueDate); d.date(x.expiryDate); d.str(x.extracted); d.str(x.source); d.long(x.createdAt);
  }
  return d.done();
}
export function deserialize(bytes) {
  const d = new R(bytes);
  const version = d.int(); if (version < 1 || version > 2) throw new BackupError('إصدار البيانات غير مدعوم');
  const settings = {}; for (let i = d.count(); i > 0; i--) { const k = d.str(); settings[k] = d.str(); }
  const workers = []; for (let i = d.count(); i > 0; i--) {
    const w = { id: d.long(), nameEn: d.str(), nameAr: d.str(), passportNo: d.str(), nationality: d.str(), birthDate: d.date(), sex: d.str()[0] ?? null,
      passportExpiry: d.date(), sponsorId: d.nlong(), status: statusOf(d.str()), phone: d.str(), notes: d.str(), createdAt: d.long(),
      birthPlace: '', passportIssue: null, entryDate: null, entryPort: '', photo: '' };
    if (version >= 2) Object.assign(w, { birthPlace: d.str(), passportIssue: d.date(), entryDate: d.date(), entryPort: d.str(), photo: d.str() });
    workers.push(w);
  }
  const sponsors = []; for (let i = d.count(); i > 0; i--) sponsors.push({ id: d.long(), nameAr: d.str(), nameEn: d.str(), nationalId: d.str(), phone: d.str(), address: d.str(), notes: d.str(), createdAt: d.long() });
  const documents = []; for (let i = d.count(); i > 0; i--) {
    const x = { id: d.long(), type: docTypeOf(d.str()), workerId: d.nlong(), sponsorId: d.nlong(), title: d.str(), fileName: d.str(), storedName: d.str(), mime: d.str(), pages: d.int(), number: d.str(), issueDate: d.date(), expiryDate: d.date(), extracted: d.str() };
    const src = d.str(); x.source = ['MRZ', 'AI', 'MANUAL'].includes(src) ? src : 'MANUAL'; x.createdAt = d.long();
    documents.push(x);
  }
  let ee = {}; try { ee = JSON.parse(settings[ENTRY_EXPIRY_KEY] || '{}'); } catch {}
  delete settings[ENTRY_EXPIRY_KEY];
  for (const w of workers) w.entryExpiry = /^\d{4}-\d{2}-\d{2}$/.test(ee[w.id] ?? '') ? ee[w.id] : null;
  return { workers, sponsors, documents, settings };
}

/** files: [[storedName, Uint8Array (غير مشفر)]] */
export async function encryptBackup(snapshot, files, password, iterations = ITERATIONS) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const header = new W(); header.bytes(MAGIC); header.byte(VERSION); header.int(iterations); header.bytes(salt);
  const head = header.done();
  const key = await derive(password, salt, iterations);
  const a = new W();
  const snap = serialize(snapshot);
  a.byte(1); a.utf(''); a.long(snap.length); a.bytes(snap);
  for (const [name, data] of files) { a.byte(2); a.utf(name); a.long(data.length); a.bytes(data); }
  a.byte(9); a.utf(''); a.long(0);
  const plain = a.done();
  const out = new W(); out.bytes(head);
  for (let i = 0, idx = 0; ; idx++) {
    const chunk = plain.subarray(i, i + CHUNK); i += CHUNK;
    const last = i >= plain.length;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: aad(head, idx, last) }, key, chunk));
    out.int(ct.length); out.bytes(iv); out.bytes(ct);
    if (last) break;
  }
  return out.done();
}

/** يرجع {snapshot, files: Map(name → Uint8Array)}. */
export async function decryptBackup(bytes, password) {
  if (bytes.length < 29) throw new BackupError('الملف مو نسخة احتياطية');
  const head = bytes.subarray(0, 29);
  if (!head.subarray(0, 8).every((b, i) => b === MAGIC[i])) throw new BackupError('الملف مو نسخة احتياطية من مستندات البتراء');
  if (head[8] !== VERSION) throw new BackupError('إصدار النسخة غير مدعوم');
  const iterations = new DataView(head.buffer, head.byteOffset).getInt32(9);
  if (iterations < 10000 || iterations > 10000000) throw new BackupError('الملف تالف');
  const key = await derive(password, head.slice(13, 29), iterations);
  const r = new R(bytes.subarray(29)); const parts = []; let idx = 0, done = false;
  while (!done) {
    if (r.p >= r.u.length) throw new BackupError('الملف ناقص أو مقطوع');
    const len = r.int(); if (len < 16 || len > CHUNK + 16) throw new BackupError('الملف تالف');
    const iv = r.bytes(12), ct = r.bytes(len);
    let pt = null;
    for (const asLast of [false, true]) {
      try { pt = new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv, additionalData: aad(head, idx, asLast) }, key, ct)); done = asLast; break; } catch { /* نجرب الثانية */ }
    }
    if (!pt) throw new BackupError('كلمة المرور غلط أو الملف تالف');
    parts.push(pt); idx++;
  }
  const total = parts.reduce((n, p) => n + p.length, 0); const plain = new Uint8Array(total); let o = 0; for (const p of parts) { plain.set(p, o); o += p.length; }
  const a = new R(plain); let snapshot = null; const files = new Map();
  for (;;) {
    const type = a.byte(); const name = a.utf(); const size = a.long();
    if (size < 0 || size > 2 ** 31) throw new BackupError('الملف تالف');
    if (type === 1) snapshot = deserialize(a.bytes(size).slice());
    else if (type === 2) files.set(name, a.bytes(size).slice());
    else if (type === 9) { if (!snapshot) throw new BackupError('النسخة ما بيها بيانات'); return { snapshot, files }; }
    else throw new BackupError('الملف تالف');
  }
}
