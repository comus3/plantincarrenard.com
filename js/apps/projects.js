import { C, wrap } from '../screen.js';
import { chrome, openURL, button } from '../ui.js';
import { PROJECTS } from '../content.js';

export default {
  title: 'PROJECTS',
  enter(sys, arg) {
    this.sel = Math.max(0, PROJECTS.findIndex((p) => p.name === arg.name));
    this.since = sys.t;
  },
  pick(sys, i) { if (i !== this.sel) { this.sel = i; this.since = sys.t; } },
  open() { openURL(PROJECTS[this.sel].url); },
  key(sys, e) {
    const n = PROJECTS.length;
    if (e.key === 'ArrowDown' || e.key === 'j') this.pick(sys, (this.sel + 1) % n);
    else if (e.key === 'ArrowUp' || e.key === 'k') this.pick(sys, (this.sel + n - 1) % n);
    else if (e.key === 'Enter' || e.key === 'o') this.open();
    else return false;
    return true;
  },
  wheel(sys, d) { this.pick(sys, Math.max(0, Math.min(PROJECTS.length - 1, this.sel + d))); },
  frame(sys) {
    const s = sys.scr;
    s.clear();
    const v = chrome(sys, 'PROJECTS', [['↑↓', 'SELECT'], ['ENTER', 'OPEN', () => this.open()]]);
    const wide = sys.wide, lw = wide ? 30 : v.cols - 2, x0 = wide ? 3 : 1;
    // list; on phones it scrolls so the details keep their room
    const room = wide ? v.rows - 2 : Math.max(4, Math.min(PROJECTS.length, v.rows - 12));
    const top = Math.max(0, Math.min(PROJECTS.length - room, this.sel - (room >> 1)));
    for (let r = 0; r < room; r++) {
      const i = top + r, p = PROJECTS[i];
      if (!p) break;
      const on = i === this.sel;
      sys.hot(v.ox + x0, v.oy + 1 + r, lw, 1, () => (on ? this.open() : this.pick(sys, i)));
      v.text(x0, 1 + r, (' ' + p.name).slice(0, lw - p.lang.length - 2).padEnd(lw - p.lang.length - 1) + p.lang + ' ', on ? C.BLACK : C.BGREEN, on ? C.BGREEN : C.BLACK);
    }
    // details, typed in
    const p = PROJECTS[this.sel];
    const dx = wide ? x0 + lw + 4 : x0, dy = wide ? 1 : room + 2, dw = wide ? v.cols - dx - 3 : v.cols - 2;
    if (wide) for (let y = 1; y < v.rows - 1; y++) v.put(dx - 2, y, '│', C.GREEN);
    let shown = Math.floor((sys.t - this.since) * 500), y = dy;
    const line = (t, fg) => {
      if (shown <= 0) return;
      v.text(dx, y, t.slice(0, shown), fg);
      shown -= t.length; y++;
    };
    line(p.name, C.BWHITE);
    line(`${p.lang}  ·  ${p.year}`, C.GREEN);
    y++;
    for (const l of wrap(p.text, dw)) line(l, C.BGREEN);
    y++;
    if (shown > 0) {
      const url = p.url.replace(/^https?:\/\//, '');
      const hover = sys.hot(v.ox + dx, v.oy + y, Math.min(url.length, dw), 1, () => this.open());
      v.text(dx, y, url.slice(0, dw), hover ? C.BWHITE : C.BCYAN);
      if (y + 2 < v.rows) button(sys, v.ox + dx, v.oy + y + 2, 'OPEN', () => this.open());
    }
  },
};
