// النسخة الاحتياطية بنفس صيغة تطبيق الأندرويد (.petra) حتى تنتقل البيانات بين الأندرويد والآيفون:
//   "PETRADLY" | version(1) | iterations(int32) | salt(16) | iv(12) | AES-256-GCM(ciphertext+tag)، AAD = "PETRADLY"
// المحتوى: سلسلة ثنائية big-endian مثل DataOutputStream بالجافا.
const MAGIC = new TextEncoder().encode('PETRADLY');
const FORMAT_VERSION = 1;
const PAYLOAD_VERSION = 1;
export const DEFAULT_ITERATIONS = 210000;
const MIN_ITERATIONS = 10000;

export class BackupError extends Error {}

const subtle = () => globalThis.crypto.subtle;

async function deriveKey(password, salt, iterations) {
  const base = await subtle().importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

class Writer {
  constructor() { this.parts = []; this.size = 0; }
  bytes(b) { this.parts.push(b); this.size += b.length; }
  int(v) { const b = new Uint8Array(4); new DataView(b.buffer).setInt32(0, v); this.bytes(b); }
  long(v) { const b = new Uint8Array(8); new DataView(b.buffer).setBigInt64(0, BigInt(v)); this.bytes(b); }
  bool(v) { this.bytes(new Uint8Array([v ? 1 : 0])); }
  str(s) { const b = new TextEncoder().encode(s ?? ''); this.int(b.length); this.bytes(b); }
  nlong(v) { this.bool(v != null); if (v != null) this.long(v); }
  done() { const out = new Uint8Array(this.size); let o = 0; for (const p of this.parts) { out.set(p, o); o += p.length; } return out; }
}

class Reader {
  constructor(b) { this.b = b; this.v = new DataView(b.buffer, b.byteOffset, b.byteLength); this.o = 0; }
  need(n) { if (this.o + n > this.b.length) throw new BackupError('محتوى النسخة تالف'); }
  int() { this.need(4); const x = this.v.getInt32(this.o); this.o += 4; return x; }
  long() {
    this.need(8); const x = this.v.getBigInt64(this.o); this.o += 8;
    if (x > BigInt(Number.MAX_SAFE_INTEGER) || x < BigInt(Number.MIN_SAFE_INTEGER)) throw new BackupError('محتوى النسخة تالف');
    return Number(x);
  }
  bool() { this.need(1); return this.b[this.o++] !== 0; }
  str() { const n = this.int(); if (n < 0 || n > 1000000) throw new BackupError('محتوى النسخة تالف'); this.need(n); const s = new TextDecoder('utf-8', { fatal: true }).decode(this.b.subarray(this.o, this.o + n)); this.o += n; return s; }
  count() { const n = this.int(); if (n < 0 || n > 5000000) throw new BackupError('محتوى النسخة تالف'); return n; }
  nlong() { return this.bool() ? this.long() : null; }
}

export function serialize(s) {
  const w = new Writer();
  w.int(PAYLOAD_VERSION);
  const keys = Object.keys(s.settings).sort();
  w.int(keys.length);
  for (const k of keys) { w.str(k); w.str(String(s.settings[k])); }
  w.int(s.workers.length);
  for (const x of s.workers) { w.long(x.id); w.str(x.name); w.str(x.phone || ''); w.str(x.note || ''); w.long(x.createdAt || 0); }
  w.int(s.categories.length);
  for (const c of s.categories) { w.long(c.id); w.str(c.name); w.str(c.kind); w.str(c.icon || 'other'); w.int(c.sort || 0); }
  w.int(s.txs.length);
  for (const t of s.txs) {
    w.long(t.id); w.str(t.type); w.str(t.currency); w.long(t.amount); w.long(t.occurredAt); w.nlong(t.categoryId); w.nlong(t.workerId);
    w.str(t.party || ''); w.str(t.note || ''); w.long(t.createdAt || 0); w.long(t.updatedAt || 0);
  }
  return w.done();
}

export function deserialize(bytes) {
  const r = new Reader(bytes);
  if (r.int() !== PAYLOAD_VERSION) throw new BackupError('إصدار البيانات غير مدعوم');
  const settings = {};
  for (let i = 0, n = r.count(); i < n; i++) settings[r.str()] = r.str();
  const workers = [];
  for (let i = 0, n = r.count(); i < n; i++) workers.push({ id: r.long(), name: r.str(), phone: r.str(), note: r.str(), createdAt: r.long() });
  const categories = [];
  for (let i = 0, n = r.count(); i < n; i++) {
    const c = { id: r.long(), name: r.str(), kind: r.str(), icon: r.str(), sort: r.int() };
    if (c.kind !== 'INCOME' && c.kind !== 'EXPENSE') throw new BackupError('محتوى النسخة تالف');
    categories.push(c);
  }
  const txs = [];
  for (let i = 0, n = r.count(); i < n; i++) {
    const t = { id: r.long(), type: r.str(), currency: r.str(), amount: r.long(), occurredAt: r.long(), categoryId: r.nlong(), workerId: r.nlong(), party: r.str(), note: r.str(), createdAt: r.long(), updatedAt: r.long() };
    if (t.type !== 'INCOME' && t.type !== 'EXPENSE') throw new BackupError('محتوى النسخة تالف');
    txs.push(t);
  }
  if (r.o !== bytes.length) throw new BackupError('محتوى النسخة تالف');
  return { workers, categories, txs, settings };
}

export async function encryptBackup(snapshot, password, iterations = DEFAULT_ITERATIONS) {
  if (!password) throw new BackupError('اكتب كلمة مرور');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, iterations);
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: MAGIC, tagLength: 128 }, key, serialize(snapshot)));
  const out = new Uint8Array(MAGIC.length + 1 + 4 + 16 + 12 + ct.length);
  let o = 0;
  out.set(MAGIC, o); o += MAGIC.length;
  out[o++] = FORMAT_VERSION;
  new DataView(out.buffer).setInt32(o, iterations); o += 4;
  out.set(salt, o); o += 16;
  out.set(iv, o); o += 12;
  out.set(ct, o);
  return out;
}

export async function decryptBackup(data, password) {
  const b = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (b.length < MAGIC.length + 1 + 4 + 16 + 12 + 16) throw new BackupError('الملف مو نسخة احتياطية صالحة');
  for (let i = 0; i < MAGIC.length; i++) if (b[i] !== MAGIC[i]) throw new BackupError('الملف مو نسخة احتياطية من دفتر البتراء');
  let o = MAGIC.length;
  if (b[o++] !== FORMAT_VERSION) throw new BackupError('إصدار النسخة غير مدعوم');
  const iterations = new DataView(b.buffer, b.byteOffset).getInt32(o); o += 4;
  if (iterations < MIN_ITERATIONS || iterations > 10000000) throw new BackupError('الملف تالف');
  const salt = b.slice(o, o + 16); o += 16;
  const iv = b.slice(o, o + 12); o += 12;
  const ct = b.slice(o);
  const key = await deriveKey(password, salt, iterations);
  let plain;
  try { plain = new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv, additionalData: MAGIC, tagLength: 128 }, key, ct)); }
  catch { throw new BackupError('كلمة المرور غلط أو الملف تالف'); }
  try { return deserialize(plain); } catch (e) { throw e instanceof BackupError ? e : new BackupError('محتوى النسخة تالف'); }
}
