import { C, bigText } from '../screen.js';
import { chrome, openURL, onGesture, button } from '../ui.js';
import { ME } from '../content.js';

export default {
  title: 'CONTACT',
  enter(sys) { this.sel = 0; this.born = sys.t; },
  key(sys, e) {
    const n = ME.links.length;
    if (e.key === 'ArrowDown' || e.key === 'j') this.sel = (this.sel + 1) % n;
    else if (e.key === 'ArrowUp' || e.key === 'k') this.sel = (this.sel + n - 1) % n;
    else if (e.key === 'Enter') openURL(ME.links[this.sel].url);
    else if (e.char === 'c') this.copy(sys);
    else return false;
    return true;
  },
  copy(sys) {
    if (!navigator.clipboard) { sys.showOSD('NO CLIPBOARD'); return; }
    onGesture(() => navigator.clipboard.writeText(ME.email).then(() => sys.showOSD('COPIED'), () => sys.showOSD('COPY REFUSED')));
  },
  frame(sys) {
    const s = sys.scr;
    s.clear();
    const v = chrome(sys, 'CONTACT', [['ENTER', 'OPEN', () => openURL(ME.links[this.sel].url)], ['C', 'COPY MAIL', () => this.copy(sys)]]);
    const rows = bigText(sys.font8, 'HELLO'), x0 = ((v.cols - 20) / 2) | 0;
    rows.forEach((line, r) => {
      let x = 0;
      for (const ch of line) {
        const wave = Math.sin(sys.t * 1.6 - x * 0.3 + r * 0.5) * 0.5 + 0.5;
        if (ch !== ' ') v.put(x0 + x, 3 + r, ch, wave > 0.8 ? C.BWHITE : wave > 0.4 ? C.BGREEN : C.GREEN);
        x++;
      }
    });
    let y = 10;
    const w = Math.min(v.cols - 2, 52), x = ((v.cols - w) / 2) | 0;
    ME.links.forEach((l, i) => {
      const on = i === this.sel;
      if (sys.hot(v.ox + x, v.oy + y, w, 1, () => { this.sel = i; openURL(l.url); }) && sys.ptr.moved) this.sel = i;
      const text = sys.wide ? ` ${l.label.padEnd(8)}${l.text}` : ` ${l.text}`;
      v.text(x, y, text.padEnd(w).slice(0, w), on ? C.BLACK : C.BGREEN, on ? C.BGREEN : C.BLACK);
      y += 2;
    });
    button(sys, v.ox + x, v.oy + y + 1, 'COPY MAIL', () => this.copy(sys));
  },
};
