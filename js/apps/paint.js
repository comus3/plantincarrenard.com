// ASCII paint. The drawing lives in its own buffer; the screen shows a window of it.
import { C, rgb, grey, Screen } from '../screen.js';
import { chrome, button } from '../ui.js';

const BW = 120, BH = 64, N = BW * BH, STORE = 'pc1.paint', UNDOS = 40;
const SPACE = 32, UPPER = 0x2580, LOWER = 0x2584, FULL = 0x2588;
const cp = (ch) => ch.codePointAt(0);

// id, label, shortcut letter (index in the label), key
const TOOLS = [
  ['pen', 'PEN', 0, 'p'], ['shade', 'BLOCK', 0, 'b'], ['half', 'HALF', 0, 'h'], ['erase', 'ERASE', 0, 'e'],
  ['line', 'LINE', 0, 'l'], ['box', 'RECT', 0, 'r'], ['solid', 'SOLID', 1, 'o'], ['fill', 'FILL', 0, 'f'],
  ['text', 'TEXT', 0, 't'], ['pick', 'PICK', 1, 'i'], ['spray', 'SPRAY', 0, 's'], ['spark', 'SPARK', 4, 'k'],
];
const SHAPES = ['line', 'box', 'solid'];
const SIZED = ['shade', 'erase', 'spray', 'spark'];
const SHADES = '░▒▓█';
const SPRAY = [...'.,:\'*+oxO@#%&~^=;'].map(cp);
const TWINKLE = [cp('·'), cp('+'), cp('*'), cp('+'), cp('·')];
const ascii = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');
const PALETTES = [
  ['ASC', ascii],
  ['BOX', '─│┌┐└┘├┤┬┴┼╭╮╯╰╱╲╳═║╔╗╚╝╠╣╦╩╬╒╕╘╛╓╖╙╜╞╡╤╧╪╟╢╥╨╫━┃┏┓┗┛'],
  ['BLK', '░▒▓█▀▄▌▐▖▗▘▝▞▚▙▟▛▜■□▪▫▬▮▁▂▃▅▆▇▉▊▋▍▎▏▔▕'],
  ['SYM', '•·°±×÷«»¤§¶¥£¢©®µ¿¡←↑→↓↔↕○●◘◙☺☻♀♂♠♣♥♦♪♫▲►▼◄◆◇★☆≈≤≥∞√π'],
  ['BRL', '⠁⠂⠄⡀⠉⠒⠤⣀⠃⠆⡄⠇⡆⡇⢸⠘⠰⢠⠋⠙⠚⠓⠛⣤⠶⠿⣶⣿⣷⣯⣟⡿⢿⣻⣽⣾⢕⡪⠪⠕⣉⡷⢾⣏⣹⠢⠔⡠⢄⠑⠊'],
];
const BASE = Array.from({ length: 16 }, (_, i) => i);
const HUES = [
  [5, 0, 0], [5, 1, 0], [5, 2, 0], [5, 3, 0], [5, 4, 0], [5, 5, 0], [4, 5, 0], [2, 5, 0], [0, 5, 0], [0, 5, 2], [0, 5, 4], [0, 4, 5], [0, 2, 5], [0, 0, 5], [2, 0, 5], [4, 0, 5], [5, 0, 4], [5, 0, 2],
  [5, 3, 3], [5, 4, 3], [5, 5, 3], [3, 5, 3], [3, 5, 5], [3, 3, 5], [5, 3, 5], [3, 1, 0], [2, 1, 0], [0, 2, 0], [0, 1, 2], [2, 0, 2],
].map(([r, g, b]) => rgb(r, g, b));
const STRIP = [...HUES, grey(6), grey(17)];

const doc = () => ({ ch: new Uint32Array(N).fill(SPACE), fg: new Uint8Array(N), bg: new Uint8Array(N), sp: new Uint8Array(N) });
const copyInto = (to, from) => { to.ch.set(from.ch); to.fg.set(from.fg); to.bg.set(from.bg); to.sp.set(from.sp); return to; };
const same = (a, b) => { for (let i = 0; i < N; i++) if (a.ch[i] !== b.ch[i] || a.fg[i] !== b.fg[i] || a.bg[i] !== b.bg[i] || a.sp[i] !== b.sp[i]) return false; return true; };
const put = (d, i, ch, fg, bg, sp = 0) => { d.ch[i] = ch; d.fg[i] = fg; d.bg[i] = bg; d.sp[i] = sp; };
const blank = (d, i) => d.ch[i] === SPACE && d.bg[i] === 0;

// integer line, both ends included
function walk(x0, y0, x1, y1, fn) {
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  for (let err = dx + dy, x = x0, y = y0; ;) {
    fn(x, y);
    if (x === x1 && y === y1) return;
    const e = 2 * err;
    if (e >= dy) { err += dy; x += sx; }
    if (e <= dx) { err += dx; y += sy; }
  }
}

