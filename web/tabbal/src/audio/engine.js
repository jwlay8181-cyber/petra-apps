// المشغل: الأغنية والإيقاع على نفس ساعة الصوت حتى يمشون سوا بالضبط.
import { renderVoices, LEVEL } from './drums.js';
import { schedule, styleById } from './patterns.js';
import { rescaleBeats } from './beat.js';

const LOOKAHEAD = 0.25, TICK = 30;
const PAN = { riq: 0.25, hat: -0.2, ohat: -0.25, tek: 0.12, ka: -0.12, clap: 0.08 };

export class Engine {
  constructor() {
    this.ctx = null; this.buffer = null; this.analysis = null;
    this.settings = { style: 'choubi', full: true, songGain: 1, drumGain: 0.8, tempo: 1, barShift: 0, nudgeMs: 0 };
    this.playing = false; this.offset = 0; this.t0 = 0; this.events = []; this.ei = 0; this.live = new Set();
    this.listeners = new Set();
  }
  on(f) { this.listeners.add(f); return () => this.listeners.delete(f); }
  emit() { for (const f of this.listeners) f(this); }

  ensureCtx() {
    if (this.ctx) return this.ctx;
    // بالآيفون: صوت «تشغيل» حتى يطلع حتى لو زر الصامت مفعّل
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    const C = window.AudioContext || window.webkitAudioContext;
    this.ctx = new C({ latencyHint: 'playback' });
    this.master = this.ctx.createDynamicsCompressor();
    this.master.threshold.value = -6; this.master.ratio.value = 6; this.master.attack.value = 0.003; this.master.release.value = 0.12;
    this.master.connect(this.ctx.destination);
    this.songBus = this.ctx.createGain(); this.songBus.connect(this.master);
    this.drumBus = this.ctx.createGain(); this.drumBus.connect(this.master);
    const raw = renderVoices(this.ctx.sampleRate);
    this.voices = {}; this.rawVoices = raw;
    for (const [k, a] of Object.entries(raw)) { const b = this.ctx.createBuffer(1, a.length, this.ctx.sampleRate); b.copyToChannel(a, 0); this.voices[k] = b; }
    this.applyGains();
    return this.ctx;
  }

  async decode(arrayBuffer) {
    const ctx = this.ensureCtx();
    return await new Promise((res, rej) => {
      const p = ctx.decodeAudioData(arrayBuffer, res, (e) => rej(e || new Error('decode')));
      if (p?.catch) p.catch(rej);
    });
  }

  load(buffer, analysis) {
    this.stop(); this.buffer = buffer; this.analysis = analysis; this.offset = 0;
    this.rebuild(); this.emit();
  }

  /** الضربات بعد تعديلات المستخدم */
  beats() {
    if (!this.analysis) return [];
    const nud = this.settings.nudgeMs / 1000;
    return rescaleBeats(this.analysis.beats, this.settings.tempo).map((t) => t + nud);
  }
  phase() {
    if (!this.analysis) return 0;
    const base = this.settings.tempo === 1 ? this.analysis.phase : this.settings.tempo === 2 ? this.analysis.phase * 2 : Math.floor(this.analysis.phase / 2);
    return (((base + this.settings.barShift) % 4) + 4) % 4;
  }
  bpm() { return this.analysis ? this.analysis.bpm * this.settings.tempo : 0; }
  rebuild() {
    this.events = schedule(this.beats(), this.phase(), styleById(this.settings.style), { full: this.settings.full });
    this.ei = 0;
    if (this.playing) { this.cancelFuture(); this.seekEvents(this.time()); }
  }
  set(patch) {
    const rb = ['style', 'full', 'tempo', 'barShift', 'nudgeMs'].some((k) => k in patch && patch[k] !== this.settings[k]);
    Object.assign(this.settings, patch);
    this.applyGains();
    if (rb) this.rebuild();
    this.emit();
  }
  applyGains() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.songBus.gain.setTargetAtTime(this.settings.songGain, now, 0.02);
    this.drumBus.gain.setTargetAtTime(this.settings.drumGain, now, 0.02);
  }

  time() { return this.playing ? Math.min(this.duration(), this.offset + (this.ctx.currentTime - this.t0)) : this.offset; }
  duration() { return this.buffer?.duration ?? 0; }

  async play() {
    if (!this.buffer || this.playing) return;
    const ctx = this.ensureCtx();
    if (ctx.state !== 'running') await ctx.resume();
    if (this.offset >= this.duration() - 0.05) this.offset = 0;
    const src = ctx.createBufferSource(); src.buffer = this.buffer; src.connect(this.songBus);
    this.t0 = ctx.currentTime + 0.06;
    src.start(this.t0, this.offset);
    src.onended = () => { if (this.src === src && this.playing) { this.offset = this.duration(); this.halt(); this.emit(); } };
    this.src = src; this.playing = true;
    this.seekEvents(this.offset);
    this.timer = setInterval(() => this.pump(), TICK);
    this.pump(); this.emit();
  }
  pause() { if (!this.playing) return; this.offset = this.time(); this.halt(); this.emit(); }
  stop() { if (this.playing) this.halt(); this.offset = 0; }
  halt() {
    this.playing = false; clearInterval(this.timer);
    try { this.src?.stop(); } catch {}
    this.src = null; this.cancelFuture();
  }
  seek(t) {
    const was = this.playing;
    if (was) this.halt();
    this.offset = Math.max(0, Math.min(this.duration(), t));
    if (was) this.play(); else this.emit();
  }
  seekEvents(t) { this.ei = 0; while (this.ei < this.events.length && this.events[this.ei].t < t - 0.005) this.ei++; }
  cancelFuture() { for (const s of this.live) { try { s.stop(); } catch {} } this.live.clear(); }

  pump() {
    if (!this.playing) return;
    const ctx = this.ctx, songNow = this.time(), until = songNow + LOOKAHEAD;
    while (this.ei < this.events.length && this.events[this.ei].t <= until) {
      const e = this.events[this.ei++];
      const when = this.t0 + (e.t - this.offset);
      if (when < ctx.currentTime - 0.01) continue;
      const s = ctx.createBufferSource(); s.buffer = this.voices[e.v];
      const g = ctx.createGain(); g.gain.value = e.g * (LEVEL[e.v] ?? 0.6);
      let node = s.connect(g);
      if (ctx.createStereoPanner && PAN[e.v]) { const p = ctx.createStereoPanner(); p.pan.value = PAN[e.v]; node = g.connect(p); }
      node.connect(this.drumBus);
      s.start(Math.max(ctx.currentTime, when));
      this.live.add(s); s.onended = () => this.live.delete(s);
    }
  }

  /** وين احنا بالمازورة: رقم الضربة (0..3) والمازورة، للرسم */
  position() {
    const t = this.time(), b = this.beats(), ph = this.phase();
    let lo = 0, hi = b.length - 1, i = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (b[m] <= t) { i = m; lo = m + 1; } else hi = m - 1; }
    if (i < ph) return { beat: -1, bar: -1, frac: 0 };
    const rel = i - ph, frac = b[i + 1] ? (t - b[i]) / (b[i + 1] - b[i]) : 0;
    return { beat: rel % 4, bar: Math.floor(rel / 4), frac };
  }

  exportEvents() { return this.events; }
}

export const engine = new Engine();
