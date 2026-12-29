// Fire: a heat field that rises and cools through a drifting noise map.
import { rgb, grey } from '../screen.js';

const PAL = [0, rgb(1, 0, 0), rgb(2, 0, 0), rgb(3, 0, 0), rgb(4, 0, 0), rgb(5, 0, 0), rgb(5, 1, 0), rgb(5, 2, 0),
  rgb(5, 3, 0), rgb(5, 4, 0), rgb(5, 5, 0), rgb(5, 5, 1), rgb(5, 5, 2), rgb(5, 5, 4), 15];
const CHARS = " ..::-=+*x#%&@".split('').map((c) => c.charCodeAt(0));
const TOP = PAL.length - 1;
const STEP = 1 / 30, NH = 64;

export default {
  id: 'fire', title: 'FIRE',
  init(v) {
    const W = this.W = v.cols, H = this.H = v.rows;
    // two rows of heat per text row, plus a hidden source
    const S = this.S = H * 2 + 3;
    this.heat = new Float32Array(W * S);
    this.old = new Float32Array(W * S);
    const n = this.noise = new Float32Array(W * NH);
    for (let i = 0; i < n.length; i++) n[i] = Math.random();
    const tmp = new Float32Array(n.length);
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < NH; y++) for (let x = 0; x < W; x++) {
        const u = ((y + NH - 1) % NH) * W, d = ((y + 1) % NH) * W, c = y * W;
        tmp[c + x] = (n[c + x] + n[c + (x + 1) % W] + n[c + (x + W - 1) % W] + n[u + x] + n[d + x]) / 5;
      }
      n.set(tmp);
    }
    // stretch the contrast so the flames break into tongues
    let lo = 1, hi = 0;
    for (const q of n) { lo = Math.min(lo, q); hi = Math.max(hi, q); }
    for (let i = 0; i < n.length; i++) n[i] = ((n[i] - lo) / (hi - lo || 1)) ** 2;
    let mean = 0;
    for (const q of n) mean += q;
    this.mean = mean / n.length;
    this.sparks = Array.from({ length: Math.max(8, W >> 1) }, () => ({ x: 0, y: -1, vx: 0, vy: 0, life: 0 }));
    this.acc = 0; this.scroll = 0; this.clock = 0;
    for (let i = 0; i < S; i++) this.step(null);
  },

  step(torch) {
    const { W, S, noise } = this;
    const swap = this.old; this.old = this.heat; this.heat = swap;
    const h = this.heat, p = this.old;
    this.scroll++; this.clock += STEP;
    const t = this.clock;
    // fuel: slow waves along the bottom
    for (let x = 0; x < W; x++) {
      const w = Math.sin(x * 0.23 + t * 1.7) + Math.sin(x * 0.11 - t * 1.1) + Math.sin(x * 0.57 + t * 2.9);
      const v = 0.76 + w * 0.22 + (Math.random() - 0.5) * 0.7;
      h[(S - 1) * W + x] = h[(S - 2) * W + x] = Math.max(0, Math.min(1.25, v));
    }
    const cool = 1.6 / (S - 3);
    for (let y = 0; y < S - 2; y++) {
      const b = (y + 1) * W, bb = (y + 2) * W, c = y * W;
      const ny = ((y + this.scroll) % NH) * W;
      for (let x = 0; x < W; x++) {
        const l = x > 0 ? x - 1 : 0, r = x < W - 1 ? x + 1 : x;
        const a = (p[b + l] + p[b + x] * 1.2 + p[b + r] + p[bb + x] * 0.8) / 4;
        const q = a - cool * (0.12 + noise[ny + x] / this.mean * 0.9);
        h[c + x] = q > 0 ? q : 0;
      }
    }
    if (torch) {
      const rx = Math.max(2, W * 0.045), ry = rx;
      for (let y = Math.max(0, (torch.y - ry) | 0); y < Math.min(S - 2, torch.y + ry); y++) {
        for (let x = Math.max(0, (torch.x - rx) | 0); x < Math.min(W, torch.x + rx); x++) {
          const dx = (x + 0.5 - torch.x) / rx, dy = (y + 0.5 - torch.y) / ry;
          const d = dx * dx + dy * dy;
          if (d < 1) h[y * W + x] = Math.min(1.3, h[y * W + x] + (1 - d) * (0.5 + Math.random()) * torch.power);
        }
      }
    }
  },

  frame(v, t, dt, ptr) {
    if (v.cols !== this.W || v.rows !== this.H) this.init(v);
    const { W, H } = this;
    const torch = ptr.inside ? { x: ptr.fx, y: ptr.fy * 2, power: ptr.down ? 1.1 : 0.6 } : null;
    this.acc = Math.min(this.acc + dt, STEP * 3);
    while (this.acc >= STEP) { this.acc -= STEP; this.step(torch); }
    const k = this.acc / STEP, a = this.old, b = this.heat;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * 2 * W + x, j = i + W;
        const up = a[i] + (b[i] - a[i]) * k, dn = a[j] + (b[j] - a[j]) * k;
        const q = Math.min(1, (up + dn) * 0.5);
        const n = Math.min(TOP, (q * q * 5 + q * 10) | 0);
        if (n < 1) { v.put(x, y, 32, 0, 0); continue; }
        const g = CHARS[Math.min(CHARS.length - 1, (q * 15) | 0)];
        v.put(x, y, g, PAL[Math.min(TOP, n + 2)], PAL[Math.max(0, n - 2)]);
      }
    }
    this.drawSparks(v, t, dt, torch);
    if (torch) {
      const x = ptr.x, y = ptr.y;
      v.put(x, y + 1, '█', rgb(2, 1, 0), 0);
      const len = Math.max(2, H >> 3);
      for (let j = 2; j < 2 + len; j++) v.put(x, y + j, '║', rgb(3, 2, 1), 0);
    } else if (H > 12 && W > 30) {
      const msg = 'bring the torch closer';
      if ((t % 9) < 4) v.center(1, msg, grey(7), -1);
    }
  },

  drawSparks(v, t, dt, torch) {
    const { W, H } = this;
    for (const s of this.sparks) {
      s.life -= dt;
      if (s.life <= 0 || s.y < 0) {
        if (Math.random() > dt * 1.5) { s.life = 0; continue; }
        const fromTorch = torch && Math.random() < 0.4;
        s.x = fromTorch ? torch.x : Math.random() * W;
        s.y = fromTorch ? torch.y / 2 - 1 : H * (0.55 + Math.random() * 0.35);
        s.vx = (Math.random() - 0.5) * 3;
        s.vy = -(H * 0.2 + Math.random() * H * 0.35);
        s.life = 0.5 + Math.random() * 1.6;
      }
      s.x += (s.vx + Math.sin(t * 4 + s.life * 7) * 3) * dt;
      s.y += s.vy * dt;
      if (s.y < 0 || s.x < 0 || s.x >= W) continue;
      v.text(s.x | 0, s.y | 0, s.life > 0.9 ? '*' : s.life > 0.4 ? '·' : '.', s.life > 0.9 ? 11 : s.life > 0.4 ? rgb(5, 3, 0) : rgb(4, 1, 0), -1);
    }
  },
};
