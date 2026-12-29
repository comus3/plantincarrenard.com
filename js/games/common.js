// Pieces shared by the arcade games: best scores, pixel buffers, sparks, banners, sounds.
import { C } from '../screen.js';

export function best(id) {
  try { const v = parseInt(localStorage.getItem('pc1.best.' + id), 10); return Number.isFinite(v) ? v : null; } catch { return null; }
}
export function saveBest(id, v, lowerWins = false) {
  const old = best(id);
  if (old !== null && (lowerWins ? v >= old : v <= old)) return false;
  try { localStorage.setItem('pc1.best.' + id, String(v)); } catch { /* private mode */ }
  return true;
}

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const rand = (a, b) => a + Math.random() * (b - a);

export function toArcade(sys) { if (!sys.go('arcade')) sys.go('home'); }
// call after chrome(): the ESC BACK entry of the key bar leads to the arcade too
export function escBar(sys) { sys.hot(0, sys.rows - 1, 10, 1, () => toArcade(sys)); }

// half-block pixels: two square pixels per text cell; 0 = black
export class Pix {
  constructor(w, h) { this.w = w; this.h = h; this.a = new Uint8Array(w * h); }
  clear(c = 0) { this.a.fill(c); }
  set(x, y, c) { x = Math.floor(x); y = Math.floor(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.a[y * this.w + x] = c; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
  flush(v, ox = 0, oy = 0) {
    for (let r = 0; r * 2 < this.h; r++) for (let x = 0; x < this.w; x++) {
      const t = this.a[r * 2 * this.w + x], b = r * 2 + 1 < this.h ? this.a[(r * 2 + 1) * this.w + x] : 0;
      if (t === b) v.put(ox + x, oy + r, t ? '█' : ' ', t || 7, 0);
      else v.put(ox + x, oy + r, '▀', t, b);
    }
  }
}

// flying characters, in any coordinate unit
export class Sparks {
  constructor() { this.list = []; }
  clear() { this.list.length = 0; }
  burst(x, y, n, { speed = 10, life = 0.6, colors = [C.BYELLOW, C.BRED, C.BWHITE], chars = '*+.', gravity = 0, sy = 1 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = rand(0.3, 1) * speed;
      this.list.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * sy, g: gravity, life: rand(0.5, 1) * life,
        ch: chars[(Math.random() * chars.length) | 0], color: colors[(Math.random() * colors.length) | 0] });
    }
    if (this.list.length > 400) this.list.splice(0, this.list.length - 400);
  }
  step(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      if (p.life <= 0) this.list.splice(i, 1);
    }
  }
  // fn maps a spark to a cell of v
  draw(v, fn) {
    for (const p of this.list) { const [x, y] = fn(p); v.put(Math.floor(x), Math.floor(y), p.ch, p.color, 0); }
  }
}

// centred double-line box; lines: [text, colour]
export function banner(v, lines, cy = (v.rows / 2) | 0) {
  const w = Math.min(v.cols, Math.max(...lines.map(([t]) => [...t].length)) + 6);
  const h = lines.length + 2, x = ((v.cols - w) / 2) | 0, y = clamp(cy - (h >> 1), 0, Math.max(0, v.rows - h));
  v.fill(x, y, w, h, ' ', 7, 0);
  v.box(x, y, w, h, C.BGREEN, 0, 1);
  lines.forEach(([t, c], i) => v.text(x + ((w - [...t].length) >> 1), y + 1 + i, t, c ?? C.BGREEN, 0));
}

export const sfx = {
  blip: (sys, f = 660, d = 0.05) => sys.audio.beep(f, d, 0.06),
  good: (sys) => sys.audio.tune([[660, 0.05], [990, 0.07]], 0.06),
  bonus: (sys) => sys.audio.tune([[660, 0.05], [880, 0.05], [1320, 0.1]], 0.07),
  bad: (sys) => sys.audio.tune([[220, 0.1], [160, 0.12], [110, 0.22]], 0.09),
  win: (sys) => sys.audio.tune([[523, 0.09], [659, 0.09], [784, 0.09], [0, 0.05], [784, 0.08], [1047, 0.25]], 0.08),
  lose: (sys) => sys.audio.tune([[392, 0.14], [330, 0.14], [262, 0.14], [196, 0.3]], 0.08),
};
