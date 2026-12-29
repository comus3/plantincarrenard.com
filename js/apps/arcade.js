// The arcade menu, with an attract strip showing the selected game.
import { C, bigText, rgb, grey } from '../screen.js';
import { chrome } from '../ui.js';
import { GAMES } from '../games/index.js';

const SHADE = [rgb(3, 0, 3), rgb(5, 0, 3), rgb(5, 2, 0), rgb(5, 4, 0), rgb(2, 5, 1), rgb(0, 4, 4)];
const tri = (t, n) => { const p = t % (n * 2); return p < n ? p : n * 2 - p; };
const stored = (id) => { try { const n = parseInt(localStorage.getItem('pc1.best.' + id), 10); return Number.isFinite(n) ? n : null; } catch { return null; } };

const ATTRACT = {
  snake(v, t) {
    const w = v.cols, mid = v.rows >> 1;
    const at = (k) => [Math.floor(k) % w, mid + Math.round(Math.sin(k * 0.28) * (mid - 0.6))];
    const head = t * 14, food = at((Math.floor(head / 24) + 1) * 24);
    v.put(food[0], food[1], '●', C.BRED);
    for (let i = 14; i >= 0; i--) { const [x, y] = at(Math.max(0, head - i)); v.put(x, y, i ? '█' : '@', i ? (i < 7 ? C.BGREEN : C.GREEN) : C.BWHITE); }
  },
  pong(v, t) {
    const x = 2 + tri(t * 26, v.cols - 5), y = tri(t * 7, v.rows - 1);
    for (let i = 0; i < v.rows; i += 2) v.put(v.cols >> 1, i, '¦', grey(8));
    const pad = (px, c) => { const p = Math.max(0, Math.min(v.rows - 2, Math.round(y) - 1)); v.put(px, p, '█', c); v.put(px, p + 1, '█', c); };
    pad(0, C.BGREEN); pad(v.cols - 1, C.BRED);
    v.put(Math.round(x), Math.round(y), '●', C.BWHITE);
  },
  mines(v, t) {
    const n = Math.floor(v.cols / 4), k = Math.floor(t * 5) % (n + 8);
    for (let i = 0; i < n; i++) {
      const x = i * 4, y = (v.rows >> 1) - 1;
      const open = i < k, mine = i % 7 === 5;
      const bg = open ? (mine ? C.RED : grey(3)) : rgb(0, 2, 0);
      v.text(x, y, '   ', 7, bg);
      v.text(x, y + 1, '▀▀▀', bg, 0);
      if (open) v.put(x + 1, y, mine ? '*' : String((i * 5) % 3 + 1), mine ? C.BWHITE : [C.BBLUE, C.BGREEN, C.BYELLOW][(i * 5) % 3], bg);
      else if (i === k) v.put(x + 1, y, '?', C.BYELLOW, bg);
    }
  },
  life(v, t) {
    const glider = [['.O.', '..O', 'OOO'], ['O.O', '.OO', '.O.'], ['..O', 'O.O', '.OO'], ['O..', '.OO', 'OO.']];
    const step = Math.floor(t * 8);
    for (let g = 0; g < Math.ceil(v.cols / 18); g++) {
      const ox = (g * 18 + Math.floor(step / 4)) % (v.cols - 2), oy = (Math.floor(step / 4) + g * 2) % Math.max(1, v.rows - 2);
      glider[step % 4].forEach((line, y) => [...line].forEach((ch, x) => { if (ch === 'O') v.put(ox + x, oy + y, '■', g % 2 ? C.BCYAN : C.BGREEN); }));
    }
  },
  lander(v, t) {
    const w = v.cols, h = v.rows, k = (t % 5) / 5, pad = Math.floor(w * 0.6);
    for (let x = 0; x < w; x++) v.put(x, h - 1, x >= pad - 3 && x <= pad + 3 ? '▀' : (x * 7) % 5 < 2 ? '▲' : '▄', x >= pad - 3 && x <= pad + 3 ? C.BYELLOW : C.GREEN);
    for (let i = 0; i < w / 6; i++) v.put((i * 37) % w, (i * 11) % Math.max(1, h - 2), '·', grey(12));
    const fall = Math.min(1, k / 0.8);
    const x = Math.round(4 + (pad - 4) * (1 - (1 - fall) * (1 - fall))), y = Math.round(fall * fall * (h - 2));
    v.put(x, y, 'A', C.BWHITE);
    if (k < 0.75 && t % 0.2 < 0.12 && y + 1 < h - 1) v.put(x, y + 1, '*', C.BYELLOW);
  },
};

