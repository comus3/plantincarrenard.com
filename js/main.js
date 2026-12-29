// PC-1: the machine. Owns the tube, the sound, the input and the running app.
import './safe.js';
import { Screen, Font, CW, CH, C } from './screen.js';
import { CRT } from './crt.js';
import { Audio } from './audio.js';
import { APPS, CHANNELS } from './apps/index.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => t * t * (3 - 2 * t);

const SAVER_FROM = ['home', 'about', 'projects', 'contact', 'forum', 'shell', 'arcade', 'wall', 'programs'];
const TINTS = { color: null, green: [0.3, 1.0, 0.42], amber: [1.0, 0.72, 0.2], white: [0.92, 0.96, 1.0] };

class System {
  constructor(font, font8) {
    this.font = font; this.font8 = font8;
    this.scr = new Screen(font);
    this.crt = new CRT($('crt'));
    this.audio = new Audio();
    this.C = C;
    this.t = 0; this.dt = 0; this.frameNo = 0;
    this.power = 'off';          // off | on
    this.booted = false;         // the computer finished starting
    this.app = null; this.appName = ''; this.gen = 0;
    this.channel = 1;
    this.ptr = { x: -1, y: -1, fx: -1, fy: -1, down: false, inside: false, touch: false };
    this.hots = [];
    this.osd = null;
    this.waits = []; this.tweens = [];
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.crt.u.calm = this.calm ? 1 : 0;
    this.coarse = matchMedia('(pointer: coarse)').matches;
    this.theme = localStorage.getItem('pc1.theme') || 'color';
    if (!Object.hasOwn(TINTS, this.theme)) this.theme = 'color';
    this.startedAt = performance.now();
    this.fps = 60;
    this._applyTheme();
    this._layout();
    this._bind();
    this.crt.u.bright = 0; this.crt.u.pic = [1, 1];
    this.led('standby');
  }

  // ---------- machine facts (all real, read from the browser) ----------
  facts() {
    const n = navigator, s = screen;
    const ua = n.userAgent;
    const browser = (ua.match(/(Firefox|Edg|OPR)\/[\d.]+/) || ua.match(/Chrome\/[\d.]+/) || (ua.match(/Version\/([\d.]+).*Safari/) ? ['Safari/' + RegExp.$1] : null) || [])[0] || 'unknown';
    const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'unknown';
    return {
      cores: n.hardwareConcurrency || null, memGB: n.deviceMemory || null,
      screen: `${s.width}x${s.height}`, dpr: window.devicePixelRatio || 1, depth: s.colorDepth,
      text: `${this.cols}x${this.rows}`, gpu: this.crt.gpu || null, webgl: this.crt.webgl,
      browser: browser.replace('/', ' '), os, lang: n.language, touch: this.coarse, online: n.onLine,
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };
  }

