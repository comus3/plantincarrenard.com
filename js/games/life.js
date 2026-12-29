// Conway's game of life: draw, stamp, step, run. The world extends past the
// screen so that gliders leave instead of coming back.
import { C, rgb, grey } from '../screen.js';
import { chrome, button } from '../ui.js';
import { Pix, clamp, toArcade, escBar, sfx } from './common.js';

const M = 14; // hidden margin around the visible field
const SPEEDS = [2, 5, 10, 20, 40];
const AGE = [C.BWHITE, rgb(3, 5, 3), rgb(1, 5, 1), rgb(0, 5, 1), rgb(0, 4, 2), rgb(0, 3, 2)];
const rows = (s) => s.split(' ');
const PATTERNS = {
  GLIDER: rows('.O. ..O OOO'),
  PULSAR: rows('..OOO...OOO.. ............. O....O.O....O O....O.O....O O....O.O....O ..OOO...OOO.. ............. ..OOO...OOO.. O....O.O....O O....O.O....O O....O.O....O ............. ..OOO...OOO..'),
  GUN: rows('........................O........... ......................O.O........... ............OO......OO............OO ...........O...O....OO............OO OO........O.....O...OO.............. OO........O...O.OO....O.O........... ..........O.....O.......O........... ...........O...O.................... ............OO......................'),
  SHIP: rows('.O..O O.... O...O OOOO.'),
  SEED: rows('.OO OO. .O.'),
};
const NAMES = Object.keys(PATTERNS);

