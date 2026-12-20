import { kv, files } from './domain/db.js';
import { createVault, openVault, changePin as rewrapPin, seal, unseal, lockoutMs } from './domain/vault.js';
import { emptySnapshot, SettingKeys, DEFAULT_MANAGER, DEFAULT_COMPANY, newWorker, newSponsor, newDocument } from './domain/model.js';
import { encryptBackup, decryptBackup } from './domain/backup.js';

const PREFS_KEY = 'petra_docs_prefs';
const defaultPrefs = { theme: 'dark', autoLockMin: 1, lastBackup: 0 };
const loadPrefs = () => { try { return { ...defaultPrefs, ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') }; } catch { return { ...defaultPrefs }; } };
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')) + '.enc';

export const store = {
  state: { phase: 'loading', data: null, prefs: loadPrefs(), lock: { fails: 0, until: 0 }, toast: null, effect: null },
  listeners: new Set(), key: null, meta: null, saving: Promise.resolve(), urls: new Map(),

  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
  set(patch) { this.state = { ...this.state, ...patch }; this.listeners.forEach((f) => f(this.state)); },

  async init() {
    window.__boot = 'init: reading vault';
    this.meta = await kv.get('vault');
    window.__boot = 'init: vault read';
    if (!this.meta) return this.set({ phase: 'setup' });
    this.set({ phase: 'locked', lock: { fails: this.meta.fails || 0, until: this.meta.until || 0 } });
  },
  async setupPin(pin) {
    const { meta, key } = await createVault(pin);
    this.meta = { ...meta, fails: 0, until: 0 }; this.key = key;
    const data = emptySnapshot();
    data.settings[SettingKeys.MANAGER] = DEFAULT_MANAGER; data.settings[SettingKeys.COMPANY] = DEFAULT_COMPANY;
    await kv.set('vault', this.meta);
    this.set({ data, phase: 'ready' });
    await this.persist();
    try { await navigator.storage?.persist?.(); } catch {}
  },
  lockRemaining() { return Math.max(0, (this.state.lock.until || 0) - Date.now()); },
  async unlock(pin) {
    if (this.lockRemaining() > 0) return false;
    const o = await openVault(this.meta, pin);
    if (!o) {
      const fails = (this.meta.fails || 0) + 1; const until = lockoutMs(fails) ? Date.now() + lockoutMs(fails) : 0;
      this.meta = { ...this.meta, fails, until }; await kv.set('vault', this.meta);
      this.set({ lock: { fails, until } }); return false;
    }
    this.key = o.key;
    const box = await kv.get('data');
    const data = box ? await unseal(this.key, box) : emptySnapshot();
    this.meta = { ...this.meta, fails: 0, until: 0 }; await kv.set('vault', this.meta);
    this.set({ data, phase: 'ready', lock: { fails: 0, until: 0 } });
    return true;
  },
  lockNow() {
    if (this.state.phase !== 'ready' || this.busy) return;
    this.key = null; this.urls.forEach((u) => URL.revokeObjectURL(u)); this.urls.clear();
    this.set({ phase: 'locked', data: null });
  },
  async changePin(oldPin, newPin) { const m = await rewrapPin(this.meta, oldPin, newPin); if (!m) return false; this.meta = { ...m, fails: 0, until: 0 }; await kv.set('vault', this.meta); return true; },
  async verifyPin(pin) { return !!(await openVault(this.meta, pin)); },

  // ------------------------------------------------------------ data
  persist() {
    const data = this.state.data, key = this.key;
    if (!data || !key) return this.saving;
    this.saving = this.saving.then(async () => kv.set('data', await seal(key, data))).catch((e) => this.toast('تعذر الحفظ: ' + e.message));
    return this.saving;
  },
  update(fn) {
    const d = this.state.data;
    const next = fn({ ...d, workers: [...d.workers], sponsors: [...d.sponsors], documents: [...d.documents], settings: { ...d.settings } });
    this.set({ data: next });
    return this.persist();
  },
  nextId: (list) => list.reduce((m, x) => Math.max(m, x.id), 0) + 1,

  saveWorker(w) {
    let id = w.id;
    return this.update((d) => {
      if (!id) { id = this.nextId(d.workers); d.workers.push(newWorker({ ...w, id })); }
      else d.workers = d.workers.map((x) => (x.id === id ? { ...x, ...w } : x));
      return d;
    }).then(() => id);
  },
  async deleteWorker(id) {
    const d = this.state.data; const w = d.workers.find((x) => x.id === id);
    const gone = d.documents.filter((x) => x.workerId === id).map((x) => x.storedName);
    await this.update((s) => { s.workers = s.workers.filter((x) => x.id !== id); s.documents = s.documents.filter((x) => x.workerId !== id); return s; });
    for (const n of [...gone, w?.photo].filter(Boolean)) await this.deleteFile(n);
  },
  saveSponsor(p) {
    let id = p.id;
    return this.update((d) => {
      if (!id) { id = this.nextId(d.sponsors); d.sponsors.push(newSponsor({ ...p, id })); }
      else d.sponsors = d.sponsors.map((x) => (x.id === id ? { ...x, ...p } : x));
      return d;
    }).then(() => id);
  },
  async deleteSponsor(id) {
    const gone = this.state.data.documents.filter((x) => x.sponsorId === id && !x.workerId).map((x) => x.storedName);
    await this.update((d) => {
      d.sponsors = d.sponsors.filter((x) => x.id !== id);
      d.workers = d.workers.map((w) => (w.sponsorId === id ? { ...w, sponsorId: null } : w));
      d.documents = d.documents.filter((x) => !(x.sponsorId === id && !x.workerId)).map((x) => (x.sponsorId === id ? { ...x, sponsorId: null } : x));
      return d;
    });
    for (const n of gone) await this.deleteFile(n);
  },
  async addDocument(doc, bytes) {
    const storedName = await this.putFile(bytes);
    let id;
    await this.update((d) => { id = this.nextId(d.documents); d.documents.push(newDocument({ ...doc, id, storedName })); return d; });
    return id;
  },
  saveDocument(doc) { return this.update((d) => { d.documents = d.documents.map((x) => (x.id === doc.id ? { ...x, ...doc } : x)); return d; }); },
  async deleteDocument(id) {
    const doc = this.state.data.documents.find((x) => x.id === id);
    await this.update((d) => { d.documents = d.documents.filter((x) => x.id !== id); return d; });
    if (doc) await this.deleteFile(doc.storedName);
  },
  setSetting(k, v) { return this.update((d) => { d.settings[k] = String(v); return d; }); },
  setPrefs(p) { const prefs = { ...this.state.prefs, ...p }; localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); this.set({ prefs }); },

  // ------------------------------------------------------------ encrypted files
  async putFile(bytes, name = uuid()) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(name) }, this.key, bytes));
    await files.set(name, { iv, ct });
    return name;
  },
  async getFile(name) {
    const rec = await files.get(name);
    if (!rec) return null;
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv, additionalData: new TextEncoder().encode(name) }, this.key, rec.ct));
  },
  async fileUrl(name, mime = 'image/jpeg') {
    if (!name) return null;
    if (this.urls.has(name)) return this.urls.get(name);
    const b = await this.getFile(name); if (!b) return null;
    const u = URL.createObjectURL(new Blob([b], { type: mime })); this.urls.set(name, u); return u;
  },
  async deleteFile(name) { if (!name) return; await files.del(name); const u = this.urls.get(name); if (u) { URL.revokeObjectURL(u); this.urls.delete(name); } },

  // ------------------------------------------------------------ backup (.petradocs، نفس صيغة الأندرويد)
  async exportBackup(password, onProgress = () => {}) {
    const d = this.state.data;
    const names = [...new Set([...d.documents.map((x) => x.storedName), ...d.workers.map((w) => w.photo)].filter(Boolean))];
    const list = [];
    for (let i = 0; i < names.length; i++) { const b = await this.getFile(names[i]); if (b) list.push([names[i], b]); onProgress((i + 1) / (names.length + 1)); }
    const bytes = await encryptBackup(d, list, password);
    this.setPrefs({ lastBackup: Date.now() });
    return bytes;
  },
  readBackup: (bytes, password) => decryptBackup(bytes, password),
  async applyBackup({ snapshot, files: fs }) {
    this.busy = true;
    try {
      const old = await files.keys();
      for (const [name, data] of fs) await this.putFile(data, name);
      this.set({ data: snapshot });
      await this.persist();
      const keep = new Set(fs.keys());
      for (const n of old) if (!keep.has(n)) await files.del(n);
      this.urls.forEach((u) => URL.revokeObjectURL(u)); this.urls.clear();
    } finally { this.busy = false; }
  },

  toast(text) { const id = Date.now(); this.set({ toast: { text, id } }); setTimeout(() => { if (this.state.toast?.id === id) this.set({ toast: null }); }, 2800); },
  celebrate(kind) { this.set({ effect: { kind, at: Date.now() } }); },
};
