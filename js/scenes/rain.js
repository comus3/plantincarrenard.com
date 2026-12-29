// Code rain: two depths of falling glyphs that part around the pointer.
import { rgb } from '../screen.js';

const GLYPHS = [...'0123456789ABCDEFGHJKLMNPRSTUVWXYZ+-*/=<>[]{}()|\\:.;$#%&?!¦±×÷¤§µ¶╳╱╲┼├┤┬┴╬╠╣▚▞▖▗▘▝ƒ¥'].map((c) => c.codePointAt(0));
const HEAD = rgb(4, 5, 4);
const TRAIL = [15, rgb(2, 5, 2), 10, rgb(0, 5, 0), rgb(0, 4, 0), rgb(0, 4, 0), rgb(0, 3, 0), rgb(0, 3, 0), rgb(0, 2, 0), rgb(0, 2, 0), rgb(0, 1, 0)];
const rand = (n) => (Math.random() * n) | 0;

export default {
  id: 'rain', title: 'RAIN',
  init(v) {
    const W = this.W = v.cols, H = this.H = v.rows;
    this.chars = new Uint16Array(W * H);
    for (let i = 0; i < W * H; i++) this.chars[i] = GLYPHS[rand(GLYPHS.length)];
    this.lum = new Float32Array(W * H);   // 1 = just hit by a head, fading to 0
    this.head = new Uint8Array(W * H);
    this.depth = new Uint8Array(W * H);
    this.fade = new Float32Array(W * H);
    this.drops = [];
    const n = Math.round(W * 1.5);
    for (let i = 0; i < n; i++) {
      const d = this.spawn({ x: i % W, far: i >= W ? 1 : 0 });
      d.y = Math.random() * (H * 1.8) - H * 0.6;
      this.drops.push(d);
    }
    this.mx = W / 2; this.my = H / 2; this.open = 0; this.waves = []; this.was = false;
    // warm up so the screen is already full
    for (let i = 0; i < 90; i++) this.step(1 / 30);
  },

  spawn(d) {
    const far = d.far, H = this.H;
    d.y = -Math.random() * H * 0.7 - 1;
    d.speed = (far ? 0.18 + Math.random() * 0.2 : 0.4 + Math.random() * 0.55) * (H + 14);
    d.len = (far ? 0.35 : 0.4) * H * (0.5 + Math.random());
    return d;
  },

  step(dt) {
    const { W, H, lum, head, depth, chars } = this;
    head.fill(0);
    for (const d of this.drops) {
      const before = Math.floor(d.y);
      d.y += d.speed * dt;
      const now = Math.floor(d.y);
      for (let y = before + 1; y <= now; y++) {
        if (y < 0 || y >= H) continue;
        const k = y * W + d.x;
        // a far drop never overwrites a near trail
        if (d.far && !depth[k] && lum[k] > 0.2) continue;
        depth[k] = d.far;
        lum[k] = 1;
        chars[k] = GLYPHS[rand(GLYPHS.length)];
        this.fade[k] = d.speed / d.len;
      }
      if (now >= 0 && now < H && !d.far) head[now * W + d.x] = 1;
      if (d.y - d.len > H) this.spawn(d);
    }
    for (let i = 0; i < W * H; i++) if (lum[i] > 0) lum[i] = Math.max(0, lum[i] - this.fade[i] * dt);
    const flips = Math.ceil(W * H * dt * 0.6);
    for (let n = 0; n < flips; n++) chars[rand(W * H)] = GLYPHS[rand(GLYPHS.length)];
  },

  frame(v, t, dt, ptr, sys) {
    if (v.cols !== this.W || v.rows !== this.H) this.init(v, sys);
    const { W, H, lum, head, depth, chars } = this;
    this.step(Math.min(dt, 0.05));
    const click = ptr.down && !this.was; this.was = ptr.down;
    if (ptr.inside) {
      if (this.open < 0.02) { this.mx = ptr.fx; this.my = ptr.fy; }
      const s = 1 - Math.exp(-dt * 14);
      this.mx += (ptr.fx - this.mx) * s; this.my += (ptr.fy - this.my) * s;
    }
    this.open += ((ptr.inside ? 1 : 0) - this.open) * (1 - Math.exp(-dt * 6));
    if (click) this.waves.push({ x: ptr.fx, y: ptr.fy, r: 0 });
    for (const w of this.waves) w.r += dt * Math.max(30, W * 0.8);
    this.waves = this.waves.filter((w) => w.r < W + H * 2);

    const R = Math.max(7, Math.min(W * 0.18, H * 0.75)) * this.open;
    for (let y = 0; y < H; y++) {
      const dy = (y + 0.5 - this.my) * 2;
      const half = R > Math.abs(dy) ? Math.sqrt(R * R - dy * dy) : 0;
      const hole = half * 0.65;
      for (let x = 0; x < W; x++) {
        let sx = x, boost = 0;
        if (half > 0) {
          const dx = x + 0.5 - this.mx, ad = Math.abs(dx);
          if (ad < R) {
            if (ad < hole) { v.put(x, y, 32, 0, 0); continue; }
            // squeeze the rain from the whole radius into the outer band
            const from = (ad - hole) * R / (R - hole);
            sx = Math.max(0, Math.min(W - 1, (this.mx + Math.sign(dx) * from) | 0));
            boost = 1 - (ad - hole) / (R - hole);
          }
        }
        for (const w of this.waves) {
          const d = Math.abs(Math.hypot(x + 0.5 - w.x, (y + 0.5 - w.y) * 2) - w.r);
          if (d < 2.5) boost = Math.max(boost, 1 - d / 2.5);
        }
        const k = y * W + sx;
        const l = lum[k];
        if (boost > 0.6) { v.put(x, y, chars[k], l > 0.1 ? 15 : rgb(1, 4, 2), 0); continue; }
        if (l <= 0.02) {
          if (boost > 0.05) v.put(x, y, chars[k], boost > 0.3 ? rgb(0, 3, 1) : rgb(0, 1, 0), 0);
          else v.put(x, y, 32, 0, 0);
          continue;
        }
        let c;
        if (head[k]) c = HEAD;
        else {
          let n = Math.min(10, ((1 - l) * 11) | 0);
          if (depth[k]) n = Math.min(10, 6 + (n >> 1));
          if (boost > 0.2) n = Math.max(1, n - 4);
          c = TRAIL[Math.max(1, n)];
        }
        v.put(x, y, chars[k], c, head[k] ? rgb(0, 1, 0) : 0);
      }
    }
  },
};