// ---------- the picture that is there on a first visit ----------
const ART = [
  '                                      ',
  '   ╔══════════════════╗               ',
  '   ║ ┌──────────────┐ ║               ',
  '   ║ │ > hello_     │ ║      /\\_/\\    ',
  '   ║ │              │ ║     ( o.o )   ',
  '   ║ │ ▂▄▆█▆▄▂▄▆▄▂▄ │ ║      > ^ <    ',
  '   ║ └──────────────┘ ║     /     \\   ',
  '   ╚═══════╤══╤═══▪═▪═╝    (__| |__)~~',
  '       ▄▄▄▄█▄▄█▄▄▄▄                  ',
  '    ┌────────────────┐        ▗▄▖     ',
  '    │▪▪▪▪▪▪▪▪▪▪▪▪▪▪▪▪│───────▐█▌│    ',
  '    │▪▪▪ ▄▄▄▄▄▄ ▪▪▪▪│        ▀▀     ',
  '    └────────────────┘                ',
];
function starter(d) {
  const colour = (x, y, c) => {
    if (x >= 26 && y >= 3 && y <= 7) return c === 'o' ? C.BCYAN : c === '^' ? C.BMAGENTA : rgb(5, 3, 0);
    if (y >= 9 && x >= 30) return grey(18);
    if (y >= 9) return c === '▪' || c === '▄' ? grey(12) : grey(18);
    if (y === 8 || c === '╤') return grey(14);
    if (c === '▪') return C.BRED;
    if (x >= 7 && x <= 18 && y >= 3 && y <= 5) return y === 5 ? C.CYAN : C.BGREEN;
    if ('┌┐└┘─│'.includes(c)) return C.GREEN;
    return rgb(4, 4, 3);
  };
  ART.forEach((row, y) => [...row].forEach((c, x) => { if (c !== ' ') put(d, y * BW + x, cp(c), colour(x, y, c), 0); }));
  for (const [x, y, c, col] of [[1, 0, '*', C.BYELLOW], [27, 1, '+', C.BWHITE], [34, 0, '*', C.BCYAN], [38, 2, '·', C.BYELLOW], [31, 2, '·', C.BWHITE], [24, 0, '·', C.BCYAN]]) put(d, y * BW + x, cp(c), col, 0, 1);
}

