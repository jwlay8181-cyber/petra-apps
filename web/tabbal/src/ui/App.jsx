import { useEffect, useRef, useState } from 'preact/hooks';
import { Play, Pause, Music2, ArrowRight, Share2, SlidersHorizontal, Minus, Plus, Drum, RotateCcw } from 'lucide-preact';
import { engine } from '../audio/engine.js';
import { STYLES } from '../audio/patterns.js';
import { toMono } from '../audio/beat.js';
import { mixToWav } from '../audio/mixer.js';
import { saveAndShare, keepAwake } from '../platform.js';

const fmt = (s) => { s = Math.max(0, s || 0); return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };
const PREFS = 'tabbal_prefs';
const loadPrefs = () => { try { return JSON.parse(localStorage.getItem(PREFS) || '{}'); } catch { return {}; } };
const savePrefs = (s) => { try { localStorage.setItem(PREFS, JSON.stringify({ style: s.style, full: s.full, songGain: s.songGain, drumGain: s.drumGain })); } catch {} };

// التحليل بخيط منفصل، وإذا ما اشتغل الـ worker نحلل هنا
async function analyzeBuffer(buf) {
  const ch = []; for (let i = 0; i < Math.min(2, buf.numberOfChannels); i++) ch.push(buf.getChannelData(i));
  const mono = toMono(ch, buf.sampleRate);
  try {
    const w = new Worker('worker.js');
    const r = await new Promise((res, rej) => { w.onmessage = (e) => (e.data.ok ? res(e.data.r) : rej(new Error(e.data.error))); w.onerror = (e) => rej(e); w.postMessage({ mono }, [mono.buffer]); });
    w.terminate(); return r;
  } catch {
    const { analyzeMono } = await import('../audio/beat.js');
    return analyzeMono(toMono(ch, buf.sampleRate));
  }
}

