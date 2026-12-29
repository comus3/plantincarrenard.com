import { C, bigText, rgb } from '../screen.js';
import { chrome } from '../ui.js';
import { ME } from '../content.js';
import { SCENES as CHANNELS } from '../scenes/index.js';

const ITEMS = [
  ['about', 'ABOUT'], ['projects', 'PROJECTS'], ['contact', 'CONTACT'], ['forum', 'FORUM'],
  ['shell', 'TERMINAL'], ['programs', 'PROGRAMS'], ['arcade', 'ARCADE'], ['tv', 'TELEVISION'],
];
// green shimmer for the logo, dark to bright
const SHADE = [rgb(0, 1, 0), rgb(0, 2, 0), rgb(0, 3, 0), rgb(0, 4, 1), rgb(1, 5, 1), rgb(3, 5, 3), rgb(5, 5, 5)];

export default {
  title: 'HOME',
  enter(sys) {
    this.sel = this.sel || 0;
    this.scene = this.scene ?? Math.floor(Math.random() * CHANNELS.length);
    this.sceneAt = sys.t; this.inited = -1; this.born = sys.t;
    sys._home = 'home';
  },
  resize() { this.inited = -1; },
  open(sys, i) {
    const [name] = ITEMS[i];
    sys.go(name === 'tv' ? 'wall' : name);
  },
  key(sys, e) {
    const n = ITEMS.length;
    if (e.key === 'ArrowDown' || e.key === 'j') this.sel = (this.sel + 1) % n;
    else if (e.key === 'ArrowUp' || e.key === 'k') this.sel = (this.sel + n - 1) % n;
    else if (e.key === 'Enter' || e.key === ' ') this.open(sys, this.sel);
    else if (e.char >= '1' && e.char <= String(n)) { this.sel = +e.char - 1; this.open(sys, this.sel); }
    else if (e.char === 't' || e.char === 'T') sys.go('shell');
    else if (e.key === 'ArrowRight' || e.key === 'Tab') { this.scene = (this.scene + 1) % CHANNELS.length; this.sceneAt = sys.t; this.inited = -1; }
    else return false;
    return true;
  },
  frame(sys) {
    const s = sys.scr, wide = sys.wide, step = wide && sys.rows >= 26 ? 2 : 1;
    s.clear();
    const v = chrome(sys, 'HOME', wide ? [['↑↓', 'SELECT'], ['ENTER', 'OPEN'], ['T', 'TERMINAL', () => sys.go('shell')]] : [['T', 'TERMINAL', () => sys.go('shell')]]);
    // logo, written by a beam that sweeps once, then shimmering
    const words = wide ? ['PLANTIN-CARRENARD'] : ['PLANTIN-', 'CARRENARD'];
    let y = wide ? 2 : 1;
    const age = sys.t - this.born;
    for (const word of words) {
      const rows = bigText(sys.font8, word), w = word.length * 4, x0 = ((v.cols - w) / 2) | 0;
      rows.forEach((line, r) => {
        let x = x0;
        for (const ch of line) {
          const reveal = age * 90 - (x - x0) - r * 3;
          if (reveal > 0 && ch !== ' ') {
            const wave = Math.sin(sys.t * 1.6 - x * 0.16 + r * 0.5) * 0.5 + 0.5;
            const hot = reveal < 6 ? 6 : 2 + Math.round(wave * 3);
            v.put(x, y + r, ch, SHADE[hot], 0);
          }
          x++;
        }
      });
      y += 5;
    }
    const tag = wide ? `${ME.name}  ·  ${ME.line}  ·  ${ME.where}` : ME.line;
    v.center(y, tag, C.GREEN);
    y += 2;

    // menu
    const mx = wide ? 6 : 3;
    ITEMS.forEach(([, label], i) => {
      const on = i === this.sel, w = 16;
      if (sys.hot(mx, v.oy + y + i * step, w, 1, () => { this.sel = i; this.open(sys, i); }) && sys.ptr.moved) this.sel = i;
      v.text(mx, y + i * step, ` ${i + 1} ${label}`.padEnd(w), on ? C.BLACK : C.BGREEN, on ? C.BGREEN : C.BLACK);
    });

    // a window onto whatever the television is showing
    let bx, by, bw, bh;
    if (wide) { bx = 28; by = y - 1; bw = v.cols - bx - 5; bh = v.rows - by - 1; }
    else { bx = 1; by = y + ITEMS.length + 1; bw = v.cols - 2; bh = v.rows - by; }
    if (bh >= 7 && CHANNELS.length) {
      if (sys.t - this.sceneAt > 22) { this.scene = (this.scene + 1) % CHANNELS.length; this.sceneAt = sys.t; this.inited = -1; }
      const sc = CHANNELS[this.scene % CHANNELS.length];
      v.box(bx, by, bw, bh, C.GREEN, 0);
      const label = ` CH ${this.scene + 2} ${sc.title} `;
      v.text(bx + 2, by, label, C.BLACK, C.GREEN);
      const inner = v.view(bx + 1, by + 1, bw - 2, bh - 2);
      if (this.inited !== this.scene) { this.inited = this.scene; try { sc.init && sc.init(inner, sys); } catch (e) { console.error(e); } }
      const p = sys.ptr, px = p.fx - inner.ox, py = p.fy - inner.oy;
      const ptr = { fx: px, fy: py, x: Math.floor(px), y: Math.floor(py), down: p.down, inside: p.inside && px >= 0 && py >= 0 && px < inner.cols && py < inner.rows };
      try { sc.frame(inner, sys.t, sys.dt, ptr, sys); } catch (e) { console.error(e); }
      sys.hot(v.ox + bx + 2, v.oy + by, label.length, 1, () => { sys.channel = this.scene + 1; sys.tune(+1); });
    }
  },
};
