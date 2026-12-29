// Power-on self test. Every value shown is read from the visitor's browser.
import { C } from '../screen.js';

export default {
  hidden: true, quietKeys: true,
  enter(sys, arg) {
    this.arg = arg; this.rows = []; this.bar = -1; this.born = sys.t;
    sys.booted = false;
    sys.audio.play('boot');
    this.script(sys, !!arg.warm);
  },
  async script(sys, warm) {
    const f = sys.facts(), a = sys.audio, k = warm ? 0.25 : 1;
    const row = (label, value) => { const r = { label, value }; this.rows.push(r); return r; };
    sys.glitch(0.6, 0.3);
    await sys.wait(0.5 * k);
    a.beep(988, 0.11, 0.08);
    this.head = true;
    await sys.wait(0.5 * k);
    row('CPU', f.cores ? `${f.cores} threads` : 'not reported');
    await sys.wait(0.22 * k);
    const mem = row('MEMORY', '');
    if (f.memGB) {
      const total = f.memGB * 1024 * 1024;
      for (let i = 1; i <= 14; i++) { mem.value = `${String(Math.round(total * i / 14)).padStart(8, '0')}K`; await sys.wait(0.04 * k); }
      mem.value += ` OK  (${f.memGB} GB${f.memGB >= 8 ? ' or more' : ''})`;
    } else mem.value = 'not reported';
    await sys.wait(0.18 * k);
    row('VIDEO', `${f.screen} x${Math.round(f.dpr * 100) / 100}, text ${f.text}`);
    await sys.wait(0.16 * k);
    row('TUBE', f.webgl ? (f.gpu ? String(f.gpu).replace(/ANGLE \(|\)$/g, '').slice(0, sys.cols - 14) : 'WebGL') : 'flat (no WebGL)');
    await sys.wait(0.16 * k);
    row('SYSTEM', `${f.os}, ${f.browser.split('.')[0]}`);
    await sys.wait(0.16 * k);
    row('CLOCK', `${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`);
    await sys.wait(0.16 * k);
    row('SOUND', a.unlocked ? 'on' : 'muted until a key or a click');
    await sys.wait(0.4 * k);
    this.loading = true;
    for (let i = 0; i <= 24; i++) { this.bar = i / 24; await sys.wait((0.03 + Math.random() * 0.06) * k); }
    await sys.wait(0.25 * k);
    a.tune([[784, 0.09], [1175, 0.14]], 0.07);
    this.finish(sys);
  },
  finish(sys) {
    if (sys.booted) return;
    sys.booted = true;
    sessionStorage.setItem('pc1.booted', '1');
    if (sys.audio.unlocked) sys.audio.loop('fan', true, 4);
    sys.glitch(0.5, 0.25);
    sys.run((this.arg && this.arg.then) || 'home');
  },
  key(sys) { if (sys.t - this.born > 0.4) this.finish(sys); return true; },
  pointer(sys, e) { if (e.type === 'down' && sys.t - this.born > 0.4) this.finish(sys); },
  frame(sys) {
    const s = sys.scr, x = sys.wide ? 4 : 1;
    s.clear();
    if (!this.head) return;
    s.text(x, 2, 'PC-1 BIOS 2.6', C.BWHITE);
    s.text(x, 3, 'Plantin-Carrenard', C.GREEN);
    let y = 5;
    for (const r of this.rows) {
      s.text(x, y, r.label.padEnd(8), C.GREEN);
      const room = s.cols - x - 9;
      let v = r.value, first = true;
      while (v.length || first) { s.text(x + 8, y++, v.slice(0, room), C.BGREEN); v = v.slice(room); first = false; }
    }
    if (this.loading) {
      y++;
      s.text(x, y, 'LOADING plantincarrenard.com', C.BWHITE);
      const w = Math.min(40, s.cols - x * 2), n = Math.round(w * Math.max(0, this.bar));
      s.text(x, y + 1, '█'.repeat(n) + '░'.repeat(w - n), C.GREEN);
    }
  },
};
