// Every television channel at once, each running live in its own tile.
import { C } from '../screen.js';
import { chrome, clampScroll } from '../ui.js';
import { SCENES } from '../scenes/index.js';

export default {
  title: 'TELEVISION',
  enter(sys) { this.sel = Math.max(0, Math.min(SCENES.length - 1, this.sel || 0)); this.scroll = 0; this.sized = new Map(); this.drag = null; },
  resize() { this.sized = new Map(); },
  grid(sys) {
    const v = { cols: sys.cols, rows: sys.rows - 2 };
    const per = sys.wide ? 4 : 2, tw = Math.floor(v.cols / per);
    const th = sys.wide ? Math.max(6, Math.floor(v.rows / Math.ceil(SCENES.length / per))) : Math.floor(v.rows / Math.max(1, Math.floor(v.rows / 8)));
    return { per, tw, th, lines: Math.ceil(SCENES.length / per), visible: Math.max(1, Math.floor(v.rows / th)) };
  },
  tuneTo(sys, i) { sys._home = 'wall'; sys.channel = i + 1; sys.tune(+1); },
  key(sys, e) {
    if (e.key === 'x' || e.key === 'X') { sys.go('teletext'); return true; }
    const g = this.grid(sys), n = SCENES.length;
    if (e.key === 'ArrowRight') this.sel = Math.min(n - 1, this.sel + 1);
    else if (e.key === 'ArrowLeft') this.sel = Math.max(0, this.sel - 1);
    else if (e.key === 'ArrowDown') this.sel = Math.min(n - 1, this.sel + g.per);
    else if (e.key === 'ArrowUp') this.sel = Math.max(0, this.sel - g.per);
    else if (e.key === 'Enter' || e.key === ' ') this.tuneTo(sys, this.sel);
    else return false;
    const line = Math.floor(this.sel / g.per);
    if (line < this.scroll) this.scroll = line;
    if (line >= this.scroll + g.visible) this.scroll = line - g.visible + 1;
    return true;
  },
  wheel(sys, d) { const g = this.grid(sys); this.scroll = clampScroll(this.scroll + d, g.lines, g.visible); },
  pointer(sys, e) {
    const g = this.grid(sys);
    if (e.type === 'down') this.drag = { y: e.fy, scroll: this.scroll, moved: false };
    else if (e.type === 'move' && this.drag) {
      const d = Math.round((this.drag.y - e.fy) / g.th);
      if (Math.abs(this.drag.y - e.fy) > 1.5) this.drag.moved = true;
      this.scroll = clampScroll(this.drag.scroll + d, g.lines, g.visible);
    } else if (e.type === 'up') {
      const d = this.drag; this.drag = null;
      if (!d || d.moved) return;
      // a tap that did not scroll picks the tile under it
      const col = Math.floor(e.x / g.tw), line = Math.floor((e.y - 1) / g.th) + this.scroll, i = line * g.per + col;
      if (e.y >= 1 && e.y < sys.rows - 1 && col < g.per && i >= 0 && i < SCENES.length) { this.sel = i; this.tuneTo(sys, i); }
    }
  },
  frame(sys, dt) {
    const s = sys.scr;
    s.clear();
    const v = chrome(sys, 'TELEVISION', sys.wide ? [['←→↑↓', 'SELECT'], ['ENTER', 'WATCH', () => this.tuneTo(sys, this.sel)], ['X', 'TEXT', () => sys.go('teletext')]] : [['X', 'TEXT', () => sys.go('teletext')]]);
    const g = this.grid(sys), p = sys.ptr;
    this.scroll = clampScroll(this.scroll, g.lines, g.visible);
    const x0 = Math.floor((v.cols - g.per * g.tw) / 2);
    for (let line = this.scroll; line < this.scroll + g.visible && line < g.lines; line++) {
      for (let c = 0; c < g.per; c++) {
        const i = line * g.per + c, sc = SCENES[i];
        if (!sc) break;
        const x = x0 + c * g.tw, y = (line - this.scroll) * g.th, on = i === this.sel;
        const hover = p.inside && !p.touch && p.x >= x && p.x < x + g.tw && p.y - v.oy >= y && p.y - v.oy < y + g.th;
        if (hover && (Math.abs(p.fx - (this.lastX ?? p.fx)) + Math.abs(p.fy - (this.lastY ?? p.fy))) > 0.01) this.sel = i;
        v.box(x, y, g.tw, g.th, on ? C.BWHITE : C.GREEN, 0, on ? 1 : 0);
        const label = ` ${i + 2} ${sc.title} `.slice(0, g.tw - 2);
        v.text(x + 1, y, label, C.BLACK, on ? C.BWHITE : C.GREEN);
        const inner = v.view(x + 1, y + 1, g.tw - 2, g.th - 2);
        const key = `${inner.cols}x${inner.rows}`;
        try {
          if (this.sized.get(sc) !== key) { this.sized.set(sc, key); sc.init && sc.init(inner, sys); }
          const px = p.fx - inner.ox, py = p.fy - inner.oy;
          sc.frame(inner, sys.t, dt, { fx: px, fy: py, x: Math.floor(px), y: Math.floor(py), down: false, inside: p.inside && !p.touch && px >= 0 && py >= 0 && px < inner.cols && py < inner.rows }, sys);
        } catch (err) { if (!this.warned) { this.warned = true; console.error(sc.id, err); } }
      }
    }
    this.lastX = p.fx; this.lastY = p.fy;
    if (g.lines > g.visible) v.right(v.rows - 1, ` ${this.scroll + 1}-${Math.min(g.lines, this.scroll + g.visible)}/${g.lines} `, C.BLACK, C.GREEN);
  },
};
