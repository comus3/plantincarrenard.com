// Sound. Files are fetched right away, decoded once the visitor has clicked
// (browsers refuse to make noise before that).
//
// CUES is the whole sound map: which file, which slice of it, how loud.
// Change it here; the `sounds` command in the shell plays each cue.

const DIR = 'assets/snd/';
export const CUES = {
  // keyboard
  key1:    { file: 'clack1.wav', vol: 0.55 },
  key2:    { file: 'clack2.wav', vol: 0.55 },
  key3:    { file: 'clack3.wav', vol: 0.8 },
  tick:    { file: 'click1.wav', vol: 1.0 },      // arrows, backspace, menu moves
  enter:   { file: 'click2.wav', vol: 2.2 },
  enter2:  { file: 'click3.wav', vol: 1.2 },
  // television
  tvOn:    { file: 'tv_on_switch.mp3', from: 0.2, len: 1.1, vol: 0.9 },
  thump:   { file: 'tv_on_switch.mp3', from: 1.9, len: 1.1, vol: 0.5 },   // degauss
  tvOff:   { file: 'tv_on_switch.mp3', from: 5.48, len: 1.9, vol: 0.9 },
  static:  { file: 'static.wav', vol: 3.0 },
  // computer
  boot:    { file: 'computerfan.mp3', from: 0.4, len: 9.5, vol: 2.5, fade: 2.5 },
  fan:     { file: 'computerfan.mp3', from: 9, len: 9, vol: 2.2, loop: true },
  // not wired to anything yet, here to be auditioned
  tvFull:  { file: 'final_tv.mp3', vol: 1.0 },
};
const KEYS = ['key1', 'key2', 'key3'];