export default {
  title: 'ARCADE', quietKeys: true,
  enter(sys) { this.sel = this.sel || 0; this.since = sys.t; this.rows = []; },
  select(sys, i) {
    if (i === this.sel) return;
    this.sel = i; this.since = sys.t;
    sys.audio.beep(440 + i * 110, 0.035, 0.05);
  },
  open(sys, i) {
    this.sel = i;
    sys.audio.tune([[523, 0.05], [784, 0.05], [1047, 0.08]], 0.07);
    sys.go(GAMES[i].id);
  },
  key(sys, e) {
    if (e.ctrl || e.alt) return false;
    const n = GAMES.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'j') this.select(sys, (this.sel + 1) % n);
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'k') this.select(sys, (this.sel + n - 1) % n);
    else if (e.key === 'Enter' || e.key === ' ') this.open(sys, this.sel);
    else if (e.char >= '1' && e.char <= String(n)) this.open(sys, +e.char - 1);
    else return false;
    return true;
  },
  // hovering selects only when the mouse moves, so a resting mouse leaves the arrows alone
  pointer(sys, e) {
    if (e.type !== 'move' || sys.ptr.touch) return;
    const i = this.rows.findIndex((r) => e.x >= r.x && e.x < r.x + r.w && e.y >= r.y && e.y < r.y + r.h);
    if (i >= 0) this.select(sys, i);
  },
  frame(sys) {
    const s = sys.scr;
    s.clear();
    const v = chrome(sys, 'ARCADE', sys.wide ? [['↑↓', 'SELECT'], ['ENTER', 'PLAY', () => this.open(sys, this.sel)]] : [['ENTER', 'PLAY', () => this.open(sys, this.sel)]]);
    const big = v.rows >= 24;
    let y = 1; // the top row is left to the on-screen display
    if (big) {
      const lines = bigText(sys.font8, 'ARCADE'), x0 = (v.cols - 24) >> 1;
      lines.forEach((line, r) => [...line].forEach((ch, x) => {
        if (ch !== ' ') v.put(x0 + x, 1 + r, ch, SHADE[(Math.floor((x + r) / 4 - sys.t * 4) % 6 + 6) % 6]);
      }));
      y = 6;
    }
    // list: one tall entry per game when there is room
    const stripMin = 5;
    const step = v.rows - y - stripMin >= GAMES.length * 3 ? 3 : v.rows - y - stripMin >= GAMES.length * 2 ? 2 : 1;
    const w = Math.min(v.cols - 2, 46), x = (v.cols - w) >> 1;
    GAMES.forEach((g, i) => {
      const gy = y + i * step, on = i === this.sel;
      sys.hot(x, v.oy + gy, w, Math.min(2, step), () => this.open(sys, i));
      this.rows[i] = { x, y: v.oy + gy, w, h: Math.min(2, step) };
      const n = stored(g.id);
      const right = g.score && n !== null ? 'BEST ' + g.score(n) + ' ' : '';
      const head = (on ? (sys.t % 0.8 < 0.5 ? '▶ ' : '  ') : '  ') + (i + 1) + ' ' + g.title;
      v.text(x, gy, head.padEnd(w - right.length) + right, on ? C.BLACK : C.BGREEN, on ? C.BGREEN : C.BLACK);
      if (step > 1) v.text(x + 4, gy + 1, g.blurb.slice(0, w - 4), on ? C.BWHITE : C.GREY);
    });
    const sy = y + GAMES.length * step + (step > 1 ? 0 : 1), sh = Math.min(9, v.rows - sy);
    if (sh >= 4) {
      const top = sy + ((v.rows - sy - sh) >> 1);
      v.box(x, top, w, sh, C.GREEN, 0);
      const g = GAMES[this.sel];
      v.text(x + 2, top, ' ' + g.title + ' ', C.BLACK, C.GREEN);
      ATTRACT[g.id](v.view(x + 1, top + 1, w - 2, sh - 2), sys.t - this.since);
    }
  },
};