export default {
  title: 'LIFE', quietKeys: true,
  enter(sys) {
    this.cells = null; this.tool = null; this.running = true; this.speed = 2; this.gen = 0; this.acc = 0;
    this.pen = null; this.cursor = null; this.hover = null;
    this.layout(sys);
    this.stamp(this.W >= 38 ? 'GUN' : 'PULSAR', this.W >> 1, this.H >= 40 ? Math.floor(this.H * 0.3) : this.H >> 1);
    if (this.H >= 40) this.stamp('PULSAR', this.W >> 1, Math.floor(this.H * 0.72));
  },
  leave() { this.pen = null; },
  buttons(sys) {
    return [
      [this.running ? 'PAUSE' : ' RUN ', () => this.toggle(sys), C.BYELLOW],
      ['STEP', () => this.one(sys)],
      ['CLEAR', () => this.clear(sys)],
      ['RAND', () => this.random(sys)],
      ['-', () => this.faster(sys, -1)],
      ['+', () => this.faster(sys, 1)],
      ['PEN', () => this.pick(sys, null), null, this.tool === null],
      ...NAMES.map((n) => [n, () => this.pick(sys, n), null, this.tool === n]),
    ];
  },
  // button positions, wrapped to the width
  flow(sys) {
    const out = [];
    let x = 0, y = 0;
    for (const b of this.buttons(sys)) {
      const w = b[0].length + 2;
      if (x + w > sys.cols) { x = 0; y++; }
      out.push([x, y, b]);
      x += w + (b[0] === '-' ? 0 : 1);
    }
    return { list: out, rows: y + 1 };
  },
  layout(sys) {
    this.running = !!this.running;
    this.toolRows = this.flow(sys).rows;
    const W = sys.cols, H = (sys.rows - 3 - this.toolRows) * 2;
    const next = new Uint8Array((W + M * 2) * (H + M * 2));
    // keep the drawing, centred
    if (this.cells) {
      const dx = (W - this.W) >> 1, dy = (H - this.H) >> 1;
      for (let y = -M; y < this.H + M; y++) for (let x = -M; x < this.W + M; x++) {
        const v = this.cells[(y + M) * (this.W + M * 2) + x + M], a = x + dx, b = y + dy;
        if (v && a >= -M && b >= -M && a < W + M && b < H + M) next[(b + M) * (W + M * 2) + a + M] = v;
      }
    }
    this.W = W; this.H = H; this.cells = next; this.back = new Uint8Array(next.length);
    this.pix = new Pix(W, H);
    this.cursor = null; this.hover = null;
  },
  resize(sys) { this.layout(sys); },
  // 0 dead, n = alive for n generations
  set(x, y, v) { if (x >= -M && y >= -M && x < this.W + M && y < this.H + M) this.cells[(y + M) * (this.W + M * 2) + x + M] = v; },
  get(x, y) { return x >= -M && y >= -M && x < this.W + M && y < this.H + M ? this.cells[(y + M) * (this.W + M * 2) + x + M] : 0; },
  stamp(name, cx, cy) {
    const p = PATTERNS[name];
    const x0 = clamp(cx - (p[0].length >> 1), 0, Math.max(0, this.W - p[0].length)), y0 = clamp(cy - (p.length >> 1), 0, Math.max(0, this.H - p.length));
    for (let y = -1; y <= p.length; y++) for (let x = -1; x <= p[0].length; x++) this.set(x0 + x, y0 + y, p[y] && p[y][x] === 'O' ? 1 : 0);
  },
  step() {
    const w = this.W + M * 2, h = this.H + M * 2, a = this.cells, b = this.back;
    b.fill(0);
    // the outer ring stays empty: whatever reaches it is gone
    for (let y = 4; y < h - 4; y++) for (let x = 4; x < w - 4; x++) {
      const i = y * w + x;
      const n = !!a[i - w - 1] + !!a[i - w] + !!a[i - w + 1] + !!a[i - 1] + !!a[i + 1] + !!a[i + w - 1] + !!a[i + w] + !!a[i + w + 1];
      if (n === 3 || (n === 2 && a[i])) b[i] = Math.min(250, a[i] + 1);
    }
    this.cells = b; this.back = a; this.gen++;
  },
  toggle(sys) { this.running = !this.running; this.acc = 0; sfx.blip(sys, this.running ? 880 : 440); },
  one(sys) { this.running = false; this.step(); sfx.blip(sys, 660, 0.03); },
  clear(sys) { this.cells.fill(0); this.gen = 0; this.running = false; sfx.blip(sys, 180, 0.12); },
  random(sys) {
    this.cells.fill(0); this.gen = 0;
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) if (Math.random() < 0.28) this.set(x, y, 1);
    this.running = true; sfx.good(sys);
  },
  faster(sys, d) {
    this.speed = clamp(this.speed + d, 0, SPEEDS.length - 1);
    sys.showOSD(SPEEDS[this.speed] + ' GEN/S'); sfx.blip(sys, 300 + this.speed * 150, 0.04);
  },
  pick(sys, name) { this.tool = name; sfx.blip(sys, 700, 0.03); },
  key(sys, e) {
    if (e.ctrl || e.alt) return false;
    if (e.key === 'Escape') { toArcade(sys); return true; }
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
    if (move) {
      const c = this.cursor || { x: this.W >> 1, y: this.H >> 1 };
      this.cursor = { x: (c.x + move[0] + this.W) % this.W, y: (c.y + move[1] + this.H) % this.H };
      this.hover = null;
    } else if (k === ' ' || k === 'p') this.toggle(sys);
    else if (k === 'n' || k === '.') this.one(sys);
    else if (k === 'c') this.clear(sys);
    else if (k === 'r') this.random(sys);
    else if (k === '-') this.faster(sys, -1);
    else if (k === '+' || k === '=') this.faster(sys, 1);
    else if (k === 'd') this.pick(sys, null);
    else if (k === 'Enter') {
      const c = this.cursor || (this.cursor = { x: this.W >> 1, y: this.H >> 1 });
      if (this.tool) this.stamp(this.tool, c.x, c.y); else this.set(c.x, c.y, this.get(c.x, c.y) ? 0 : 1);
      sfx.blip(sys, 520, 0.03);
    } else if (k >= '1' && k <= String(NAMES.length)) {
      // a digit stamps at once, under the mouse or the cursor
      const at = this.hover || this.cursor || { x: this.W >> 1, y: this.H >> 1 };
      this.tool = NAMES[+k - 1];
      this.stamp(this.tool, at.x, at.y);
      sfx.good(sys);
    } else return false;
    return true;
  },
  // field pixel under the pointer; the field starts on screen row 2
  at(e) {
    const x = Math.floor(e.fx), y = Math.floor((e.fy - 2) * 2);
    return x >= 0 && y >= 0 && x < this.W && y < this.H ? { x, y } : null;
  },
  line(a, b, v) {
    const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y), 1);
    for (let i = 0; i <= n; i++) this.set(Math.round(a.x + (b.x - a.x) * i / n), Math.round(a.y + (b.y - a.y) * i / n), v);
  },
  pointer(sys, e) {
    const p = this.at(e);
    if (e.type === 'up') { this.pen = null; if (sys.ptr.touch) this.hover = null; return; }
    this.hover = p;
    if (p) this.cursor = null;
    if (e.type === 'down') {
      if (!p) return;
      if (this.tool) { this.stamp(this.tool, p.x, p.y); sfx.good(sys); return; }
      this.pen = { last: p, v: this.get(p.x, p.y) ? 0 : 1 };
      this.set(p.x, p.y, this.pen.v);
      sfx.blip(sys, 520, 0.02);
    } else if (this.pen && sys.ptr.down && p) {
      this.line(this.pen.last, p, this.pen.v);
      this.pen.last = p;
    }
  },
  frame(sys, dt) {
    if (this.running && !this.pen) {
      this.acc += dt * SPEEDS[this.speed];
      for (let i = 0; i < 4 && this.acc >= 1; i++) { this.acc -= 1; this.step(); }
      this.acc = Math.min(this.acc, 1);
    }
    const s = sys.scr;
    s.clear();
    const v = chrome(sys, 'LIFE', [['SPACE', this.running ? 'PAUSE' : 'RUN', () => this.toggle(sys)], ['C', 'CLEAR', () => this.clear(sys)]]);
    escBar(sys);
    const p = this.pix;
    p.clear();
    let pop = 0;
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) {
      const c = this.get(x, y);
      if (c) { pop++; p.set(x, y, AGE[Math.min(AGE.length - 1, c - 1)]); }
      else if (x % 8 === 4 && y % 8 === 4) p.set(x, y, grey(2));
    }
    // ghost of the stamp, or the cursor
    const at = this.hover || this.cursor;
    if (at && this.tool) {
      const pat = PATTERNS[this.tool];
      const x0 = clamp(at.x - (pat[0].length >> 1), 0, Math.max(0, this.W - pat[0].length)), y0 = clamp(at.y - (pat.length >> 1), 0, Math.max(0, this.H - pat.length));
      pat.forEach((line, y) => [...line].forEach((ch, x) => { if (ch === 'O') p.set(x0 + x, y0 + y, C.YELLOW); }));
    } else if (at && this.cursor) p.set(at.x, at.y, sys.t % 0.4 < 0.25 ? C.BYELLOW : C.RED);
    p.flush(v, 0, 1);
    v.text(1, 0, 'GEN ' + this.gen, C.BGREEN);
    v.text(12, 0, 'POP ' + pop, C.GREEN);
    v.text(22, 0, SPEEDS[this.speed] + '/S', C.GREY);
    if (v.cols >= 40) v.text(28, 0, this.tool || '', C.BYELLOW);
    const top = sys.rows - 1 - this.toolRows;
    for (const [x, y, [label, fn, color, on]] of this.flow(sys).list) {
      button(sys, x, top + y, label, fn, C.BLACK, on ? C.BYELLOW : color || C.GREEN);
    }
  },
};
