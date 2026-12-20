import { kv } from './domain/db.js';
import { keepAwake } from './platform.js';
import { createVault, openVault, changePin as rewrapPin, seal, unseal, lockoutMs } from './domain/vault.js';
import { emptySnapshot, SettingKeys, DEFAULT_MANAGER, DEFAULT_COMPANY } from './domain/model.js';
import { Ledger, checkSnapshot } from './domain/ledger.js';
import { encryptBackup, decryptBackup } from './domain/backup.js';

const PREFS_KEY = 'petra_daily_prefs';
const defaultPrefs = { theme: 'dark', hideBalance: false, autoLockMin: 1, lastBackup: 0 };

function loadPrefs() {
  try { return { ...defaultPrefs, ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') }; } catch { return { ...defaultPrefs }; }
}

export const store = {
  state: {
    phase: 'loading', // loading | setup | locked | ready
    data: null,
    prefs: loadPrefs(),
    lock: { fails: 0, until: 0 },
    presenting: false,
    toast: null,
    effect: null,
  },
  listeners: new Set(),
  key: null,
  meta: null,
  saving: Promise.resolve(),

  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
  set(patch) { this.state = { ...this.state, ...patch }; this.listeners.forEach((f) => f(this.state)); },

  // ---------------------------------------------------------------- lock
  async init() {
    window.__boot = 'init: reading vault';
    this.meta = await kv.get('vault');
    window.__boot = 'init: vault read';
    if (!this.meta) return this.set({ phase: 'setup' });
    this.set({ phase: 'locked', lock: { fails: this.meta.fails || 0, until: this.meta.until || 0 } });
  },

  async setupPin(pin) {
    const { meta, key } = await createVault(pin);
    this.meta = { ...meta, fails: 0, until: 0 };
    this.key = key;
    const data = emptySnapshot();
    data.settings[SettingKeys.MANAGER] = DEFAULT_MANAGER;
    data.settings[SettingKeys.COMPANY] = DEFAULT_COMPANY;
    await kv.set('vault', this.meta);
    this.set({ data, phase: 'ready' });
    await this.persist();
    try { await navigator.storage?.persist?.(); } catch {}
  },

  lockRemaining() { return Math.max(0, (this.state.lock.until || 0) - Date.now()); },

  /** true = انفتح. */
  async unlock(pin) {
    if (this.lockRemaining() > 0) return false;
    const o = await openVault(this.meta, pin);
    if (!o) {
      const fails = (this.meta.fails || 0) + 1;
      const until = lockoutMs(fails) ? Date.now() + lockoutMs(fails) : 0;
      this.meta = { ...this.meta, fails, until };
      await kv.set('vault', this.meta);
      this.set({ lock: { fails, until } });
      return false;
    }
    this.key = o.key;
    const box = await kv.get('data');
    const data = box ? await unseal(this.key, box) : emptySnapshot();
    this.meta = { ...this.meta, fails: 0, until: 0 };
    await kv.set('vault', this.meta);
    this.set({ data, phase: 'ready', lock: { fails: 0, until: 0 } });
    return true;
  },

  lockNow() {
    if (this.state.phase !== 'ready') return;
    this.key = null;
    if (this.state.presenting) this.setPresenting(false);
    this.set({ phase: 'locked', data: null, presenting: false });
  },

  async changePin(oldPin, newPin) {
    const m = await rewrapPin(this.meta, oldPin, newPin);
    if (!m) return false;
    this.meta = { ...m, fails: 0, until: 0 };
    await kv.set('vault', this.meta);
    return true;
  },

  async verifyPin(pin) { return !!(await openVault(this.meta, pin)); },

  // ---------------------------------------------------------------- data
  persist() {
    const data = this.state.data;
    const key = this.key;
    if (!data || !key) return this.saving;
    this.saving = this.saving.then(async () => kv.set('data', await seal(key, data))).catch((e) => this.toast('تعذر الحفظ: ' + e.message));
    return this.saving;
  },

  update(fn) {
    const d = this.state.data;
    const next = fn({ ...d, workers: [...d.workers], txs: [...d.txs], categories: [...d.categories], settings: { ...d.settings } });
    this.set({ data: next });
    return this.persist();
  },

  nextId(list) { return list.reduce((m, x) => Math.max(m, x.id), 0) + 1; },

  ledger() {
    const d = this.state.data;
    return new Ledger(d.txs, { IQD: Number(d.settings[SettingKeys.opening('IQD')] || 0), USD: Number(d.settings[SettingKeys.opening('USD')] || 0) });
  },

  saveTx(tx) {
    const now = Date.now();
    const isNew = !tx.id;
    return this.update((d) => {
      if (isNew) d.txs.push({ ...tx, id: this.nextId(d.txs), createdAt: now, updatedAt: now });
      else d.txs = d.txs.map((t) => (t.id === tx.id ? { ...t, ...tx, updatedAt: now } : t));
      return d;
    }).then(() => this.set({ effect: { kind: tx.type, at: now, isNew } }));
  },

  deleteTx(id) { return this.update((d) => { d.txs = d.txs.filter((t) => t.id !== id); return d; }); },

  saveWorker(w) {
    let id = w.id;
    return this.update((d) => {
      if (!id) { id = this.nextId(d.workers); d.workers.push({ phone: '', note: '', ...w, id, createdAt: Date.now() }); }
      else d.workers = d.workers.map((x) => (x.id === id ? { ...x, ...w } : x));
      return d;
    }).then(() => id);
  },

  /** حذف عاملة: عملياتها تبقى بس بدون اسم. */
  deleteWorker(id) {
    return this.update((d) => {
      d.workers = d.workers.filter((w) => w.id !== id);
      d.txs = d.txs.map((t) => (t.workerId === id ? { ...t, workerId: null } : t));
      return d;
    });
  },

  setSetting(k, v) { return this.update((d) => { d.settings[k] = String(v); return d; }); },

  setPrefs(p) {
    const prefs = { ...this.state.prefs, ...p };
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    this.set({ prefs });
  },

  // ---------------------------------------------------------------- backup
  async exportBackup(password) {
    const bytes = await encryptBackup(this.state.data, password);
    this.setPrefs({ lastBackup: Date.now() });
    return bytes;
  },

  async readBackup(bytes, password) {
    const s = await decryptBackup(bytes, password);
    const err = checkSnapshot(s);
    if (err) throw new Error(err);
    return s;
  },

  applyBackup(s) { this.set({ data: s }); return this.persist(); },

  // ---------------------------------------------------------------- presentation (داتا شو)
  async setPresenting(on) {
    this.set({ presenting: on });
    document.body.classList.toggle('presenting', on);
    keepAwake.wanted = on;
    await keepAwake(on);
    if (on) this.toast('وضع العرض: الشاشة تبقى مفتوحة والقفل التلقائي متوقف');
  },
  async rewake() { if (this.state.presenting) await keepAwake(true); },

  // ---------------------------------------------------------------- ui
  toast(text) {
    const id = Date.now();
    this.set({ toast: { text, id } });
    setTimeout(() => { if (this.state.toast?.id === id) this.set({ toast: null }); }, 2600);
  },
};
