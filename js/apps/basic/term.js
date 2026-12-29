// The BASIC text screen: its own cells (glyph, colours, link), scrollback and a braille pixel grid.
import { C } from '../../screen.js';

export const INK = C.BGREEN;
const KEEP = 300;
// braille dot bit for (x & 1, y & 3)
const DOT = [0x01, 0x08, 0x02, 0x10, 0x04, 0x20, 0x40, 0x80];

const newRow = (w) => ({ ch: new Uint32Array(w).fill(32), fg: new Uint8Array(w).fill(INK), bg: new Uint8Array(w), link: new Array(w).fill(null) });
const wipe = (r, bg) => { r.ch.fill(32); r.fg.fill(INK); r.bg.fill(bg); r.link.fill(null); return r; };

export class Term {
  constructor(cols, rows) {
    this.cols = cols; this.rows = rows;
    this.lines = Array.from({ length: rows }, () => newRow(cols));
    this.back = [];                // scrolled off the top
    this.x = 0; this.y = 0;
    this.fg = INK; this.bg = 0;
    this.view = 0;                 // lines scrolled back
    this.scrolled = 0;
  }
  resize(cols, rows) {
    if (cols === this.cols && rows === this.rows) return;
    const copy = (r) => {
      const n = newRow(cols), w = Math.min(cols, r.ch.length);
      n.ch.set(r.ch.subarray(0, w)); n.fg.set(r.fg.subarray(0, w)); n.bg.set(r.bg.subarray(0, w));
      for (let i = 0; i < w; i++) n.link[i] = r.link[i];
      return n;
    };
    let lines = this.lines.map(copy);
    this.back = this.back.map(copy);
    while (lines.length > rows) {
      if (lines.length - 1 > this.y) lines.pop();
      else { this.back.push(lines.shift()); this.y--; }
    }
    while (lines.length < rows) lines.push(newRow(cols));
    this.lines = lines; this.cols = cols; this.rows = rows;
    this.x = Math.min(this.x, cols); this.y = Math.max(0, Math.min(this.y, rows - 1));
    this.view = 0;
  }
  scroll() {
    const top = this.lines.shift();
    this.back.push(top);
    const spare = this.back.length > KEEP ? wipe(this.back.shift(), this.bg) : wipe(newRow(this.cols), this.bg);
    this.lines.push(spare);
    this.scrolled++;
  }
  newline() {
    this.x = 0;
    if (this.y >= this.rows - 1) this.scroll(); else this.y++;
  }
  // wrapping waits for the next character, so a full line does not add an empty one
  put(cp, link = null) {
    if (this.x >= this.cols) this.newline();
    const r = this.lines[this.y];
    r.ch[this.x] = cp; r.fg[this.x] = this.fg; r.bg[this.x] = this.bg; r.link[this.x] = link;
    this.x++;
  }
  write(str, link = null) {
    for (let i = 0; i < str.length; i++) {
      const cp = str.codePointAt(i);
      if (cp > 0xffff) i++;
      if (cp === 13 || cp === 10) this.newline();
      else if (cp === 7) continue;
      else this.put(cp < 32 ? 32 : cp, link);
    }
  }
  print(str, fg = this.fg, link = null) {
    const old = this.fg;
    this.fg = fg; this.write(str, link); this.fg = old;
  }
  zone() {
    const next = (Math.floor(this.x / 10) + 1) * 10;
    if (next >= this.cols) this.newline();
    else while (this.x < next) this.put(32);
  }
  tab(col) {
    const to = Math.max(0, Math.min(this.cols - 1, col - 1));
    if (this.x > to) this.newline();
    while (this.x < to) this.put(32);
  }
  cls() {
    for (const r of this.lines) wipe(r, this.bg);
    this.x = 0; this.y = 0; this.view = 0;
  }
  clearAll() { this.back.length = 0; this.fg = INK; this.bg = 0; this.cls(); }
  // 1-based
  locate(row, col) {
    this.y = Math.max(0, Math.min(this.rows - 1, row - 1));
    this.x = Math.max(0, Math.min(this.cols - 1, col - 1));
  }
  // null = default, undefined background = keep
  color(fg, bg) {
    this.fg = fg === null ? INK : fg;
    if (bg !== undefined) this.bg = bg === null ? 0 : bg;
  }
  ensureRoom() { if (this.x >= this.cols) this.newline(); }

  // ----- pixels: 2 x 4 dots per cell -----
  plot(x, y, c) {
    if (x < 0 || y < 0 || x >= this.cols * 2 || y >= this.rows * 4) return;
    const r = this.lines[y >> 2], i = x >> 1, bit = DOT[((y & 3) << 1) | (x & 1)];
    const old = r.ch[i], mask = old >= 0x2800 && old <= 0x28ff ? old & 0xff : 0;
    if (c === 0) {
      if (!mask) return;
      const m = mask & ~bit;
      r.ch[i] = m ? 0x2800 | m : 32;
    } else {
      r.ch[i] = 0x2800 | mask | bit;
      r.fg[i] = c === null ? this.fg : c;
    }
    r.link[i] = null;
  }
  point(x, y) {
    if (x < 0 || y < 0 || x >= this.cols * 2 || y >= this.rows * 4) return 0;
    const ch = this.lines[y >> 2].ch[x >> 1];
    return ch >= 0x2800 && ch <= 0x28ff && ch & DOT[((y & 3) << 1) | (x & 1)] ? 1 : 0;
  }
  line(x0, y0, x1, y1, c) {
    // far off-screen ends are pulled in so a huge line cannot stall the frame
    const lim = (v) => Math.max(-2000, Math.min(2000, v));
    x0 = lim(x0); y0 = lim(y0); x1 = lim(x1); y1 = lim(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let e = dx + dy;
    for (;;) {
      this.plot(x0, y0, c);
      if (x0 === x1 && y0 === y1) return;
      const e2 = 2 * e;
      if (e2 >= dy) { e += dy; x0 += sx; }
      if (e2 <= dx) { e += dx; y0 += sy; }
    }
  }
  circle(cx, cy, radius, c) {
    const r = Math.min(2000, Math.abs(radius));
    let x = r, y = 0, e = 1 - r;
    while (x >= y) {
      this.plot(cx + x, cy + y, c); this.plot(cx + y, cy + x, c); this.plot(cx - y, cy + x, c); this.plot(cx - x, cy + y, c);
      this.plot(cx - x, cy - y, c); this.plot(cx - y, cy - x, c); this.plot(cx + y, cy - x, c); this.plot(cx + x, cy - y, c);
      y++;
      if (e < 0) e += 2 * y + 1; else { x--; e += 2 * (y - x) + 1; }
    }
  }
  // the row shown at screen line y, taking scroll-back into account
  row(y) {
    const i = y - this.view;
    return i >= 0 ? this.lines[i] : this.back[this.back.length + i];
  }
  scrollView(d) { this.view = Math.max(0, Math.min(this.back.length, this.view + d)); }
}