export class Audio {
  constructor() {
    this.ctx = null; this.buffers = {}; this.raw = {}; this.loops = {};
    this.unlocked = false; this.longs = [];
    const saved = parseFloat(localStorage.getItem('pc1.vol'));
    this.volume = Number.isFinite(saved) ? Math.min(1, Math.max(0, saved)) : 0.7;
    this.onunlock = null;
    const files = [...new Set(Object.values(CUES).map((c) => c.file))];
    this.ready = Promise.all(files.map(async (f) => {
      try { const r = await fetch(DIR + f); if (r.ok) this.raw[f] = await r.arrayBuffer(); } catch { /* silent site is fine */ }
    }));
  }
  // call from a user gesture
  async unlock() {
    if (this.unlocked) { // a phone call or the lock screen can put the context back to sleep
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = this.ctx || new AC();
      if (this.ctx.state !== 'running') await this.ctx.resume();
      if (this.unlocked) return true; // a parallel call got here first
      if (this.ctx.state !== 'running') return false;
      this.unlocked = true;
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -10; comp.ratio.value = 6;
      this.master.connect(comp).connect(this.ctx.destination);
      this.decoding = this.ready.then(() => Promise.all(Object.entries(this.raw).map(async ([f, buf]) => {
        try { this.buffers[f] = await this.ctx.decodeAudioData(buf.slice(0)); } catch (e) { console.warn('audio: cannot decode', f, e); }
      })));
      // the short key samples decode in a few ms; do not block the gesture on the long ones
      if (this.onunlock) this.onunlock();
      return true;
    } catch (e) { console.warn('audio', e); return false; }
  }
  setVolume(v) {
    this.volume = Math.min(1, Math.max(0, v));
    localStorage.setItem('pc1.vol', String(this.volume));
    if (this.master) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
  }
  // play a cue; opts: vol (multiplier), rate, delay (s). Returns a stop() or null.
  play(name, opts = {}) {
    const cue = CUES[name];
    if (!cue || !this.unlocked) return null;
    const buf = this.buffers[cue.file];
    if (!buf) { // still decoding: try again once, soon enough for a keystroke to matter
      if (this.decoding && !opts._retry) this.decoding.then(() => this.play(name, { ...opts, _retry: true, _late: true }));
      return null;
    }
    if (opts._late && !cue.loop && (cue.len || buf.duration) < 1) return null; // a late key click is worse than none
    const ctx = this.ctx, t0 = ctx.currentTime + (opts.delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = opts.rate || 1;
    const g = ctx.createGain();
    const vol = (cue.vol ?? 1) * (opts.vol ?? 1);
    const from = cue.from || 0, len = Math.min(cue.len || buf.duration, buf.duration - from);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + (opts.fadeIn ?? 0.004));
    const fade = cue.fade ?? Math.min(0.08, len / 4);
    g.gain.setValueAtTime(vol, t0 + len - fade);
    g.gain.linearRampToValueAtTime(0, t0 + len);
    src.connect(g).connect(this.master);
    src.start(t0, from, len + 0.05);
    const stop = () => { try { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, 0.05); src.stop(ctx.currentTime + 0.3); } catch { /* already over */ } };
    if (len > 3) { this.longs.push(stop); src.onended = () => { this.longs = this.longs.filter((x) => x !== stop); }; } // stopAll cuts these too
    return stop;
  }
  key(kind = 'key') {
    if (kind === 'enter') return this.play(Math.random() < 0.5 ? 'enter' : 'enter2', { rate: 0.96 + Math.random() * 0.08 });
    if (kind === 'tick') return this.play('tick', { rate: 0.92 + Math.random() * 0.16, vol: 0.8 + Math.random() * 0.3 });
    return this.play(KEYS[(Math.random() * KEYS.length) | 0], { rate: 0.93 + Math.random() * 0.14, vol: 0.75 + Math.random() * 0.4 });
  }
  // endless bed from a slice of a file: two voices crossfading
  loop(name, on = true, fadeIn = 2) {
    const cue = CUES[name];
    if (!on) { const l = this.loops[name]; if (l) { l.stop(); delete this.loops[name]; } return; }
    if (!cue || !this.unlocked || this.loops[name]) return;
    const state = { alive: true, timer: 0, stops: [] };
    this.loops[name] = { stop: () => { state.alive = false; clearTimeout(state.timer); state.stops.forEach((s) => s()); } };
    const start = async () => {
      if (this.decoding) await this.decoding;
      const buf = this.buffers[cue.file];
      if (!buf || !state.alive) return;
      const ctx = this.ctx, xf = 1.5, len = Math.min(cue.len, buf.duration - cue.from);
      let first = true;
      const voice = () => {
        if (!state.alive) return;
        if (ctx.state !== 'running') { state.timer = setTimeout(voice, 500); return; } // hidden tab: no pile of voices
        const t0 = ctx.currentTime;
        const src = ctx.createBufferSource(); src.buffer = buf;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(cue.vol, t0 + (first ? fadeIn : xf));
        g.gain.setValueAtTime(cue.vol, t0 + len - xf);
        g.gain.linearRampToValueAtTime(0, t0 + len);
        src.connect(g).connect(this.master);
        src.start(t0, cue.from, len + 0.1);
        first = false;
        state.stops = state.stops.slice(-1);
        state.stops.push(() => { try { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, 0.15); src.stop(ctx.currentTime + 1); } catch { /* over */ } });
        state.timer = setTimeout(voice, (len - xf) * 1000);
      };
      voice();
    };
    start();
  }
  stopAll() { for (const k of Object.keys(this.loops)) this.loop(k, false); for (const st of this.longs.splice(0)) st(); }
  // PC speaker
  beep(freq = 880, dur = 0.12, vol = 0.12, delay = 0, type = 'square') {
    if (!this.unlocked) return;
    const ctx = this.ctx, t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.004);
    g.gain.setValueAtTime(vol, t0 + dur - 0.01);
    g.gain.linearRampToValueAtTime(0, t0 + dur);
    o.connect(g).connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  // a little tune: [[freq, dur], ...], freq 0 = rest
  tune(notes, vol = 0.1, type = 'square') {
    let t = 0;
    for (const [f, d] of notes) { if (f) this.beep(f, d * 0.92, vol, t, type); t += d; }
  }
}
