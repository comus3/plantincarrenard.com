// Test card for PC-1 TV: bars, grey steps, a braille circle, wedges and a real clock.
import { rgb, grey, bigText } from '../screen.js';

const BARS = [15, rgb(5, 5, 0), rgb(0, 5, 5), rgb(0, 5, 0), rgb(5, 0, 5), rgb(5, 0, 0), rgb(0, 0, 5), grey(2)];
const DOTS = [[0x01, 0x08], [0x02, 0x10], [0x04, 0x20], [0x40, 0x80]];
const pad = (n) => String(n).padStart(2, '0');

export default {
  id: 'testcard', title: 'TEST CARD',
  init(v) {
    this.W = v.cols; this.H = v.rows;
    this.dots = new Uint8Array(v.cols * v.rows);
    this.col = new Uint8Array(v.cols * v.rows);
    this.was = false;
  },

  pointer(e, sys) { if (e.type === 'down') sys.degauss && sys.degauss(); },

  // plot one braille dot; x in half cells, y in quarter cells
  dot(x, y, c) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.W * 2 || y >= this.H * 4) return;
    const k = (y >> 2) * this.W + (x >> 1);
    this.dots[k] |= DOTS[y & 3][x & 1];
    this.col[k] = c;
  },

  // radius in cell widths; braille dots are square on this screen
  ring(cx, cy, r, c, from = 0, to = 1) {
    const n = Math.ceil(r * 16 * (to - from)) + 1;
    for (let i = 0; i <= n; i++) {
      const a = (from + (to - from) * i / n) * Math.PI * 2 - Math.PI / 2;
      this.dot(cx * 2 + Math.cos(a) * r * 2 - 0.5, cy * 4 + Math.sin(a) * r * 2 - 0.5, c);
    }
  },

  line(x0, y0, x1, y1, c) {
    const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) + 1;
    for (let i = 0; i <= n; i++) this.dot(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, c);
  },

  flush(v) {
    for (let k = 0; k < this.dots.length; k++) {
      if (!this.dots[k]) continue;
      const x = k % this.W, y = (k / this.W) | 0;
      v.put(x, y, 0x2800 + this.dots[k], this.col[k], this.bg[k]);
    }
    this.dots.fill(0);
  },

  // put a cell and remember its background for the braille layer
  set(v, x, y, ch, fg, bg) {
    if (x < 0 || y < 0 || x >= this.W || y >= this.H) return;
    this.bg[y * this.W + x] = bg;
    v.put(x, y, ch, fg, bg);
  },

  write(v, y, str, fg, bg, cx = this.W / 2) {
    let x = Math.round(cx - str.length / 2);
    for (const ch of str) this.set(v, x++, y, ch, fg, bg);
  },

  frame(v, t, dt, ptr, sys) {
    if (v.cols !== this.W || v.rows !== this.H) this.init(v);
    if (!this.bg || this.bg.length !== v.cols * v.rows) this.bg = new Uint8Array(v.cols * v.rows);
    const { W, H } = this;
    const now = new Date(), sec = now.getSeconds() + now.getMilliseconds() / 1000;
    const clock = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

    // backdrop grid, centred so both sides match
    const gx = 6, gy = 3, ox = ((W - 1) >> 1) % gx, oy = ((H - 1) >> 1) % gy;
    const back = grey(5), wire = grey(14);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const h = (y - oy + gy) % gy === 0, vl = (x - ox + gx) % gx === 0;
      this.set(v, x, y, h && vl ? '┼' : h ? '─' : vl ? '│' : ' ', wire, back);
    }
    // border of alternating blocks
    for (let x = 0; x < W; x++) {
      const c = ((x / 3) | 0) % 2 ? 15 : 0;
      this.set(v, x, 0, ' ', 0, c); this.set(v, x, H - 1, ' ', 0, c);
    }
    for (let y = 0; y < H; y++) {
      const c = ((y / 2) | 0) % 2 ? 15 : 0;
      this.set(v, 0, y, ' ', 0, c); this.set(v, W - 1, y, ' ', 0, c);
    }

    const cx = W / 2, cy = H / 2;
    const R = Math.max(5, Math.min(W / 2 - 2, H - 2));      // cell widths
    const ry = R / 2;                                        // cell rows
    const top = Math.round(cy - ry), bottom = Math.round(cy + ry), rows = bottom - top;

    // bands clipped to the disc
    const big = rows >= 20 && R >= 17 && sys && sys.font8;
    const layout = [];
    const share = (name, n) => { for (let i = 0; i < n; i++) layout.push([name, i, n]); };
    if (rows >= 14) {
      const spare = rows - (big ? 9 : 5);
      const bars = Math.max(2, Math.round(spare * 0.42)), greys = Math.max(1, Math.round(spare * 0.2)), res = Math.max(1, Math.round(spare * 0.2));
      share('top', Math.max(0, spare - bars - greys - res));
      share('bars', bars); share('gap', 1); share('name', big ? 4 : 1); share('gap', 1); share('clock', big ? 2 : 1); share('gap', 1);
      share('grey', greys); share('res', res);
    } else {
      const spare = Math.max(2, rows - 2);
      share('bars', Math.ceil(spare / 2)); share('name', 1); share('clock', 1); share('grey', Math.floor(spare / 2));
    }

    for (let j = 0; j < rows && j < layout.length; j++) {
      const y = top + j, [band, i] = layout[j];
      const dy = (y + 0.5 - cy) / ry;
      const half = R * Math.sqrt(Math.max(0, 1 - dy * dy));
      const x0 = Math.round(cx - half), x1 = Math.round(cx + half);
      for (let x = x0; x < x1; x++) {
        const u = (x + 0.5 - (cx - R)) / (2 * R);
        let ch = ' ', fg = 0, bg = 0;
        if (band === 'bars') bg = BARS[Math.min(7, (u * 8) | 0)];
        else if (band === 'grey') { const s = Math.min(8, (u * 9) | 0); bg = grey(Math.round(s * 23 / 8)); }
        else if (band === 'res') {
          // finer and finer stripes
          const z = Math.min(4, (u * 5) | 0);
          fg = 15;
          ch = z === 0 ? (((x >> 1) & 1) ? '█' : ' ') : z === 1 ? (x & 1 ? '█' : ' ') : z === 2 ? '▌' : z === 3 ? '║' : '▒';
        } else if (band === 'top') { bg = (((x / 2) | 0) + i) % 2 ? 0 : 15; }
        this.set(v, x, y, ch, fg, bg);
      }
      if (band === 'name') {
        if (big) {
          const line = bigText(sys.font8, 'PC-1 TV')[i];
          this.write(v, y, line, 15, 0);
        } else this.write(v, y, ' PC-1 TV ', 0, 15);
      }
      if (band === 'clock') {
        if (big && i === 0) this.write(v, y, clock.split('').join(' '), rgb(5, 5, 0), 0);
        else if (big) this.write(v, y, now.toDateString().toUpperCase(), grey(16), 0);
        else this.write(v, y, ' ' + clock + ' ', rgb(5, 5, 0), 0);
      }
    }

    // circle, seconds hand running round it, and corner targets
    this.ring(cx, cy, R, 15);
    this.ring(cx, cy, R + 0.6, 15);
    this.ring(cx, cy, R + 1.6, rgb(5, 3, 0), 0, sec / 60);
    const side = W / 2 - R - 3;
    if (side > 7 && H >= 14) {
      const r = Math.min(side / 2 - 0.5, H / 4, 7);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const tx = cx + sx * (R + 2 + side / 2), ty = cy + sy * H * 0.27;
        this.ring(tx, ty, r, 15); this.ring(tx, ty, r * 0.55, 15); this.ring(tx, ty, r * 0.15, 15);
        this.line((tx - r) * 2, ty * 4, (tx + r) * 2, ty * 4, rgb(0, 5, 5));
        this.line(tx * 2, ty * 4 - r * 2, tx * 2, ty * 4 + r * 2, rgb(0, 5, 5));
      }
      // converging wedges in the side middles
      for (const s of [-1, 1]) {
        const wide = cx + s * (R + 2 + side), thin = cx + s * (R + 3);
        for (let i = -3; i <= 3; i++) this.line(wide * 2, cy * 4 + i * 3, thin * 2, cy * 4 + i * 0.5, 15);
      }
    } else if (H / 2 - ry > 4) {
      // tall screen: wedges above and below the disc
      for (const s of [-1, 1]) {
        const far = (cy + s * (ry + 1.5)) * 4, end = s < 0 ? 6 : H * 4 - 7;
        for (let i = -4; i <= 4; i++) this.line(cx * 2 + i * 6, end, cx * 2 + i * 1.3, far, 15);
      }
    }
    this.flush(v);

    if (ptr.inside) {
      for (let x = 1; x < W - 1; x++) if (x !== ptr.x) v.put(x, ptr.y, '·', 14, this.bg[ptr.y * W + x] || 0);
      for (let y = 1; y < H - 1; y++) if (y !== ptr.y) v.put(ptr.x, y, ':', 14, this.bg[y * W + ptr.x] || 0);
      v.put(ptr.x, ptr.y, '+', 15, 0);
      const tag = ` X${pad(ptr.x)} Y${pad(ptr.y)} `;
      v.text(ptr.x + 2 + tag.length < W ? ptr.x + 1 : ptr.x - tag.length, ptr.y > 2 ? ptr.y - 1 : ptr.y + 1, tag, 0, 14);
    }
  },
};