export function App() {
  const [screen, setScreen] = useState('home');
  const [song, setSong] = useState(null); // {name}
  const [busy, setBusy] = useState(null); // نص الانتظار
  const [err, setErr] = useState('');
  const [, tick] = useState(0);
  const fileRef = useRef();

  useEffect(() => { Object.assign(engine.settings, loadPrefs()); return engine.on(() => { tick((x) => x + 1); savePrefs(engine.settings); }); }, []);
  // تحديث مكان التشغيل وياه الرسم
  useEffect(() => {
    let raf;
    const loop = () => { if (engine.playing) tick((x) => x + 1); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  useEffect(() => { keepAwake(engine.playing); }, [engine.playing]);

  const pick = async (e) => {
    const f = e.currentTarget.files?.[0]; e.currentTarget.value = '';
    if (!f) return;
    setErr(''); setBusy('دا أفتح الأغنية…'); setScreen('loading');
    try {
      engine.ensureCtx();
      const buf = await engine.decode(await f.arrayBuffer());
      setBusy('دا أسمع الإيقاع…');
      await new Promise((r) => setTimeout(r, 30));
      const a = await analyzeBuffer(buf);
      if (!a.beats?.length || a.beats.length < 8) throw new Error('ما لگيت إيقاع واضح بهاي الأغنية');
      engine.load(buf, a);
      setSong({ name: f.name.replace(/\.[^.]+$/, '') });
      setScreen('player');
    } catch (x) {
      console.error(x);
      setErr(/decode|EncodingError|Unable/i.test(String(x?.message || x)) || !x?.message ? 'ما گدرت أفتح هذا الملف. جرب أغنية MP3 أو M4A.' : x.message);
      setScreen('home');
    } finally { setBusy(null); }
  };

  const doExport = async () => {
    engine.pause();
    const s = engine.settings, style = STYLES.find((x) => x.id === s.style);
    try {
      setBusy('دا أخلط الأغنية ويا الإيقاع… 0%');
      const buf = engine.buffer, ch = [buf.getChannelData(0), buf.numberOfChannels > 1 ? buf.getChannelData(1) : buf.getChannelData(0)];
      const bytes = await mixToWav(ch, buf.sampleRate, engine.exportEvents(), engine.rawVoices, {
        songGain: s.songGain, drumGain: s.drumGain * 0.9,
        onProgress: (p) => setBusy(`دا أخلط الأغنية ويا الإيقاع… ${Math.round(p * 100)}%`),
      });
      setBusy('دا أحفظ الملف…');
      const name = `${song.name} - طبال ${style.name}.wav`.replace(/[\\/:*?"<>|#&']/g, ' ');
      await saveAndShare(bytes, name, (p) => setBusy(`دا أحفظ الملف… ${Math.round(p * 100)}%`));
    } catch (x) { console.error(x); setErr('ما گدرت أحفظ: ' + (x?.message || x)); }
    finally { setBusy(null); }
  };

  return (
    <div class="app">
      <input ref={fileRef} type="file" accept="audio/*,video/*,.mp3,.m4a,.wav,.aac,.mp4,.mov,.ogg,.flac" style="display:none" onChange={pick} />
      {screen === 'home' && <Home onPick={() => fileRef.current.click()} err={err} />}
      {screen === 'loading' && <Loading text={busy} />}
      {screen === 'player' && <Player song={song} onBack={() => { engine.stop(); engine.emit(); setScreen('home'); }} onExport={doExport} onPick={() => fileRef.current.click()} err={err} />}
      {busy && screen === 'player' && <div class="overlay"><div class="spinner" /><div>{busy}</div></div>}
    </div>
  );
}

function Logo() {
  return (
    <svg viewBox="0 0 120 120" class="logo" aria-hidden="true">
      <defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#F3D58A" /><stop offset="1" stop-color="#B8862E" /></linearGradient></defs>
      <ellipse cx="60" cy="40" rx="40" ry="14" fill="none" stroke="url(#g)" stroke-width="5" />
      <path d="M20 40v38c0 8 18 14 40 14s40-6 40-14V40" fill="none" stroke="url(#g)" stroke-width="5" />
      <path d="M24 50l16 36M44 54l8 36M76 54l-8 36M96 50l-16 36" stroke="url(#g)" stroke-width="3" opacity=".6" />
      <path d="M78 8l-22 30M98 14l-36 26" stroke="#F3D58A" stroke-width="5" stroke-linecap="round" />
    </svg>
  );
}

function Home({ onPick, err }) {
  return (
    <div class="home">
      <Logo />
      <h1>طبّال</h1>
      <p class="muted">اختار أغنية من تلفونك، وأني أسمع إيقاعها وأطبّل وياها: دمام وطبلة وإيقاعات غربية.</p>
      <button class="btn big" onClick={onPick}><Music2 size={22} /> اختار أغنية</button>
      {err && <div class="err">{err}</div>}
      <p class="faint small">يشتغل بدون إنترنت. الأغاني ما تطلع من تلفونك.</p>
    </div>
  );
}

function Loading({ text }) {
  return <div class="home"><div class="spinner big" /><p>{text}</p></div>;
}

function Player({ song, onBack, onExport, onPick, err }) {
  const s = engine.settings, t = engine.time(), d = engine.duration(), pos = engine.position();
  const [adv, setAdv] = useState(false);
  const set = (p) => engine.set(p);
  const groups = [...new Set(STYLES.map((x) => x.group))];
  return (
    <div class="player">
      <header>
        <button class="icon" onClick={onBack} aria-label="رجوع"><ArrowRight /></button>
        <div class="title ellipsis" dir="auto">{song?.name}</div>
        <button class="icon" onClick={onPick} aria-label="أغنية ثانية"><Music2 /></button>
      </header>

      <section class="beatcard">
        <div class="bpm"><b>{Math.round(engine.bpm())}</b><span>ضربة بالدقيقة</span></div>
        <div class="dots">{[0, 1, 2, 3].map((i) => <i key={i} class={`${pos.beat === i && engine.playing ? 'on' : ''} ${i === 0 ? 'one' : ''}`} />)}</div>
        <div class="muted small">{pos.bar >= 0 ? `المازورة ${pos.bar + 1}` : 'الإيقاع يبدي ويا أول مازورة'}</div>
      </section>

      <div class="seek">
        <input type="range" min="0" max={d || 1} step="0.01" value={t} onInput={(e) => engine.seek(+e.currentTarget.value)} />
        <div class="times"><span>{fmt(t)}</span><span>{fmt(d)}</span></div>
      </div>

      <div class="transport">
        <button class="icon" onClick={() => engine.seek(t - 10)} aria-label="رجوع 10 ثواني"><RotateCcw /></button>
        <button class="play" onClick={() => (engine.playing ? engine.pause() : engine.play())} aria-label={engine.playing ? 'إيقاف' : 'تشغيل'}>
          {engine.playing ? <Pause size={34} fill="currentColor" /> : <Play size={34} fill="currentColor" />}
        </button>
        <button class="icon" onClick={onExport} aria-label="احفظ وشارك"><Share2 /></button>
      </div>

      <h3>الإيقاع</h3>
      {groups.map((g) => (
        <div key={g}>
          <div class="group">{g}</div>
          <div class="styles">{STYLES.filter((x) => x.group === g).map((x) => (
            <button key={x.id} class={`style ${s.style === x.id ? 'on' : ''}`} onClick={() => set({ style: x.id })}>
              <b>{x.name}</b><small>{x.desc}</small>
            </button>
          ))}</div>
        </div>
      ))}

      <div class="seg">
        <button class={!s.full ? 'on' : ''} onClick={() => set({ full: false })}>خفيف</button>
        <button class={s.full ? 'on' : ''} onClick={() => set({ full: true })}>كامل</button>
      </div>

      <label class="slider"><span>صوت الأغنية</span><input type="range" min="0" max="1.2" step="0.01" value={s.songGain} onInput={(e) => set({ songGain: +e.currentTarget.value })} /></label>
      <label class="slider"><span>صوت الإيقاع</span><input type="range" min="0" max="1.5" step="0.01" value={s.drumGain} onInput={(e) => set({ drumGain: +e.currentTarget.value })} /></label>

      <button class="link" onClick={() => setAdv(!adv)}><SlidersHorizontal size={16} /> ضبط الإيقاع ويا الأغنية</button>
      {adv && (
        <div class="adv">
          <div class="row"><span>السرعة</span>
            <div class="seg small">{[[0.5, 'نص'], [1, 'عادي'], [2, 'ضعف']].map(([v, l]) => <button key={v} class={s.tempo === v ? 'on' : ''} onClick={() => set({ tempo: v })}>{l}</button>)}</div>
          </div>
          <p class="faint small">إذا الطبل أبطأ أو أسرع من الأغنية بمرتين.</p>
          <div class="row"><span>أول المازورة</span>
            <button class="pill" onClick={() => set({ barShift: (s.barShift + 1) % 4 })}><Drum size={16} /> حرّك ضربة ({s.barShift + 1}/4)</button>
          </div>
          <p class="faint small">إذا الدمام الثقيل مو جاي على مكانه.</p>
          <div class="row"><span>التوقيت</span>
            <div class="nudge">
              <button class="icon sm" onClick={() => set({ nudgeMs: s.nudgeMs - 10 })} aria-label="قدّم"><Minus size={16} /></button>
              <b class="ltr">{s.nudgeMs > 0 ? '+' : ''}{s.nudgeMs} ms</b>
              <button class="icon sm" onClick={() => set({ nudgeMs: s.nudgeMs + 10 })} aria-label="أخّر"><Plus size={16} /></button>
            </div>
          </div>
          <p class="faint small">إذا الطبل متقدم شوية على الأغنية دوس +، وإذا متأخر دوس −.</p>
        </div>
      )}

      <button class="btn wide" onClick={onExport}><Share2 size={20} /> احفظ الأغنية ويا الإيقاع</button>
      {err && <div class="err">{err}</div>}
    </div>
  );
}
