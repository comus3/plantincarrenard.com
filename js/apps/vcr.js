// VCR: a picture or a video from the visitor's own device, played as text on the tube.
// The file is read in the browser and never sent anywhere.
import { C, rgb, bigText } from '../screen.js';
import { chrome } from '../ui.js';

const MODES = ['COLOUR', 'BLOCKS', 'PHOSPHOR', 'BRAILLE', 'EDGES'];
// samples per cell, across and down, for each mode
const SAMPLES = [[1, 1], [1, 2], [1, 1], [2, 4], [2, 4]];
const CHARS = ' .:-=+*#%@';
const RAMP = [...CHARS].map((c) => c.charCodeAt(0));
const PHOS = [rgb(0, 1, 0), rgb(0, 1, 0), rgb(0, 2, 0), rgb(0, 3, 0), rgb(0, 3, 1), rgb(0, 4, 1), rgb(0, 5, 1), C.BGREEN, C.BGREEN, rgb(4, 5, 4)];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const DOTS = [0x01, 0x08, 0x02, 0x10, 0x04, 0x20, 0x40, 0x80]; // braille bits, row by row
const UPPER = 0x2580, BRAILLE = 0x2800;
const VBAR = 124, DASH = 45, SLASH = 47, BACK = 92;

// nearest level of the colour cube (the palette steps are not even)
const LEVELS = [0, 95, 135, 175, 215, 255];
const CUBE = new Uint8Array(256);
for (let v = 0; v < 256; v++) {
  let best = 0;
  for (let i = 1; i < 6; i++) if (Math.abs(LEVELS[i] - v) < Math.abs(LEVELS[best] - v)) best = i;
  CUBE[v] = best;
}
const byte = (v) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);
// palette index for a colour: the nearer of the cube and the finer grey ramp
function pal(r, g, b) {
  r = byte(r); g = byte(g); b = byte(b);
  const cr = CUBE[r], cg = CUBE[g], cb = CUBE[b];
  const n = clamp(Math.round(((r + g + b) / 3 - 8) / 10), 0, 23), v = 8 + n * 10;
  const cube = (r - LEVELS[cr]) ** 2 + (g - LEVELS[cg]) ** 2 + (b - LEVELS[cb]) ** 2;
  const gray = (r - v) ** 2 + (g - v) ** 2 + (b - v) ** 2;
  return gray < cube ? 232 + n : 16 + 36 * cr + 6 * cg + cb;
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hms = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  return `${(s / 3600) | 0}:${String(((s / 60) | 0) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
const cut = (s, n) => { const a = [...s]; return a.length > n ? a.slice(0, Math.max(0, n - 1)).join('') + '~' : s; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

const VIDEO_EXT = /\.(mp4|m4v|webm|ogv|mov|mkv|3gp|avi)$/i;
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|bmp|avif|svg|ico|heic|heif)$/i;

export default {
  id: 'vcr',
  title: 'VCR',

  enter(sys) {
    this.sys = sys;
    this.mode = this.mode ?? 1;
    this.contrast = 1; this.bright = 0; this.inverted = false;
    this.lut = new Uint8ClampedArray(256); this.makeLut();
    this.state = 'empty';             // empty | reading | tape | error
    this.tape = null; this.error = ''; this.errorName = '';
    this.token = (this.token || 0) + 1;
    this.pending = null; this.tapDown = false; this.dragging = 0;
    this.noteText = ''; this.noteUntil = 0; this.osdUntil = 0; this.shownAt = -9;
    this.sample = canvas(1, 1);
    this.ctx = this.sample.getContext('2d', { willReadFrequently: true });
    this.cells = 0; this.gw = 0; this.gh = 0; this.dirty = true; this.lastConv = -1;

    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/*,video/*'; input.style.display = 'none';
    input.addEventListener('change', () => { const f = input.files && input.files[0]; input.value = ''; if (f) this.loadFile(f); });
    document.body.appendChild(input);
    this.input = input;

    const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
    this.on = {
      dragenter: (e) => { if (hasFiles(e)) { e.preventDefault(); this.dragging = performance.now(); } },
      dragover: (e) => { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; this.dragging = performance.now(); } },
      dragleave: (e) => { if (!e.relatedTarget) this.dragging = 0; },
      drop: (e) => {
        if (!hasFiles(e)) return;
        e.preventDefault(); this.dragging = 0;
        const f = e.dataTransfer.files[0];
        if (f) this.loadFile(f);
      },
      paste: (e) => {
        const items = e.clipboardData ? [...e.clipboardData.items] : [];
        const it = items.find((i) => i.kind === 'file');
        const f = it && it.getAsFile();
        if (f) { e.preventDefault(); this.loadFile(f); } else this.note(sys, 'NO PICTURE IN CLIPBOARD');
      },
    };
    for (const k in this.on) window.addEventListener(k, this.on[k]);
  },

  leave() {
    for (const k in this.on) window.removeEventListener(k, this.on[k]);
    this.input.remove(); this.input = null;
    this.token++;
    this.release();
    this.pending = null;
  },

  resize() { this.dirty = true; this.cells = 0; },

  // ---------- loading ----------
  release() {
    const t = this.tape;
    this.tape = null;
    if (!t) return;
    if (t.video) {
      const v = t.video;
      v.pause(); v.removeAttribute('src'); v.load(); v.remove();
    }
    if (t.url) URL.revokeObjectURL(t.url);
    if (t.frames) t.frames.length = 0;
  },

  eject(sys) {
    if (this.state === 'empty') return;
    this.token++;
    this.release();
    this.state = 'empty'; this.error = '';
    sys.audio.tune([[220, 0.05], [165, 0.05], [110, 0.08]], 0.08);
    sys.glitch(0.5, 0.25);
  },

  fail(name, why) {
    this.release();
    this.state = 'error'; this.error = why; this.errorName = name;
    this.sys.audio.tune([[196, 0.12], [147, 0.2]], 0.08);
  },

  // the one way in: picker, drop and paste all end here
  async loadFile(file) {
    const sys = this.sys, token = ++this.token;
    this.release();
    const name = (file && file.name) || 'clipboard';
    const type = (file && file.type) || '';
    const isVideo = type.startsWith('video/') || (!type && VIDEO_EXT.test(name));
    const isImage = type.startsWith('image/') || (!type && IMAGE_EXT.test(name));
    if (!isVideo && !isImage) return this.fail(name, 'UNSUPPORTED FILE');
    this.state = 'reading'; this.readName = name; this.readAt = sys.t;
    sys.audio.tune([[110, 0.05], [165, 0.05], [220, 0.07]], 0.08);
    let tape = null;
    try {
      tape = isVideo ? await this.openVideo(file) : await this.openImage(file, type);
    } catch {
      if (token === this.token) this.fail(name, isVideo ? 'CANNOT PLAY THIS VIDEO' : 'CANNOT READ THIS PICTURE');
      return;
    }
    // another tape went in, or the app was left, while this one was decoding
    if (token !== this.token) {
      if (tape.video) { tape.video.pause(); tape.video.remove(); }
      if (tape.url) URL.revokeObjectURL(tape.url);
      return;
    }
    tape.name = name;
    this.tape = tape;
    this.state = 'tape';
    this.dirty = true; this.cells = 0;
    this.shownAt = sys.t; this.osdUntil = sys.t + 4;
    sys.glitch(0.6, 0.35);
  },

  openVideo(file) {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true; video.defaultMuted = true; video.loop = true; video.playsInline = true; video.preload = 'auto';
    video.setAttribute('playsinline', '');
    // some phones only decode a video that is in the page
    Object.assign(video.style, { position: 'fixed', left: '0', bottom: '0', width: '1px', height: '1px', opacity: '0', pointerEvents: 'none' });
    document.body.appendChild(video);
    const tape = { kind: 'video', video, url, w: 0, h: 0, fresh: true };
    return new Promise((res, rej) => {
      let over = false;
      const bad = () => {
        if (over) return;
        over = true; clearTimeout(timer);
        video.removeAttribute('src'); video.load(); video.remove(); URL.revokeObjectURL(url);
        rej(new Error('video'));
      };
      const ready = () => {
        if (over) return;
        if (!video.videoWidth) return bad(); // sound only
        over = true; clearTimeout(timer);
        tape.w = video.videoWidth; tape.h = video.videoHeight; tape.source = video;
        const mark = () => { tape.fresh = true; };
        video.addEventListener('seeked', mark);
        video.addEventListener('loadeddata', mark);
        video.addEventListener('error', () => { if (this.tape === tape) this.fail(tape.name, 'PLAYBACK ERROR'); });
        if (video.requestVideoFrameCallback) {
          tape.vfc = true;
          const next = () => { tape.fresh = true; video.requestVideoFrameCallback(next); };
          video.requestVideoFrameCallback(next);
        }
        res(tape);
      };
      const timer = setTimeout(bad, 20000);
      video.addEventListener('error', bad);
      video.addEventListener('loadeddata', ready);
      video.src = url;
      video.play().catch(() => { /* stays paused, PLAY starts it */ });
    });
  },

  async openImage(file, type) {
    if (/gif|webp|apng|png/.test(type) && 'ImageDecoder' in window) {
      try {
        const anim = await this.openAnim(file, type);
        if (anim) return anim;
      } catch { /* shown as a still picture instead */ }
    }
    let pic;
    try {
      pic = await createImageBitmap(file);
    } catch {
      const url = URL.createObjectURL(file);
      try {
        pic = new Image(); pic.src = url; await pic.decode();
      } finally { URL.revokeObjectURL(url); }
    }
    const w = pic.naturalWidth || pic.width, h = pic.naturalHeight || pic.height;
    if (!w || !h) throw new Error('empty');
    // shrink once, so that changing mode stays instant with big photos
    let k = Math.min(1, 1280 / Math.max(w, h)), src = pic, cw = w, ch = h;
    const tw = Math.max(1, Math.round(w * k)), th = Math.max(1, Math.round(h * k));
    for (;;) {
      cw = Math.max(tw, cw >> 1); ch = Math.max(th, ch >> 1);
      const c = canvas(cw, ch), g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(src, 0, 0, cw, ch);
      src = c;
      if (cw === tw && ch === th) break;
    }
    if (pic.close) pic.close();
    return { kind: 'image', source: src, w, h };
  },

  // moving GIF / PNG / WebP, where the browser can split it into frames
  async openAnim(file, type) {
    if (!(await window.ImageDecoder.isTypeSupported(type))) return null;
    const dec = new window.ImageDecoder({ data: await file.arrayBuffer(), type });
    try {
      await dec.tracks.ready;
      await dec.completed;
      const count = dec.tracks.selectedTrack.frameCount;
      if (count < 2) return null;
      const frames = [], starts = [];
      let total = 0, w = 0, h = 0, pixels = 0;
      for (let i = 0; i < count && pixels < 24e6; i++) { // cap the memory used
        const { image } = await dec.decode({ frameIndex: i });
        w = image.displayWidth; h = image.displayHeight;
        const k = Math.min(1, 400 / Math.max(w, h));
        const c = canvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
        c.getContext('2d').drawImage(image, 0, 0, c.width, c.height);
        pixels += c.width * c.height;
        frames.push(c); starts.push(total);
        const d = (image.duration || 0) / 1e6;
        total += d > 0.011 ? d : 0.1;
        image.close();
      }
      return { kind: 'anim', frames, starts, duration: total, time: 0, index: 0, paused: false, source: frames[0], w, h, fresh: true };
    } finally { dec.close(); }
  },

  // ---------- controls ----------
  pick() { if (this.input) this.input.click(); },

  note(sys, text) { this.noteText = text; this.noteUntil = sys.t + 2; },
  flash(sys, text) { this.note(sys, text); this.osdUntil = sys.t + 4; },

  paused() { const t = this.tape; return !t || (t.kind === 'video' ? t.video.paused : t.kind === 'anim' ? t.paused : true); },
  moving() { return this.tape && this.tape.kind !== 'image'; },
  time() { const t = this.tape; return !t ? 0 : t.kind === 'video' ? t.video.currentTime : t.kind === 'anim' ? t.time : 0; },
  duration() { const t = this.tape; return !t ? 0 : t.kind === 'video' ? (Number.isFinite(t.video.duration) ? t.video.duration : 0) : t.duration || 0; },

  toggle(sys) {
    const t = this.tape;
    if (!this.moving()) return;
    if (t.kind === 'video') { if (t.video.paused) t.video.play().catch(() => this.note(sys, 'CANNOT PLAY')); else t.video.pause(); }
    else t.paused = !t.paused;
    this.osdUntil = sys.t + 3;
  },
  seek(sys, to) {
    const t = this.tape;
    if (!this.moving()) return;
    const d = this.duration();
    to = clamp(to, 0, d ? Math.max(0, d - 0.05) : 1e9);
    if (t.kind === 'video') t.video.currentTime = to;
    else t.time = to;
    t.fresh = true;
  },
  step(sys, d) {
    if (!this.moving()) return;
    this.seek(sys, this.time() + d);
    this.flash(sys, d < 0 ? '◄◄ REW' : 'FF ►►');
    sys.glitch(0.35, 0.2);
  },
  restart(sys) {
    if (!this.moving()) return;
    this.seek(sys, 0);
    if (this.paused()) this.toggle(sys);
    this.flash(sys, '|◄ START');
  },
  sound(sys) {
    const t = this.tape;
    if (!t || t.kind !== 'video') return;
    const v = t.video;
    v.muted = !v.muted;
    if (!v.muted) v.volume = sys.audio.volume;
    this.flash(sys, v.muted ? 'SOUND OFF' : 'SOUND ON');
  },
  setMode(sys, m) {
    this.mode = (m + MODES.length) % MODES.length;
    this.dirty = true;
    this.flash(sys, MODES[this.mode]);
  },
  makeLut() {
    for (let i = 0; i < 256; i++) {
      const v = (i - 128) * this.contrast + 128 + this.bright * 255;
      this.lut[i] = this.inverted ? 255 - clamp(v, 0, 255) : v;
    }
    this.dirty = true;
  },
  adjust(sys, dc, db) {
    this.contrast = clamp(Math.round((this.contrast + dc) * 10) / 10, 0.4, 2.6);
    this.bright = clamp(Math.round((this.bright + db) * 100) / 100, -0.5, 0.5);
    this.makeLut();
    const pct = Math.round(this.bright * 100);
    this.flash(sys, dc ? `CONTRAST ${this.contrast.toFixed(1)}` : `BRIGHTNESS ${pct > 0 ? '+' : ''}${pct}`);
  },
  flip(sys) { this.inverted = !this.inverted; this.makeLut(); this.flash(sys, this.inverted ? 'INVERT ON' : 'INVERT OFF'); },

  key(sys, e) {
    if (e.ctrl || e.alt) return false;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const tape = this.state === 'tape';
    if (k === 'l' || (k === 'Enter' && !tape)) { if (!e.repeat) this.pick(); return true; }
    if (k === 'm' || k === 'n') { this.setMode(sys, this.mode + (k === 'n' || e.shift ? -1 : 1)); return true; }
    if (k >= '1' && k <= '5' && k.length === 1) { this.setMode(sys, +k - 1); return true; }
    if (k === 'i') { this.flip(sys); return true; }
    if (k === 'ArrowUp') { this.adjust(sys, 0, 0.05); return true; }
    if (k === 'ArrowDown') { this.adjust(sys, 0, -0.05); return true; }
    if (k === '+' || k === '=' || k === ']') { this.adjust(sys, 0.1, 0); return true; }
    if (k === '-' || k === '[') { this.adjust(sys, -0.1, 0); return true; }
    if (k === 'e' || k === 'Backspace' || k === 'Delete') { this.eject(sys); return true; }
    if (k === ' ' || k === 'k') { if (tape) this.toggle(sys); else if (!e.repeat) this.pick(); return true; }
    if (k === 'ArrowLeft') { this.step(sys, -5); return true; }
    if (k === 'ArrowRight') { this.step(sys, 5); return true; }
    if (k === 'r' || k === 'Home') { this.restart(sys); return true; }
    if (k === 's') { this.sound(sys); return true; }
    return false;
  },

  // Buttons act on release: a phone only opens the file picker or lets sound
  // start from the end of a touch.
  pointer(sys, e) {
    if (e.type === 'down') { this.tapDown = e.y >= 1 && e.y < 1 + (this.picRows || 0); return; }
    if (e.type !== 'up') return;
    const fn = this.pending, tap = this.tapDown;
    this.pending = null; this.tapDown = false;
    if (fn) fn();
    else if (tap && this.state === 'tape' && e.y >= 1 && e.y < 1 + this.picRows) this.toggle(sys);
  },
  hot(sys, x, y, w, h, fn) { return sys.hot(x, y, w, h, () => { this.pending = fn; }); },

  // ---------- conversion ----------
  convert(cols, rows) {
    const t = this.tape, m = this.mode, [sx, sy] = SAMPLES[m];
    const k = Math.min(cols * 8 / t.w, rows * 16 / t.h);
    const gw = clamp(Math.round(t.w * k / 8), 1, cols), gh = clamp(Math.round(t.h * k / 16), 1, rows);
    const W = gw * sx, H = gh * sy;
    if (this.sample.width !== W || this.sample.height !== H) { this.sample.width = W; this.sample.height = H; }
    if (this.cells < gw * gh) {
      this.cells = cols * rows;
      this.chr = new Uint16Array(this.cells); this.fg = new Uint8Array(this.cells); this.bg = new Uint8Array(this.cells);
    }
    const max = cols * rows * 8;
    if (!this.lum || this.lum.length < max) this.lum = new Float32Array(max);
    this.gw = gw; this.gh = gh;
    const g = this.ctx;
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'medium';
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    g.drawImage(t.source, 0, 0, W, H);
    const px = g.getImageData(0, 0, W, H).data, lut = this.lut;
    for (let i = 0; i < px.length; i += 4) { px[i] = lut[px[i]]; px[i + 1] = lut[px[i + 1]]; px[i + 2] = lut[px[i + 2]]; }
    if (m === 0) this.toColour(px);
    else if (m === 1) this.toBlocks(px);
    else if (m === 2) this.toPhosphor(px);
    else {
      const lum = this.lum;
      for (let i = 0, j = 0; j < px.length; i++, j += 4) lum[i] = px[j] * 0.299 + px[j + 1] * 0.587 + px[j + 2] * 0.114;
      if (m === 3) this.toBraille(W, H); else this.toEdges(W, H);
    }
  },
  toColour(px) {
    const n = this.gw * this.gh;
    for (let i = 0; i < n; i++) {
      const j = i * 4, r = px[j], g = px[j + 1], b = px[j + 2];
      const l = (r * 0.299 + g * 0.587 + b * 0.114) / 255, hi = Math.max(r, g, b, 1);
      // the glyph carries the light, so the ink is pushed brighter than the pixel
      const k = Math.min(230 / hi, 1.9);
      this.chr[i] = RAMP[Math.min(9, Math.round(Math.sqrt(l) * l ** 0.2 * 9.4))];
      this.fg[i] = pal(r * Math.max(1, k), g * Math.max(1, k), b * Math.max(1, k));
      this.bg[i] = 0;
    }
  },
  toBlocks(px) {
    const gw = this.gw;
    for (let y = 0; y < this.gh; y++) for (let x = 0; x < gw; x++) {
      const i = y * gw + x, a = (y * 2 * gw + x) * 4, b = a + gw * 4;
      const da = (BAYER[((y * 2) & 3) * 4 + (x & 3)] - 7.5) * 1.4, db = (BAYER[((y * 2 + 1) & 3) * 4 + (x & 3)] - 7.5) * 1.4;
      this.chr[i] = UPPER;
      this.fg[i] = pal(px[a] + da, px[a + 1] + da, px[a + 2] + da);
      this.bg[i] = pal(px[b] + db, px[b + 1] + db, px[b + 2] + db);
    }
  },
  toPhosphor(px) {
    const gw = this.gw, n = gw * this.gh;
    for (let i = 0; i < n; i++) {
      const j = i * 4, l = (px[j] * 0.299 + px[j + 1] * 0.587 + px[j + 2] * 0.114) / 255;
      const d = (BAYER[(((i / gw) | 0) & 3) * 4 + (i % gw & 3)] / 16 - 0.5) * 0.8;
      const s = clamp(Math.round(l * 9 + d), 0, 9);
      this.chr[i] = RAMP[s]; this.fg[i] = PHOS[s]; this.bg[i] = 0;
    }
  },
  toBraille(W, H) {
    const lum = this.lum;
    // stills get error diffusion; moving pictures a fixed pattern, which does not crawl
    if (this.tape.kind === 'image') {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x, v = lum[i] > 127 ? 255 : 0, err = (lum[i] - v) / 16;
        lum[i] = v;
        if (x + 1 < W) lum[i + 1] += err * 7;
        if (y + 1 < H) {
          if (x > 0) lum[i + W - 1] += err * 3;
          lum[i + W] += err * 5;
          if (x + 1 < W) lum[i + W + 1] += err;
        }
      }
    } else {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x;
        lum[i] = lum[i] > (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) * 16 ? 255 : 0;
      }
    }
    const gw = this.gw;
    for (let y = 0; y < this.gh; y++) for (let x = 0; x < gw; x++) {
      let bits = 0;
      for (let d = 0; d < 8; d++) if (lum[(y * 4 + (d >> 1)) * W + x * 2 + (d & 1)] > 127) bits |= DOTS[d];
      const i = y * gw + x;
      this.chr[i] = BRAILLE + bits; this.fg[i] = C.BGREEN; this.bg[i] = 0;
    }
  },
  toEdges(W, H) {
    const lum = this.lum, gw = this.gw;
    for (let y = 0; y < this.gh; y++) for (let x = 0; x < gw; x++) {
      // Sobel on every sample of the cell, then one direction for the cell
      let xx = 0, yy = 0, xy = 0;
      for (let d = 0; d < 8; d++) {
        const px = x * 2 + (d & 1), py = y * 4 + (d >> 1);
        const l = px > 0 ? px - 1 : 0, r = px < W - 1 ? px + 1 : px;
        const u = (py > 0 ? py - 1 : 0) * W, c = py * W, b = (py < H - 1 ? py + 1 : py) * W;
        const h = lum[u + r] + 2 * lum[c + r] + lum[b + r] - lum[u + l] - 2 * lum[c + l] - lum[b + l];
        const v = lum[b + l] + 2 * lum[b + px] + lum[b + r] - lum[u + l] - 2 * lum[u + px] - lum[u + r];
        xx += h * h; yy += v * v; xy += h * v;
      }
      const i = y * gw + x, s = Math.sqrt((xx + yy) / 8);
      this.bg[i] = 0;
      if (s < 90) { this.chr[i] = 32; this.fg[i] = 0; continue; }
      const a = 0.5 * Math.atan2(2 * xy, xx - yy), aa = Math.abs(a);
      this.chr[i] = aa < 0.393 ? VBAR : aa > 1.178 ? DASH : a > 0 ? SLASH : BACK;
      this.fg[i] = s > 360 ? rgb(4, 5, 4) : s > 200 ? C.BGREEN : rgb(0, 3, 1);
    }
  },

  // ---------- drawing ----------
  frame(sys, dt) {
    const s = sys.scr;
    s.clear();
    const keys = sys.wide
      ? [['L', 'LOAD', () => { this.pending = () => this.pick(); }], ['SPACE', 'PLAY', () => { this.pending = () => this.toggle(sys); }], ['←→', 'SEEK'], ['M', 'MODE', () => this.setMode(sys, this.mode + 1)], ['↑↓', 'BRIGHT'], ['[ ]', 'CONTRAST'], ['I', 'INVERT', () => this.flip(sys)]]
      : [['L', 'LOAD', () => { this.pending = () => this.pick(); }], ['M', 'MODE', () => this.setMode(sys, this.mode + 1)]];
    const v = chrome(sys, 'VCR', keys);
    if (this.state === 'tape') this.drawTape(sys, v, dt);
    else this.drawDeck(sys, v);
    if (this.dragging && performance.now() - this.dragging < 400) {
      v.box(1, 1, v.cols - 2, v.rows - 2, C.BWHITE, 0, 1);
      v.center(v.rows >> 1, ' INSERT TAPE ▼ ', C.BLACK, C.BWHITE);
    }
  },

  noise(v, y, h, t) {
    for (let j = 0; j < h; j++) {
      const yy = y + j;
      if (yy < 0 || yy >= v.rows) continue;
      for (let x = 0; x < v.cols; x++) {
        const n = (Math.imul(x * 73 + yy * 151 + ((t * 24) | 0) * 977, 2654435761) >>> 24);
        if (n > 190) v.put(x, yy, n > 236 ? '▒' : '░', n > 246 ? C.GREY : rgb(0, 1, 0));
      }
    }
  },

  // no tape: the slot, the cassette waiting in front of it, and LOAD
  drawDeck(sys, v) {
    const t = sys.calm ? 0 : sys.t, W = v.cols;
    const reading = this.state === 'reading', error = this.state === 'error';
    if (!sys.calm) this.noise(v, Math.floor((t * 5) % (v.rows + 12)) - 4, 2, t);
    const blink = sys.calm || sys.t % 1.1 < 0.75;

    v.text(2, 1, reading ? 'LOAD ▲' : 'STOP ■', C.BWHITE);
    v.right(1, hms(0) + '  ', C.BWHITE);

    const cw = 30, x = (W - cw) >> 1;
    const art = v.rows >= 26, total = art ? 24 : 15;
    let y = Math.max(3, (v.rows - total) >> 1);
    const top = y;
    if (art) {
      // the cassette creeps toward the slot, and goes in while a file is read
      const lift = reading ? Math.min(3, Math.floor((sys.t - this.readAt) * 7)) : Math.round((Math.sin(t * 2.1) + 1) * 0.5);
      const cy = y + lift, floor = y + 9;
      const line = (row, str, fg = C.GREEN, dx = 0) => { if (cy + row < floor) v.text(x + dx, cy + row, str, fg); };
      line(0, '┌' + '─'.repeat(cw - 2) + '┐');
      line(1, '│  ' + '▒'.repeat(24) + '  │');
      line(2, '│  ┌──────────────────────┐  │');
      line(3, '│  │ (   )  ░░░░░░  (   ) │  │');
      line(4, '│  └──────────────────────┘  │');
      line(5, '└──┬──────────────────────┬──┘');
      const spin = '|/─\\'[Math.floor(t * (reading ? 16 : 3)) % 4];
      line(3, spin, C.BGREEN, 7);
      line(3, spin, C.BGREEN, 22);
      const label = reading ? 'READING' : 'BLANK';
      line(1, ` ${label} `, C.BWHITE, (cw - label.length - 2) >> 1);
      // the slot
      const sw = 36, ox = (W - sw) >> 1;
      v.text(ox, floor, '▄' + '▄'.repeat(sw - 2) + '▄', C.GREY);
      v.text(ox, floor + 1, '█' + ' '.repeat(sw - 2) + '█', C.GREY);
      v.text(ox + 2, floor + 1, '═'.repeat(sw - 4), reading && t % 0.3 < 0.15 ? C.BGREEN : C.GREEN);
      v.text(ox, floor + 2, '▀'.repeat(sw), C.GREY);
      y = floor + 3;
    }

    const msg = reading ? 'READING' : error ? 'ERROR' : 'NO TAPE';
    if (blink) {
      const big = bigText(sys.font8, msg);
      for (let r = 0; r < 4; r++) v.center(y + r, big[r], error ? C.BRED : C.BWHITE);
    }
    y += 5;
    if (error) {
      v.center(y - 1, this.error, C.BRED);
      v.center(y, cut(this.errorName, W - 4), C.GREY);
      y += 1;
    } else if (reading) {
      v.center(y - 1, cut(this.readName, W - 4), C.GREEN);
    }
    if (reading) return;

    // the big one
    const bw = 24, bx = (W - bw) >> 1;
    y = Math.min(y, v.rows - 7);
    const hover = this.hot(sys, v.ox + bx, v.oy + y, bw, 5, () => this.pick());
    if (art) this.hot(sys, v.ox + x, v.oy + top, cw, 11, () => this.pick());
    const bg = hover ? C.BWHITE : C.BGREEN;
    v.fill(bx, y, bw, 5, ' ', C.BLACK, bg);
    const load = bigText(sys.font8, 'LOAD');
    for (let r = 0; r < 4; r++) v.text(bx + 4, y + r, load[r], C.BLACK, bg);
    v.center(y + 4, '▲ PICTURE OR VIDEO ▲', C.BLACK, bg);
    if (sys.t < this.noteUntil) v.center(y + 6, this.noteText, C.BYELLOW);
    else if (!sys.coarse) v.center(y + 6, 'DROP  ·  PASTE  ·  L', C.GREEN);
  },

  // buttons in groups; each group starts a row unless everything fits on one
  layoutButtons(sys, cols) {
    const t = this.tape, narrow = cols < 80, list = [];
    let group = 0;
    const add = (label, fn, on) => list.push({ label, fn, on, group, x: 0, row: 0, w: label.length + 2 });
    if (this.moving()) {
      add('|◄', () => this.restart(sys));
      add('◄◄', () => this.step(sys, -5));
      add(this.paused() ? 'PLAY ►' : 'PAUSE‖', () => this.toggle(sys), true);
      add('►►', () => this.step(sys, 5));
    }
    if (t.kind === 'video') add(narrow ? 'SND' : t.video.muted ? 'SOUND OFF' : 'SOUND ON ', () => this.sound(sys), !t.video.muted);
    add('EJECT', () => this.eject(sys));
    if (!narrow) add('LOAD', () => this.pick());
    group = 1;
    add('◄', () => this.setMode(sys, this.mode - 1));
    add(MODES[this.mode].padEnd(8), () => this.setMode(sys, this.mode + 1), true);
    add('►', () => this.setMode(sys, this.mode + 1));
    if (narrow) { add('INV', () => this.flip(sys), this.inverted); add('LOAD', () => this.pick()); group = 2; }
    add('CON-', () => this.adjust(sys, -0.1, 0));
    add('CON+', () => this.adjust(sys, 0.1, 0));
    add('BRI-', () => this.adjust(sys, 0, -0.05));
    add('BRI+', () => this.adjust(sys, 0, 0.05));
    if (!narrow) add('INV', () => this.flip(sys), this.inverted);
    const fits = list.reduce((n, b) => n + b.w + 1, -1) <= cols;
    const rows = [[]];
    let used = 0, last = 0;
    for (const b of list) {
      if (used && (used + 1 + b.w > cols || (!fits && b.group !== last))) { rows.push([]); used = 0; }
      rows[rows.length - 1].push(b);
      used += (used ? 1 : 0) + b.w;
      last = b.group;
    }
    rows.forEach((row, r) => {
      const w = row.reduce((n, b) => n + b.w + 1, -1);
      let x = Math.max(0, (cols - w) >> 1);
      for (const b of row) { b.x = x; b.row = r; x += b.w + 1; }
    });
    return { list, rows: rows.length };
  },

  drawTape(sys, v, dt) {
    const tape = this.tape, W = v.cols;
    const moving = this.moving();
    if (tape.kind === 'anim') {
      if (!tape.paused) tape.time = (tape.time + dt) % tape.duration;
      let i = tape.frames.length - 1;
      while (i > 0 && tape.starts[i] > tape.time) i--;
      if (i !== tape.index || tape.fresh) { tape.index = i; tape.source = tape.frames[i]; tape.fresh = true; }
    } else if (tape.kind === 'video') {
      const vid = tape.video;
      if (!vid.muted && vid.volume !== sys.audio.volume) vid.volume = sys.audio.volume;
      if (!tape.vfc && vid.currentTime !== tape.last) { tape.last = vid.currentTime; tape.fresh = true; }
    }

    const bar = this.layoutButtons(sys, W);
    const bh = sys.wide && !sys.coarse ? 1 : 2; // taller buttons for fingers
    const status = sys.wide ? 1 : 2;
    const ph = Math.max(1, v.rows - bar.rows * bh - status);
    this.picRows = ph;

    // at most 30 conversions a second, and only when something changed
    const need = this.dirty || !this.cells || tape.fresh;
    if (need && (this.dirty || !this.cells || sys.t - this.lastConv >= 0.032)) {
      try {
        this.convert(W, ph);
        this.lastConv = sys.t; this.dirty = false; tape.fresh = false;
      } catch {
        this.fail(tape.name, 'DECODE ERROR');
        return;
      }
    }

    const gw = Math.min(this.gw, W), gh = Math.min(this.gh, ph);
    const ox = (W - gw) >> 1, oy = (ph - gh) >> 1;
    // a new picture rolls in from the top
    const shown = sys.calm ? gh : Math.ceil(gh * Math.min(1, (sys.t - this.shownAt) / 0.5));
    const { chr, fg, bg } = this;
    for (let y = 0; y < shown; y++) {
      for (let x = 0, i = y * this.gw; x < gw; x++, i++) v.put(ox + x, oy + y, chr[i], fg[i], bg[i]);
    }
    if (shown < gh) this.noise(v, oy + shown, 2, sys.t);

    // on-screen display over the picture
    const paused = moving && this.paused();
    if (sys.t < this.osdUntil || paused) {
      v.text(1, 1, ` ${moving ? (paused ? 'PAUSE ‖' : 'PLAY ►') : 'STILL ■'} `, C.BWHITE);
      if (moving) v.right(1, ` ${hms(this.time())} `, C.BWHITE, 0, 1);
    }
    if (sys.t < this.noteUntil) v.center(Math.max(0, ph - 2), ` ${this.noteText} `, C.BYELLOW);

    // status
    const res = `${tape.w}x${tape.h}`;
    const clock = moving ? hms(this.time()) + (this.duration() ? ' / ' + hms(this.duration()) : '') : 'STILL';
    const y0 = ph;
    v.fill(0, y0, W, status, ' ', C.GREEN, 0);
    const right = sys.wide ? `${res}  ${MODES[this.mode]}  ${clock}` : res;
    v.text(1, y0, cut(tape.name, W - right.length - 4), C.BGREEN);
    v.right(y0, right, C.GREEN, 0, 1);
    if (!sys.wide) { v.text(1, y0 + 1, MODES[this.mode], C.GREEN); v.right(y0 + 1, clock, C.BWHITE, 0, 1); }
    // tape position, in the gap under the status text
    else if (moving && this.duration()) {
      const left = 1 + Math.min([...tape.name].length, W - right.length - 4) + 2, w = W - right.length - 3 - left;
      if (w >= 8) {
        const at = Math.round(clamp(this.time() / this.duration(), 0, 1) * (w - 1));
        for (let i = 0; i < w; i++) v.put(left + i, y0, i === at ? '█' : '─', i <= at ? C.BGREEN : C.GREY);
        this.hot(sys, v.ox + left, v.oy + y0, w, 1, () => this.seek(sys, (clamp(sys.ptr.fx - v.ox - left, 0, w) / w) * this.duration()));
      }
    }

    const by = ph + status;
    for (const b of bar.list) {
      const y = by + b.row * bh;
      const hover = this.hot(sys, v.ox + b.x, v.oy + y, b.w, bh, b.fn);
      const back = hover ? C.BWHITE : b.on ? C.BGREEN : C.GREEN;
      v.text(b.x, y, ' ' + b.label + ' ', C.BLACK, back);
      if (bh > 1) v.text(b.x, y + 1, '▀'.repeat(b.w), back, 0);
    }
  },
};