export default {
  title: 'PAINT',
  // the phone keyboard is only wanted by the text tool
  get keyboard() { return this.tool === 'text'; },

  enter(sys) {
    this.sys = sys;
    this.tool = 'pen'; this.back = 'pen';
    this.glyph = this.glyph ?? cp('#'); this.fg = this.fg ?? C.BGREEN; this.bg = this.bg ?? C.BLACK;
    this.setting = 'fg'; this.size = this.size ?? 1; this.shade = this.shade ?? 2;
    this.tab = this.tab ?? 0; this.page = 0;
    this.undoStack = []; this.redoStack = [];
    this.stroke = null; this.caret = null; this.anim = null; this.pending = null; this.button = 0; this.acc = 0;
    this.seen = new Uint8Array(N); this.stack = new Int32Array(N);
    this.layout(sys);
    this.d = doc();
    if (!this.load()) { starter(this.d); this.centre(); }
    this.onDown = (e) => { this.button = e.button; };
    window.addEventListener('pointerdown', this.onDown, true);
    // an empty field reports no backspace on some phone keyboards: keep one invisible character in it
    const k = document.getElementById('kbd');
    this.pad = () => { k.value = '\u200b'; };
    if (k && sys.coarse) { k.addEventListener('input', this.pad); k.addEventListener('focus', this.pad); }
  },
  leave() {
    this.end();
    this.store();
    window.removeEventListener('pointerdown', this.onDown, true);
    const k = document.getElementById('kbd');
    if (k) { k.removeEventListener('input', this.pad); k.removeEventListener('focus', this.pad); k.value = ''; }
  },
  resize(sys) { this.end(); this.stopAnim(); this.caret = null; this.layout(sys); this.centre(true); },

  layout(sys) {
    const W = sys.cols, H = sys.rows;
    this.wide = W >= 80;
    if (this.wide) { this.ax = 13; this.ay = 1; this.aw = W - 13; this.ah = H - 8; }
    else {
      this.th = H >= 30 ? 2 : 1;
      const panel = 8 + this.th * 3 + (this.th - 1);
      this.ax = 0; this.ay = 1; this.aw = W; this.ah = Math.max(6, H - 2 - panel);
    }
    this.aw = Math.min(this.aw, BW); this.ah = Math.min(this.ah, BH);
  },

  // ---------- storage ----------
  bounds() {
    let x0 = BW, y0 = BH, x1 = -1, y1 = -1;
    for (let i = 0; i < N; i++) if (!blank(this.d, i)) {
      const x = i % BW, y = (i / BW) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    return x1 < 0 ? null : { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  },
  // put the drawing in the middle of the canvas; onlyIfHidden keeps a picture that is already all visible
  centre(onlyIfHidden = false) {
    const b = this.bounds();
    if (!b || (onlyIfHidden && b.x1 < this.aw && b.y1 < this.ah)) return;
    const dx = Math.max(0, (this.aw - b.w) >> 1) - b.x0, dy = Math.max(0, (this.ah - b.h) >> 1) - b.y0;
    const from = copyInto(doc(), this.d), to = this.d;
    to.ch.fill(SPACE); to.fg.fill(0); to.bg.fill(0); to.sp.fill(0);
    for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) {
      const nx = x + dx, ny = y + dy, i = y * BW + x;
      if (nx < BW && ny < BH) put(to, ny * BW + nx, from.ch[i], from.fg[i], from.bg[i], from.sp[i]);
    }
    this.undoStack.length = 0; this.redoStack.length = 0;
  },
  store() {
    const cells = [], d = this.d;
    for (let i = 0; i < N; i++) if (!blank(d, i)) cells.push([i, d.ch[i], d.fg[i], d.bg[i], d.sp[i]]);
    try { localStorage.setItem(STORE, JSON.stringify({ w: this.aw, h: this.ah, cells })); return true; } catch { return false; }
  },
  load() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE));
      if (!s || !Array.isArray(s.cells)) return false;
      for (const [i, ch, fg, bg, sp] of s.cells) if (i >= 0 && i < N) put(this.d, i, ch, fg, bg, sp);
      if (s.w !== this.aw || s.h !== this.ah) this.centre();
      return true;
    } catch { return false; }
  },

  // ---------- history ----------
  snapshot() {
    this.undoStack.push(copyInto(doc(), this.d));
    if (this.undoStack.length > UNDOS) this.undoStack.shift();
  },
  // drop the last snapshot if nothing changed, else the redo branch is gone
  commit() {
    const last = this.undoStack[this.undoStack.length - 1];
    if (!last) return;
    if (same(last, this.d)) this.undoStack.pop(); else this.redoStack.length = 0;
  },
  undo() {
    this.stopAnim();
    const s = this.undoStack.pop();
    if (!s) return this.sys.showOSD('NOTHING TO UNDO');
    this.redoStack.push(copyInto(doc(), this.d));
    copyInto(this.d, s); this.store();
  },
  redo() {
    this.stopAnim();
    const s = this.redoStack.pop();
    if (!s) return this.sys.showOSD('NOTHING TO REDO');
    this.undoStack.push(copyInto(doc(), this.d));
    copyInto(this.d, s); this.store();
  },
  clear() {
    this.stopAnim(); this.snapshot();
    this.d.ch.fill(SPACE); this.d.fg.fill(0); this.d.bg.fill(0); this.d.sp.fill(0);
    this.commit(); this.store(); this.caret = null;
    if (!this.sys.calm) this.sys.glitch(0.3, 0.2);
  },

  // ---------- painting ----------
  inside(x, y) { return x >= 0 && y >= 0 && x < this.aw && y < this.ah; },
  stamp(x, y, fn) {
    const n = SIZED.includes(this.tool) ? this.size * 2 - 1 : 1, r = n >> 1;
    // cells are tall: the brush is wider than high so that it looks square
    const rx = n === 1 ? 0 : n - 1;
    for (let j = -r; j <= r; j++) for (let i = -rx; i <= rx; i++) if (this.inside(x + i, y + j)) fn((y + j) * BW + x + i);
  },
  dab(x, y, erase) {
    const d = this.d;
    if (erase || this.tool === 'erase') return this.stamp(x, y, (i) => put(d, i, SPACE, 0, 0));
    if (this.tool === 'shade') return this.stamp(x, y, (i) => put(d, i, cp(SHADES[this.shade]), this.fg, this.bg));
    if (this.tool === 'spark') return this.stamp(x, y, (i) => { if (((i % BW) + ((i / BW) | 0) * 3) % (this.size > 1 ? 3 : 1) === 0) put(d, i, this.glyph === SPACE ? cp('*') : this.glyph, this.fg, this.bg, 1); });
    if (this.inside(x, y)) put(d, y * BW + x, this.glyph, this.fg, this.bg);
  },
  // half cells: two square pixels per cell
  pixel(x, py, col) {
    const y = py >> 1;
    if (!this.inside(x, y)) return;
    const d = this.d, i = y * BW + x, ch = d.ch[i], f = d.fg[i], b = d.bg[i];
    let top = ch === UPPER || ch === FULL ? f : b, bot = ch === LOWER || ch === FULL ? f : b;
    if (py & 1) bot = col; else top = col;
    if (top === bot) put(d, i, top ? FULL : SPACE, top, 0);
    else if (!top) put(d, i, LOWER, bot, 0);
    else put(d, i, UPPER, top, bot);
  },
  spray() {
    const s = this.stroke, r = this.size * 2;
    const a = Math.random() * Math.PI * 2, m = Math.random() * r;
    const x = Math.round(s.x + Math.cos(a) * m * 1.6), y = Math.round(s.y + Math.sin(a) * m * 0.8);
    if (this.inside(x, y)) put(this.d, y * BW + x, SPRAY[(Math.random() * SPRAY.length) | 0], this.fg, this.bg);
  },
  shape(x0, y0, x1, y1) {
    const d = this.d, g = this.glyph;
    const at = (x, y, ch) => { if (this.inside(x, y)) put(d, y * BW + x, ch, this.fg, this.bg); };
    if (this.tool === 'line') return walk(x0, y0, x1, y1, (x, y) => at(x, y, g));
    const l = Math.min(x0, x1), r = Math.max(x0, x1), t = Math.min(y0, y1), b = Math.max(y0, y1);
    if (this.tool === 'solid') { for (let y = t; y <= b; y++) for (let x = l; x <= r; x++) at(x, y, g); return; }
    if (t === b) { for (let x = l; x <= r; x++) at(x, t, cp('─')); return; }
    if (l === r) { for (let y = t; y <= b; y++) at(l, y, cp('│')); return; }
    for (let x = l + 1; x < r; x++) { at(x, t, cp('─')); at(x, b, cp('─')); }
    for (let y = t + 1; y < b; y++) { at(l, y, cp('│')); at(r, y, cp('│')); }
    at(l, t, cp('┌')); at(r, t, cp('┐')); at(l, b, cp('└')); at(r, b, cp('┘'));
  },
  flood(x, y) {
    const d = this.d, start = y * BW + x, ch = d.ch[start], fg = d.fg[start], bg = d.bg[start], sp = d.sp[start];
    const match = (i) => d.ch[i] === ch && d.bg[i] === bg && d.sp[i] === sp && (ch === SPACE || d.fg[i] === fg);
    const seen = this.seen, stack = this.stack;
    seen.fill(0);
    let n = 0;
    stack[n++] = start; seen[start] = 1;
    while (n) {
      const i = stack[--n], px = i % BW, py = (i / BW) | 0;
      put(d, i, this.glyph, this.fg, this.bg);
      for (const [a, b] of [[px - 1, py], [px + 1, py], [px, py - 1], [px, py + 1]]) {
        const j = b * BW + a;
        if (this.inside(a, b) && !seen[j] && match(j)) { seen[j] = 1; stack[n++] = j; }
      }
    }
  },
  pickCell(i) {
    const d = this.d;
    if (blank(d, i)) return this.sys.showOSD('EMPTY CELL');
    this.glyph = d.ch[i]; this.fg = d.fg[i]; this.bg = d.bg[i];
    this.setTool(this.back === 'pick' ? 'pen' : this.back);
  },

  // ---------- pointer ----------
  at(e) {
    return { x: Math.floor(e.fx - this.ax), y: Math.floor(e.fy - this.ay), py: Math.floor((e.fy - this.ay) * 2) };
  },
  pointer(sys, e) {
    if (e.type === 'up') {
      this.end();
      const job = this.pending; this.pending = null;
      if (job) this[job]();
      return;
    }
    const p = this.at(e);
    if (e.type === 'down') {
      this.end();
      if (!this.inside(p.x, p.y)) return;
      if (this.anim) { this.stopAnim(); return; }
      const i = p.y * BW + p.x, erase = !sys.ptr.touch && this.button === 2;
      if (this.tool === 'pick') return this.pickCell(i);
      if (this.tool === 'text') { this.caret = { x: p.x, y: p.y, home: p.x }; this.typing = false; return; }
      this.snapshot();
      this.stroke = { x: p.x, y: p.y, py: p.py, x0: p.x, y0: p.y, erase };
      if (this.tool === 'fill' && !erase) { this.flood(p.x, p.y); this.end(); }
      else if (SHAPES.includes(this.tool) && !erase) this.shape(p.x, p.y, p.x, p.y);
      else if (this.tool === 'half') this.pixel(p.x, p.py, erase ? 0 : this.fg);
      else if (this.tool === 'spray' && !erase) for (let k = 0; k < 4 * this.size; k++) this.spray();
      else this.dab(p.x, p.y, erase);
      return;
    }
    const s = this.stroke;
    if (!s) return;
    // keep the stroke on the canvas
    const x = Math.max(0, Math.min(this.aw - 1, p.x)), y = Math.max(0, Math.min(this.ah - 1, p.y));
    const py = Math.max(0, Math.min(this.ah * 2 - 1, p.py));
    if (SHAPES.includes(this.tool) && !s.erase) {
      if (x === s.x && y === s.y) return;
      copyInto(this.d, this.undoStack[this.undoStack.length - 1]);
      this.shape(s.x0, s.y0, x, y);
    } else if (this.tool === 'half') walk(s.x, s.py, x, py, (a, b) => this.pixel(a, b, s.erase ? 0 : this.fg));
    else if (this.tool !== 'spray' || s.erase) walk(s.x, s.y, x, y, (a, b) => this.dab(a, b, s.erase));
    s.x = x; s.y = y; s.py = py;
  },
  end() {
    if (!this.stroke) return;
    this.stroke = null;
    this.commit();
    this.store();
  },

  // ---------- export ----------
  asText() {
    const d = this.d, rows = [];
    for (let y = 0; y < this.ah; y++) {
      let l = '';
      for (let x = 0; x < this.aw; x++) {
        const i = y * BW + x;
        l += String.fromCodePoint(d.ch[i] === SPACE && d.bg[i] ? FULL : d.ch[i]);
      }
      rows.push(l.trimEnd());
    }
    while (rows.length && !rows[rows.length - 1]) rows.pop();
    while (rows.length && !rows[0]) rows.shift();
    const indent = Math.min(...rows.filter(Boolean).map((r) => r.length - r.trimStart().length));
    return rows.map((r) => r.slice(indent)).join('\n');
  },
  async copy() {
    const t = this.asText(), sys = this.sys;
    if (!t) return sys.showOSD('NOTHING TO COPY');
    try { await navigator.clipboard.writeText(t); sys.showOSD('COPIED'); } catch { sys.showOSD('CLIPBOARD REFUSED'); }
  },
  // the canvas rasterized by the machine's own framebuffer, without pointer or messages
  picture() {
    const s = new Screen(this.sys.font), d = this.d;
    s.resize(this.aw, this.ah);
    for (let y = 0; y < this.ah; y++) for (let x = 0; x < this.aw; x++) { const i = y * BW + x; s.put(x, y, d.ch[i], d.fg[i], d.bg[i]); }
    s.render(false);
    const c = document.createElement('canvas'), big = document.createElement('canvas');
    c.width = s.width; c.height = s.height;
    c.getContext('2d').putImageData(new ImageData(s.pixels, s.width, s.height), 0, 0);
    big.width = s.width * 2; big.height = s.height * 2;
    const g = big.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(c, 0, 0, big.width, big.height);
    return big;
  },
  save() {
    const sys = this.sys, kept = this.store();
    this.picture().toBlob((blob) => {
      if (!blob) return sys.showOSD('PNG FAILED');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'pc1-drawing.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      sys.showOSD(kept ? 'SAVED' : 'PNG ONLY');
    }, 'image/png');
  },

  // ---------- animation ----------
  animate(kind) {
    this.end(); this.caret = null;
    if (this.anim && this.anim.kind === kind) return this.stopAnim();
    const sim = copyInto(doc(), this.d);
    this.anim = { kind, sim, next: copyInto(doc(), this.d), t: 0, gen: 0, rest: 0, age: new Uint8Array(N), floor: new Int16Array(this.aw), wait: new Float32Array(this.aw), drops: [] };
    if (kind === 'drip') for (let x = 0; x < this.aw; x++) { this.anim.floor[x] = this.ah; this.anim.wait[x] = Math.random() * 1.6; }
  },
  stopAnim() { this.anim = null; },
  restartAnim() { const k = this.anim.kind; this.anim = null; this.animate(k); },
  life() {
    const a = this.anim, W = this.aw, H = this.ah, from = a.sim, to = a.next;
    let alive = 0, changed = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * BW + x;
      let n = 0, parent = -1;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const j = ((y + dy + H) % H) * BW + ((x + dx + W) % W);
        if (!blank(from, j)) { n++; if (Math.random() * n < 1) parent = j; }
      }
      const was = !blank(from, i), is = was ? n === 2 || n === 3 : n === 3;
      if (is) {
        const s = was ? i : parent;
        put(to, i, from.ch[s], from.fg[s], from.bg[s], from.sp[s]); a.age[i] = 0; alive++;
      } else {
        put(to, i, SPACE, 0, 0);
        if (was) a.age[i] = 4; else if (a.age[i]) a.age[i]--;
      }
      if (was !== is) changed++;
    }
    a.sim = to; a.next = from; a.gen++;
    if (!alive || !changed || a.gen > 240) a.rest = 2;
  },
  drip(dt) {
    const a = this.anim, d = a.sim, H = this.ah;
    for (let x = 0; x < this.aw; x++) {
      if ((a.wait[x] -= dt) > 0) continue;
      a.wait[x] = 0.12 + Math.random() * 0.7;
      for (let y = a.floor[x] - 1; y >= 0; y--) {
        const i = y * BW + x;
        if (blank(d, i)) continue;
        if (y === a.floor[x] - 1) { a.floor[x]--; continue; }
        a.drops.push({ x, y, v: 0, ch: d.ch[i], fg: d.fg[i], bg: d.bg[i], sp: d.sp[i] });
        put(d, i, SPACE, 0, 0);
        break;
      }
    }
    for (let k = 0; k < a.drops.length; k++) {
      const q = a.drops[k];
      q.v += 30 * dt; q.y += q.v * dt;
      const land = a.floor[q.x] - 1;
      if (q.y < land) continue;
      if (land >= 0) { put(d, land * BW + q.x, q.ch, q.fg, q.bg, q.sp); a.floor[q.x]--; }
      a.drops.splice(k--, 1);
    }
    if (!a.drops.length) {
      for (let x = 0; x < this.aw; x++) for (let y = a.floor[x] - 1; y >= 0; y--) if (!blank(d, y * BW + x)) return;
      a.rest = 2.5;
    }
  },
  step(sys, dt) {
    const s = this.stroke;
    if (s && this.tool === 'spray' && !s.erase) {
      this.acc += dt * 30 * this.size;
      while (this.acc >= 1) { this.spray(); this.acc -= 1; }
    }
    const a = this.anim;
    if (!a) return;
    if (a.rest > 0) { if ((a.rest -= dt) <= 0) this.restartAnim(); return; }
    if (a.kind === 'drip') this.drip(dt);
    else if ((a.t += dt) > 0.16) { a.t = 0; this.life(); }
  },

  // ---------- keys ----------
  setTool(id) {
    this.end();
    if (id === 'pick' && this.tool !== 'pick') this.back = this.tool;
    this.tool = id; this.caret = null;
    if (id !== 'text') document.getElementById('kbd')?.blur();
  },
  choose(ch) {
    this.glyph = ch;
    if (['erase', 'pick', 'half', 'shade', 'box'].includes(this.tool)) this.setTool('pen');
  },
  write(e) {
    const c = this.caret;
    if (e.key === 'Escape') { this.caret = null; document.getElementById('kbd')?.blur(); return true; }
    if (e.key === 'Enter') { c.x = c.home; c.y = Math.min(this.ah - 1, c.y + 1); return true; }
    const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (moves) { c.x = Math.max(0, Math.min(this.aw - 1, c.x + moves[0])); c.y = Math.max(0, Math.min(this.ah - 1, c.y + moves[1])); this.typing = false; return true; }
    const erase = e.key === 'Backspace';
    const ch = e.char || (e.key.length === 1 ? e.key : '');
    if (!erase && (!ch || ch === '\u200b')) return false;
    // one undo step per run of typing
    if (!this.typing) { this.snapshot(); this.redoStack.length = 0; this.typing = true; }
    if (erase) {
      if (c.x > 0) c.x--;
      put(this.d, c.y * BW + c.x, SPACE, 0, 0);
    } else {
      put(this.d, c.y * BW + c.x, ch.codePointAt(0), this.fg, this.bg);
      if (c.x < this.aw - 1) c.x++;
    }
    this.store();
    return true;
  },
  key(sys, e) {
    if (e.ctrl && e.key.toLowerCase() === 'u') { this.undo(); return true; }
    if (e.ctrl || e.alt) return false;
    if (this.caret && this.tool === 'text') return this.write(e);
    const tool = TOOLS.find((t) => t[3] === e.key.toLowerCase() && e.key !== 'U');
    if (tool) { this.setTool(tool[0]); return true; }
    switch (e.key) {
      case 'u': this.undo(); break;
      case 'U': case 'y': this.redo(); break;
      case 'x': [this.fg, this.bg] = [this.bg, this.fg]; break;
      case '[': this.size = Math.max(1, this.size - 1); break;
      case ']': this.size = Math.min(3, this.size + 1); break;
      case '1': case '2': case '3': case '4': this.shade = +e.key - 1; this.setTool('shade'); break;
      case 'c': this.copy(); break;
      case 'w': this.save(); break;
      case 'g': this.animate('life'); break;
      case 'd': this.animate('drip'); break;
      case 'n': this.clear(); break;
      default: return false;
    }
    return true;
  },

  // ---------- drawing ----------
  canvas(sys) {
    const s = sys.scr, a = this.anim, d = a ? a.sim : this.d, t = sys.t;
    for (let y = 0; y < this.ah; y++) for (let x = 0; x < this.aw; x++) {
      const i = y * BW + x;
      let ch = d.ch[i], fg = d.fg[i];
      if (d.sp[i] && !sys.calm) {
        const h = (i * 7919) % 997, k = (t * 4 + h * 0.13) % 11;
        if (k < 5) { ch = TWINKLE[k | 0]; fg = k >= 2 && k < 3 ? C.BWHITE : d.fg[i]; }
      }
      if (a && a.kind === 'life' && a.age[i] && blank(d, i)) { ch = cp('·'); fg = grey(3 + a.age[i] * 2); }
      s.put(this.ax + x, this.ay + y, ch, fg, d.bg[i]);
    }
    if (a && a.kind === 'drip') for (const q of a.drops) s.put(this.ax + q.x, this.ay + (q.y | 0), q.ch, q.fg, q.bg);
    const c = this.caret;
    if (c && t % 0.8 < 0.5) s.invert(this.ax + c.x, this.ay + c.y, 1, 1);
  },
  toolButton(sys, x, y, w, h, t) {
    const [id, label, hi] = t, on = this.tool === id;
    const hover = sys.hot(x, y, w, h, () => this.setTool(id));
    const bg = on ? C.BGREEN : hover ? C.BWHITE : rgb(0, 1, 0), fg = on || hover ? C.BLACK : C.BGREEN;
    sys.scr.fill(x, y, w, 1, ' ', fg, bg); // h is the tap target; one row is drawn
    const tx = x + ((w - label.length) >> 1), ty = y;
    sys.scr.text(tx, ty, label, fg, bg);
    if (this.wide) sys.scr.put(tx + hi, ty, label[hi], on || hover ? C.RED : C.BYELLOW, bg);
  },
  actions() {
    const anim = (k, label) => [this.anim?.kind === k ? 'STOP' : label, () => this.animate(k), this.anim?.kind === k];
    // copy and save run when the finger lifts: browsers only allow them then
    return [
      ['UNDO', () => this.undo()], ['REDO', () => this.redo()], [this.wide ? 'CLEAR' : 'WIPE', () => this.clear()],
      ['COPY', () => { this.pending = 'copy'; }], ['SAVE', () => { this.pending = 'save'; }], anim('life', 'LIFE'), anim('drip', 'DRIP'),
    ];
  },
  actionButton(sys, x, y, w, h, [label, fn, on]) {
    const hover = sys.hot(x, y, w, h, fn);
    const bg = on ? C.BYELLOW : hover ? C.BWHITE : grey(4), fg = on || hover ? C.BLACK : C.BWHITE;
    sys.scr.fill(x, y + h - 1, w, 1, ' ', fg, bg);
    sys.scr.text(x + ((w - label.length) >> 1), y + h - 1, label, fg, bg);
  },
  swatches(sys, x, y, colors, perRow, w, h) {
    const s = sys.scr;
    colors.forEach((c, i) => {
      const px = x + (i % perRow) * w, py = y + ((i / perRow) | 0) * h;
      sys.hot(px, py, w, h, () => {
        const bg = this.setting === 'bg' || (!sys.ptr.touch && this.button === 2);
        if (bg) this.bg = c; else this.fg = c;
      });
      s.fill(px, py, w, h, ' ', 7, c);
      const dark = c === C.BLACK;
      if (c === this.fg) s.put(px, py, '•', dark ? C.BWHITE : C.BLACK, c);
      if (c === this.bg) s.put(px + w - 1, py + h - 1, '○', dark ? C.BWHITE : C.BLACK, c);
      else if (dark && c !== this.fg) s.put(px, py, '·', grey(8), c);
    });
  },
  tabs(sys, x, y) {
    PALETTES.forEach(([name, set], i) => {
      const on = i === this.tab, pages = Math.ceil([...set].length / this.perPage);
      const label = on && pages > 1 ? `${name} ${this.page + 1}/${pages}` : name;
      x = button(sys, x, y, label, () => { if (on) this.page = (this.page + 1) % pages; else { this.tab = i; this.page = 0; } }, on ? C.BLACK : C.BGREEN, on ? C.BGREEN : 0) + (this.wide ? 1 : 0);
    });
  },
  glyphs(sys, x, y, perRow, rows) {
    this.perPage = perRow * rows;
    const set = [...PALETTES[this.tab][1]];
    if (this.page * this.perPage >= set.length) this.page = 0;
    for (let k = 0; k < this.perPage; k++) {
      const ch = set[this.page * this.perPage + k];
      if (ch === undefined) break;
      const px = x + (k % perRow) * 2, py = y + ((k / perRow) | 0), code = cp(ch);
      const hover = sys.hot(px, py, 2, 1, () => this.choose(code)), on = code === this.glyph;
      sys.scr.put(px, py, ch === ' ' ? '_' : ch, on ? C.BLACK : hover ? C.BWHITE : ch === ' ' ? grey(9) : C.BGREEN, on ? C.BYELLOW : hover ? grey(6) : 0);
    }
  },
  options(sys, x, y) {
    const s = sys.scr;
    const chip = (px, label, on, fn) => button(sys, px, y, label, fn, on ? C.BLACK : C.BGREEN, on ? C.BGREEN : rgb(0, 1, 0));
    for (let n = 1; n <= 3; n++) x = chip(x, String(n), this.size === n, () => { this.size = n; });
    return x;
  },
  shades(sys, x, y) {
    [...SHADES].forEach((g, i) => {
      const on = this.shade === i && this.tool === 'shade';
      x = button(sys, x, y, g, () => { this.shade = i; this.setTool('shade'); }, on ? C.BYELLOW : C.BGREEN, on ? grey(8) : rgb(0, 1, 0));
    });
    return x;
  },
  ink(sys, x, y, which) {
    const s = sys.scr, on = this.setting === which, col = this[which];
    sys.hot(x, y, 5, 1, () => { this.setting = which; });
    s.text(x, y, which.toUpperCase(), on ? C.BLACK : C.BGREEN, on ? C.BGREEN : 0);
    s.text(x + 2, y, col ? '██' : '░░', col || grey(7), 0);
  },

  frame(sys, dt) {
    this.sys = sys;
    this.step(sys, dt);
    const s = sys.scr, W = s.cols, H = s.rows;
    s.clear();
    const typing = this.caret && this.tool === 'text';
    chrome(sys, 'PAINT', typing ? [['ENTER', 'NEW LINE']] : this.wide ? [
      ['U', 'UNDO', () => this.undo()], ['⇧U', 'REDO', () => this.redo()], ['X', 'SWAP', () => { [this.fg, this.bg] = [this.bg, this.fg]; }],
      ['C', 'COPY', () => this.copy()], ['W', 'SAVE', () => this.save()], ['G', 'LIFE', () => this.animate('life')], ['D', 'DRIP', () => this.animate('drip')],
    ] : []);
    this.canvas(sys);
    const acts = this.actions();
    if (this.wide) {
      for (let y = 1; y < 1 + this.ah; y++) s.put(12, y, '│', C.GREEN);
      TOOLS.forEach((t, i) => this.toolButton(sys, (i % 2) * 6, 1 + (i >> 1), 6, 1, t));
      const roomy = this.ah >= 18;
      let y = roomy ? 8 : 7;
      s.text(0, y, 'SIZ', grey(12)); this.options(sys, 3, y);
      y++;
      this.shades(sys, 0, y);
      y += roomy ? 2 : 1;
      acts.forEach((a, i) => this.actionButton(sys, (i % 2) * 6, y + (i >> 1), 6, 1, a));
      y += 5;
      if (this.ah >= 20) {
        this.ink(sys, 0, y, 'fg'); this.ink(sys, 6, y, 'bg');
        s.fill(2, y + 2, 8, Math.min(3, this.ah - y - 1), this.glyph, this.fg, this.bg);
      }
      const py = H - 7;
      s.hline(0, py, W, '─', C.GREEN);
      s.put(12, py, '┴', C.GREEN);
      this.glyphs(sys, 1, py + 1, 24, 4);
      this.tabs(sys, 1, H - 2);
      this.swatches(sys, 50, py + 1, BASE.slice(0, 8), 8, 3, 1);
      this.swatches(sys, 50, py + 2, BASE.slice(8), 8, 3, 1);
      this.swatches(sys, 50, py + 3, STRIP.slice(0, 30), 30, 1, 1);
      this.ink(sys, 50, py + 5, 'fg'); this.ink(sys, 57, py + 5, 'bg');
      s.text(64, py + 5, 'GLYPH', grey(12));
      s.put(70, py + 5, this.glyph, this.fg, this.bg);
    } else {
      const th = this.th;
      let y = this.ay + this.ah;
      s.hline(0, y, W, '─', C.GREEN);
      y++;
      TOOLS.forEach((t, i) => {
        const k = i % 6, x = Math.round(k * W / 6);
        this.toolButton(sys, x, y + ((i / 6) | 0) * th, Math.round((k + 1) * W / 6) - x - (k < 5 ? 1 : 0), th, t);
      });
      y += th * 2;
      let x = this.options(sys, 0, y) + 1;
      this.shades(sys, x, y);
      this.ink(sys, 26, y, 'fg'); this.ink(sys, 32, y, 'bg');
      y++;
      acts.forEach((a, i) => {
        const bx = Math.round(i * W / 7);
        // on tall screens the tap target starts in the empty row above the label
        this.actionButton(sys, bx, y, Math.round((i + 1) * W / 7) - bx - (i < 6 ? 1 : 0), th, a);
      });
      y += th + th - 1;
      this.perPage = 40;
      this.tabs(sys, 0, y);
      this.glyphs(sys, 0, y + 1, 20, 2);
      y += 3;
      this.swatches(sys, 0, y, BASE, 8, 5, 1);
      this.swatches(sys, 0, y + 2, STRIP, 32, 1, 1);
    }
    if (this.anim && sys.t % 1.2 < 0.8) s.text(this.ax + 1, this.ay, this.anim.kind === 'life' ? ` LIFE ${this.anim.gen} ` : ' DRIP ', C.BLACK, C.BYELLOW);
  },
};