  // ---------- layout ----------
  _layout() {
    if (window.visualViewport && Math.abs(window.visualViewport.scale - 1) > 0.01) return; // pinch zoom: leave the set alone
    // the visual viewport is what is left when a phone keyboard is open
    const vv = window.visualViewport, tv = $('tv'), tube = $('tube'), panel = $('panel');
    const fullW = vv ? vv.width : window.innerWidth, fullH = vv ? vv.height : window.innerHeight;
    tv.style.height = fullH + 'px'; tv.style.width = fullW + 'px';
    tv.style.top = (vv ? vv.offsetTop : 0) + 'px'; tv.style.left = (vv ? vv.offsetLeft : 0) + 'px';
    const cs = getComputedStyle(tv); // safe-area padding (notch, home bar)
    const W = fullW - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), H = fullH - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const side = W / H > 1.15;
    const typing = !side && H < 480; // keyboard open: the controls give their room to the screen
    panel.style.display = typing ? 'none' : '';
    tv.classList.toggle('side', side);
    const P = typing ? 0 : side ? clamp(W * 0.075, 64, 104) : clamp(H * 0.085, 50, 66);
    const pad = Math.max(8, Math.min(W, H) * 0.022), bez = Math.max(8, Math.min(W, H) * 0.02);
    const aw = (side ? W - P : W) - pad * 2 - bez * 2, ah = (side ? H : H - P) - pad * 2 - bez * 2;
    let tw = aw, th = ah;
    const maxA = H < 480 ? 2.0 : 4 / 3, minA = 3 / 5;
    if (tw / th > maxA) tw = th * maxA;
    if (tw / th < minA) th = tw / minA;
    const cols = tw >= 600 ? 80 : 40;
    const rows = clamp(Math.round((cols * CW * th / tw) / CH), 20, 50);
    th = Math.min(ah, tw * rows * CH / (cols * CW));
    tw = th * (cols * CW) / (rows * CH);
    tube.style.width = tw + 'px'; tube.style.height = th + 'px';
    tube.style.padding = bez + 'px';
    panel.style[side ? 'width' : 'height'] = P + 'px';
    panel.style[side ? 'height' : 'width'] = '';
    const dpr = Math.min(window.devicePixelRatio || 1, 2, 1700 / tw); // cap the shaded picture, big screens stay fast
    panel.style.zoom = clamp(Math.min(W, H) / 800, 1, 2.2);
    tv.classList.toggle('short', side && H < 480);
    const cv = this.crt.canvas;
    if (this.crt.webgl) { cv.width = Math.round(tw * dpr); cv.height = Math.round(th * dpr); }
    cv.style.width = tw + 'px'; cv.style.height = th + 'px';
    this.wide = cols >= 80;
    if (cols !== this.cols || rows !== this.rows) {
      this.cols = cols; this.rows = rows;
      this.scr.resize(cols, rows);
      if (this.app && this.app.resize) this.app.resize(this);
    }
  }

  // ---------- input ----------
  _bind() {
    window.addEventListener('resize', () => this._layout());
    if (window.visualViewport) for (const ev of ['resize', 'scroll']) window.visualViewport.addEventListener(ev, () => { this._layout(); window.scrollTo(0, 0); });
    const cv = () => this.crt.canvas;
    const locate = (e) => {
      const r = cv().getBoundingClientRect();
      const [u, v] = this.crt.toPicture((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
      const p = this.ptr;
      p.fx = u * this.cols; p.fy = v * this.rows; p.x = Math.floor(p.fx); p.y = Math.floor(p.fy);
      p.inside = u >= 0 && u < 1 && v >= 0 && v < 1;
      p.touch = e.pointerType === 'touch';
    };
    const tube = $('tube');
    tube.addEventListener('pointermove', (e) => { locate(e); this.lastInput = this.t; this.ptr.moved = true; if (this.saver && (Math.abs(e.movementX) + Math.abs(e.movementY) > 2)) this._gesture(); this._pointer('move'); });
    tube.addEventListener('pointerdown', (e) => {
      locate(e); this.ptr.down = true; this._gesture();
      try { tube.setPointerCapture(e.pointerId); } catch { /* fine */ }
      if (this.power === 'off') { if (e.pointerType === 'mouse') this.powerOn(); else this._tapOn = true; return; }
      this._pointer('down');
      e.preventDefault();
    });
    const up = (e) => { locate(e); this._gesture();
      if (this._tapOn) { this._tapOn = false; this.ptr.down = this.ptr.inside = false; if (this.power === 'off') this.powerOn(); return; } if (this.ptr.down) { this.ptr.down = false; this._pointer('up'); } if (this.ptr.touch) this.ptr.inside = false; };
    tube.addEventListener('pointerup', up);
    tube.addEventListener('pointercancel', up);
    tube.addEventListener('pointerleave', () => { if (!this.ptr.down) this.ptr.inside = false; });
    let wheelAcc = 0;
    tube.addEventListener('wheel', (e) => {
      this.lastInput = this.t;
      if (!(this.app && this.app.wheel)) return;
      e.preventDefault();
      // a mouse notch is one step; a trackpad sends many small moves
      wheelAcc += e.deltaMode ? e.deltaY * 40 : e.deltaY;
      while (Math.abs(wheelAcc) >= 40) { const d = Math.sign(wheelAcc); wheelAcc -= d * 40; this.app.wheel(this, d); }
    }, { passive: false });
    // iOS only opens its keyboard from a finished tap
    tube.addEventListener('click', () => { if (this.power === 'on' && this.app && this.app.keyboard && this.coarse && this.app.wantsKeyboard !== false) kbd.focus({ preventScroll: true }); });
    tube.addEventListener('contextmenu', (e) => e.preventDefault());

    const kbd = $('kbd');
    window.addEventListener('keydown', (e) => {
      // AltGr (Belgian and French layouts: { } @ # ...) is reported as Ctrl+Alt on Windows
      const altgr = !!(e.getModifierState && e.getModifierState('AltGraph'));
      const ctrl = e.ctrlKey && !altgr;
      if (e.metaKey || (ctrl && !'cldu'.includes(e.key.toLowerCase()))) return;
      if (e.target && e.target.closest && e.target.closest('button, a') && (e.key === 'Enter' || e.key === ' ' || e.key === 'Tab')) return; // panel buttons, plain links
      this._gesture();
      if (e.key === 'Unidentified' || e.key === 'Dead' || e.key === 'Process' || e.keyCode === 229) return; // text arrives through the input element
      if (this.power === 'off') { if (e.key === 'Enter' || e.key === ' ') { this.powerOn(); e.preventDefault(); } return; }
      const printable = e.key.length === 1 && !ctrl;
      if (this.app && this.app.keyboard) {
        // text apps type through the hidden field, so dead keys and input methods compose properly
        if (document.activeElement !== kbd) kbd.focus({ preventScroll: true });
        else if (printable) return;
      }
      if (this._key({ key: e.key, char: printable ? e.key : '', ctrl, alt: e.altKey && !altgr, shift: e.shiftKey, repeat: e.repeat })) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => { if (this.app && this.app.keyup) this.app.keyup(this, { key: e.key }); });
    // The hidden field receives what keyboards compose. It always holds one invisible character,
    // because an empty field reports no backspace on phone keyboards.
    const PAD = '\u200b';
    let comp = [];
    const pad = () => { kbd.value = PAD; try { kbd.setSelectionRange(1, 1); } catch { /* not focused */ } };
    const send = (ch) => this._key(ch === '\n' ? { key: 'Enter', char: '' } : { key: ch, char: ch });
    kbd.addEventListener('focus', pad);
    kbd.addEventListener('compositionstart', () => { comp = []; });
    kbd.addEventListener('compositionend', () => setTimeout(() => { comp = []; pad(); }, 0)); // Firefox sends one more input after the end
    kbd.addEventListener('input', (e) => {
      const type = e.inputType || '';
      this.lastInput = this.t;
      if (/Composition/.test(type) || e.isComposing) {
        // predictive keyboards resend the whole word at each letter: pass on only what changed
        const now = [...(e.data || '').replace(PAD, '')];
        let same = 0;
        while (same < comp.length && same < now.length && comp[same] === now[same]) same++;
        for (let k = comp.length; k > same; k--) this._key({ key: 'Backspace', char: '' });
        for (const ch of now.slice(same)) send(ch);
        comp = now;
        return;
      }
      if (type.startsWith('delete')) this._key({ key: 'Backspace', char: '' });
      else if (type === 'insertLineBreak' || type === 'insertParagraph') this._key({ key: 'Enter', char: '' });
      else for (const ch of (e.data || '').replace(PAD, '')) send(ch);
      pad();
    });
    kbd.addEventListener('keydown', (e) => {
      if (e.keyCode === 229 || e.key === 'Unidentified') e.stopPropagation(); // the input event will tell
    });

    $('b-power').addEventListener('click', () => { this._gesture(); this.power === 'off' ? this.powerOn() : this.powerOff(); });
    $('b-chup').addEventListener('click', () => { this._gesture(); this.tune(+1); });
    $('b-chdn').addEventListener('click', () => { this._gesture(); this.tune(-1); });
    $('b-volup').addEventListener('click', () => { this._gesture(); this.vol(+0.1); });
    $('b-voldn').addEventListener('click', () => { this._gesture(); this.vol(-0.1); });
    $('b-color').addEventListener('click', () => { this._gesture(); this.nextTheme(); });
    for (const ev of ['pointerup', 'touchend', 'click']) window.addEventListener(ev, () => this._gesture(), true);
    window.addEventListener('hashchange', () => this._route());
    document.addEventListener('visibilitychange', () => { if (this.audio.ctx) document.hidden ? this.audio.ctx.suspend() : (this.audio.unlocked && this.audio.ctx.resume()); });
  }
  _gesture() {
    this.lastInput = this.t;
    if (this.saver) this._wake();
    // every gesture retries: a touch pointerdown does not count for the browser, the release does
    if (this.audio.unlocked) { this.audio.unlock(); return; }
    this.audio.unlock().then((ok) => {
      if (ok && this.power === 'on' && this.booted && !this.audio.loops.fan) { this.audio.loop('fan', true, 3); this.showOSD('SOUND ON'); }
    });
  }
  _key(e) {
    if (this.power !== 'on' || this._switching) return false;
    if (this.t - (this.swallow ?? -9) < 0.05) return true;
    const app = this.app;
    if (!(app && app.quietKeys)) this.audio.key(e.key === 'Enter' ? 'enter' : e.char ? 'key' : 'tick');
    if (app && app.key && app.key(this, e) !== false) return true;
    if (e.key === 'Escape') { this.back(); return true; }
    return ['Backspace', ' ', 'ArrowUp', 'ArrowDown', 'F1'].includes(e.key);
  }
  _pointer(type) {
    if (this.power !== 'on') return;
    if (type !== 'move' && this.t - (this.swallow ?? -9) < 0.05) return;
    const p = this.ptr;
    if (type === 'down') {
      for (let i = this.hots.length - 1; i >= 0; i--) {
        const h = this.hots[i];
        if (p.x >= h.x && p.x < h.x + h.w && p.y >= h.y && p.y < h.y + h.h) { this.audio.key('tick'); h.fn(p); return; }
      }
    }
    if (this.app && this.app.pointer) this.app.pointer(this, { type, x: p.x, y: p.y, fx: p.fx, fy: p.fy });
    if (type === 'down' && this.app && this.app.keyboard && this.coarse) $('kbd').focus({ preventScroll: true });
  }
  // clickable region for this frame; returns true while hovered
  hot(x, y, w, h, fn) {
    this.hots.push({ x, y, w, h, fn });
    const p = this.ptr;
    return p.inside && !p.touch && p.x >= x && p.x < x + w && p.y >= y && p.y < y + h;
  }

  // ---------- timing helpers for scripted sequences ----------
  wait(sec) { const gen = this.gen; return new Promise((res) => this.waits.push({ at: this.t + sec, gen, res })); }
  tween(obj, key, to, dur, fn = ease) {
    // a newer tween on the same value replaces the older one
    this.tweens = this.tweens.filter((w) => !(w.obj === obj && w.key === key && (w.res(), true)));
    const from = obj[key], t0 = this.t;
    return new Promise((res) => this.tweens.push({ obj, key, from, to, t0, dur, fn, res, gen: -1 }));
  }

  // ---------- television ----------
  led(state) { $('led').dataset.state = state; }
  showOSD(text, sec = 2.2) { this.osd = { text, until: this.t + sec }; }
  vol(d) {
    this.audio.setVolume(Math.round((this.audio.volume + d) * 10) / 10);
    const n = Math.round(this.audio.volume * 10);
    this.showOSD('VOL ' + '█'.repeat(n) + '░'.repeat(10 - n));
    this.audio.key('tick');
  }
  _applyTheme() {
    const tint = TINTS[this.theme];
    this.crt.u.sat = tint ? 0 : 1;
    if (tint) this.crt.u.tint = tint;
    document.documentElement.dataset.theme = this.theme;
  }
  setTheme(name) {
    if (!Object.hasOwn(TINTS, name)) return false;
    this.theme = name; localStorage.setItem('pc1.theme', name);
    this._applyTheme(); this.showOSD(name.toUpperCase());
    return true;
  }
  nextTheme() { const k = Object.keys(TINTS); this.setTheme(k[(k.indexOf(this.theme) + 1) % k.length]); this.audio.key('tick'); }
  async glitch(amount = 1, sec = 0.35) {
    const u = this.crt.u;
    u.glitch = amount; u.stat = Math.max(u.stat, 0.35 * amount);
    await Promise.all([this.tween(u, 'glitch', 0, sec), this.tween(u, 'stat', 0, sec)]);
  }
  async degauss() {
    const u = this.crt.u;
    this.audio.play('thump');
    u.warp = 1;
    await this.tween(u, 'warp', 0, 1.4, (t) => 1 - Math.pow(1 - t, 3));
  }
  async powerOn() {
    if (this.power !== 'off' || this._switching) return;
    this._switching = true;
    clearTimeout(this.idle);
    const u = this.crt.u;
    await Promise.race([this.audio.unlock(), new Promise((r) => setTimeout(r, 250))]);
    this.led('on');
    this.power = 'on';
    this.onAt = this.t;
    this.gen++;
    this.scr.clear(); this.scr.cursor.on = false;
    this.app = null; this.appName = '';
    this.audio.play('tvOn');
    // the picture opens from a line, full of snow
    u.pic = [0.02, 0.004]; u.bright = 1.6; u.stat = 1;
    await this.tween(u.pic, 0, 1, 0.16);
    this.audio.play('static', { vol: 0.8 });
    await this.tween(u.pic, 1, 1, 0.34, (t) => 1 - Math.pow(1 - t, 3));
    this.tween(u, 'bright', 1, 0.5);
    await this.wait(0.35);
    await this.tween(u, 'stat', 0, 0.3);
    this._switching = false;
    this.channel = 1;
    const warm = sessionStorage.getItem('pc1.booted') === '1';
    if (document.documentElement.dataset.lost) { this.booted = true; this.run('nosignal'); return; }
    this.run(warm ? 'boot' : 'intro', { warm, then: this._wanted() });
  }
  async powerOff() {
    if (this.power !== 'on' || this._switching) return;
    this._switching = true;
    const u = this.crt.u;
    this.gen++;
    if (this.app && this.app.leave) this.app.leave(this);
    this.app = null; this.appName = ''; this.booted = false;
    sessionStorage.removeItem('pc1.booted'); // switching the set back on plays the whole start again
    $('kbd').blur();
    this.audio.stopAll();
    this.audio.play('tvOff');
    u.bright = 1.3;
    await this.tween(u.pic, 1, 0.004, 0.18, (t) => t * t);
    await this.tween(u.pic, 0, 0.012, 0.22, (t) => t * t);
    await this.tween(u, 'bright', 0, 0.9);
    this.scr.clear();
    this.power = 'off';
    u.pic = [1, 1];
    this.led('standby');
    this._switching = false;
  }
  // channel knob: 1 is the computer, the rest is television
  async tune(d) {
    if (this.power !== 'on' || this._switching || !this.booted) return;
    const n = CHANNELS.length + 1;
    this.channel = ((this.channel - 1 + d + n) % n) + 1;
    this.audio.play('static', { vol: 0.7, rate: 0.9 + Math.random() * 0.3 });
    const u = this.crt.u;
    u.stat = 1; u.roll = 0.3;
    this.tween(u, 'roll', 0, 0.45);
    if (this.channel === 1) this.run(this._home || 'home');
    else this.run('tv', { index: this.channel - 2 });
    this.showOSD(this.channel === 1 ? 'CH 1  PC-1' : `CH ${this.channel}  ${CHANNELS[this.channel - 2].title}`, 3);
    // one tween, because a wait is dropped when another app starts and the snow would stay
    await this.tween(u, 'stat', 0, 0.47, (k) => ease(clamp((k - 0.47) / 0.53, 0, 1)));
  }

  // ---------- apps ----------
  _wanted() { const h = location.hash.replace(/^#\/?/, ''); return Object.hasOwn(APPS, h) && !APPS[h].hidden ? h : null; }
  _route() {
    if (this.power !== 'on' || !this.booted) return;
    const h = location.hash.replace(/^#\/?/, '') || 'home';
    if (h === this.appName || !Object.hasOwn(APPS, h) || APPS[h].hidden) return;
    this.channel = 1; this.saver = null;
    this.run(h);
  }
  // open an app by name and remember it in the address bar
  go(name, arg) {
    if (!Object.hasOwn(APPS, name)) return false;
    const h = name === 'home' ? '' : '#' + name;
    if (!APPS[name].hidden && location.hash !== h) history.pushState(null, '', h || location.pathname + location.search);
    this.run(name, arg);
    return true;
  }
  has(name) { return Object.hasOwn(APPS, name); }
  back() { if (this.appName !== 'home') this.go('home'); }
  run(name, arg) {
    const app = typeof name === 'object' ? name : Object.hasOwn(APPS, name) ? APPS[name] : null; // an app object is accepted too (tests)
    if (!app) return;
    if (typeof name === 'object') name = app.id || 'test';
    if (this.app && this.app.leave) this.app.leave(this);
    this.gen++;
    this.scr.cursor.on = false;
    this.crt.u.decay = 0.72;
    $('kbd').blur();
    this.app = app; this.appName = name;
    this.hots = [];
    this.scr.clear();
    if (app.enter) app.enter(this, arg || {});
    if (app.keyboard && (!this.coarse || this.ptr.touch)) $('kbd').focus({ preventScroll: true });
    document.title = app.title && name !== 'home' ? `${app.title.toLowerCase()} - plantincarrenard.com` : 'plantincarrenard.com';
  }

  // screensaver: after a while without input the computer shows a television channel
  _sleep() {
    if (!CHANNELS.length) return;
    this.saver = { app: this.appName };
    this.run('tv', { index: Math.floor(Math.random() * CHANNELS.length), saver: true });
  }
  _wake() {
    const back = this.saver.app;
    this.saver = null; this.swallow = this.t;
    if (this.power === 'on' && this.appName === 'tv') this.run(back);
  }

  // ---------- frame ----------
  frame(now) {
    requestAnimationFrame((n) => this.frame(n)); // first, so one bad frame does not stop the set
    const dt = Math.min(0.1, (now - (this.last || now)) / 1000);
    this.last = now; this.dt = dt; this.t += dt; this.frameNo++;
    this.fps += ((dt > 0 ? 1 / dt : 60) - this.fps) * 0.05;
    for (let i = this.waits.length - 1; i >= 0; i--) {
      const w = this.waits[i];
      if (w.gen !== this.gen) this.waits.splice(i, 1);
      else if (this.t >= w.at) { this.waits.splice(i, 1); w.res(); }
    }
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const w = this.tweens[i], k = w.dur <= 0 ? 1 : clamp((this.t - w.t0) / w.dur, 0, 1);
      w.obj[w.key] = w.from + (w.to - w.from) * w.fn(k);
      if (k >= 1) { this.tweens.splice(i, 1); w.res(); }
    }
    const scr = this.scr;
    if (this.power === 'on' && this.booted && !this.saver && this.channel === 1 && SAVER_FROM.includes(this.appName)
      && this.t - (this.lastInput || 0) > 120) this._sleep();
    if (this.power === 'on') {
      this.hots = [];
      if (this.app && this.app.frame) this.app.frame(this, dt);
      if (this.osd) {
        if (this.t > this.osd.until) this.osd = null;
        else scr.text(scr.cols - [...this.osd.text].length - 2, 1, this.osd.text, C.BGREEN, 0);
      } else if (!this.audio.unlocked && this.channel === 1 && this.t - this.onAt < 45 && this.t % 2.4 < 1.7) scr.text(scr.cols - 6, 1, 'MUTE', C.BGREEN, 0);
      const p = this.ptr;
      if (p.inside && !p.touch && !(this.app && this.app.hideMouse)) scr.invert(p.x, p.y, 1, 1);
    }
    const changed = scr.render((this.t * 2.2) % 1 < 0.55);
    this.crt.draw(scr, changed, dt);
    this.ptr.moved = false;
  }
}

async function start() {
  // arrived from a cached page of the old site (see /script.js): tidy the address
  if (/[?&]r=\d+/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);
  const [font, font8] = await Promise.all([Font.load('assets/font/unscii16.bin'), Font.load('assets/font/unscii8.bin')]);
  const sys = new System(font, font8);
  window.pc1 = sys; // for the curious, and for the tests
  requestAnimationFrame((n) => sys.frame(n));
  if (new URLSearchParams(location.search).has('dev')) { sessionStorage.setItem('pc1.booted', '1'); sys.powerOn(); }
  // nobody clicked: start anyway, without sound
  sys.idle = setTimeout(() => { if (sys.power === 'off') sys.powerOn(); }, 9000);
  for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => clearTimeout(sys.idle), { once: true });
}
start().catch((e) => { console.error(e); document.body.classList.add('broken'); });
