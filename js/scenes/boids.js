// Flock: boids over a dusk landscape, drawn as direction glyphs with braille trails.
import { rgb, grey } from '../screen.js';

const HEADING = ['>', '\\', 'v', '/', '<', '\\', '^', '/'];
const DOTS = [[0x01, 0x08], [0x02, 0x10], [0x04, 0x20], [0x40, 0x80]];
const HUES = [[rgb(5, 5, 5), rgb(2, 4, 5), rgb(1, 2, 4)], [rgb(5, 5, 3), rgb(5, 3, 1), rgb(3, 1, 0)], [rgb(5, 4, 5), rgb(4, 2, 5), rgb(2, 1, 3)]];

const FAINT = [rgb(0, 1, 2), rgb(2, 1, 0), rgb(1, 0, 2)];

export default {
  id: 'boids', title: 'FLOCK',
  init(v) {
    const W = this.W = v.cols, H = this.H = v.rows;
    // distances are in cell widths; a row counts double
    this.wx = W; this.wy = H * 2;
    const n = this.n = Math.max(20, Math.min(90, Math.round(W * H / 34)));
    this.x = new Float32Array(n); this.y = new Float32Array(n);
    this.vx = new Float32Array(n); this.vy = new Float32Array(n);
    this.kind = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      this.kind[i] = i % 3;
      const a = (i % 3) * 2.1 + Math.random() * 0.8;
      this.x[i] = W * (0.2 + 0.3 * (i % 3)) + Math.random() * W * 0.2;
      this.y[i] = this.wy * (0.25 + 0.2 * (i % 3)) + Math.random() * this.wy * 0.2;
      this.vx[i] = Math.cos(a) * 9; this.vy[i] = Math.sin(a) * 9;
    }
    this.trail = new Float32Array(W * H * 8);
    this.tkind = new Uint8Array(W * H * 8);
    this.stars = [];
    for (let i = 0; i < W * H / 45; i++) this.stars.push({ x: (Math.random() * W) | 0, y: (Math.random() * H * 0.7) | 0, p: Math.random() * 7 });
  },

  steer(t, dt, ptr) {
    const { n, x, y, vx, vy, kind, wx, wy } = this;
    const scale = Math.max(0.6, Math.min(1.1, Math.sqrt(wx * wy) / 65));
    const see = 11 * scale, see2 = see * see, close2 = (4.2 * scale) ** 2;
    const px = ptr.fx, py = ptr.fy * 2;
    const speed = Math.max(8, Math.min(17, wx * 0.2));
    for (let i = 0; i < n; i++) {
      let cx = 0, cy = 0, ax = 0, ay = 0, sx = 0, sy = 0, m = 0;
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const dx = x[j] - x[i], dy = y[j] - y[i], d = dx * dx + dy * dy;
        if (d > see2) continue;
        if (d < close2) { const k = 1 / (d + 0.4); sx -= dx * k; sy -= dy * k; }
        if (kind[j] !== kind[i]) continue;
        cx += dx; cy += dy; ax += vx[j]; ay += vy[j]; m++;
      }
      let fx = sx * 30, fy = sy * 30;
      if (m) { fx += cx / m * 1.1 + (ax / m - vx[i]) * 1.8; fy += cy / m * 1.1 + (ay / m - vy[i]) * 1.8; }
      // a slow wandering wind per flock
      const k = kind[i];
      const gx = wx * (0.5 + 0.36 * Math.sin(t * 0.21 + k * 2.1)), gy = wy * (0.45 + 0.3 * Math.sin(t * 0.33 + k * 4));
      let top = speed;
      if (ptr.inside) {
        const dx = px - x[i], dy = py - y[i], d = Math.hypot(dx, dy) + 0.1;
        if (ptr.down) {
          const reach = Math.max(18, wx * 0.35);
          if (d < reach) { const f = (1 - d / reach) * 220 / d; fx -= dx * f; fy -= dy * f; top = speed * 2.4; }
        } else {
          // head for the pointer, but swirl round it
          fx += dx / d * 13 - dy / d * 6; fy += dy / d * 13 + dx / d * 6;
          if (d < 5) { fx -= dx * 5; fy -= dy * 5; }
          top = speed * 1.25;
        }
      } else { fx += (gx - x[i]) * 0.22; fy += (gy - y[i]) * 0.22; }
      const mx = 5, my = 6;
      if (x[i] < mx) fx += (mx - x[i]) * 9; else if (x[i] > wx - mx) fx -= (x[i] - wx + mx) * 9;
      if (y[i] < my) fy += (my - y[i]) * 9; else if (y[i] > wy * 0.86) fy -= (y[i] - wy * 0.86) * 9;
      let nx = vx[i] + fx * dt, ny = vy[i] + fy * dt;
      const s = Math.hypot(nx, ny) || 1;
      const want = s > top ? s + (top - s) * Math.min(1, dt * 5) : s < speed * 0.6 ? speed * 0.6 : s;
      vx[i] = nx * want / s; vy[i] = ny * want / s;
    }
    for (let i = 0; i < n; i++) {
      x[i] = Math.max(0, Math.min(wx - 0.01, x[i] + vx[i] * dt));
      y[i] = Math.max(0, Math.min(wy - 0.01, y[i] + vy[i] * dt));
    }
  },

  frame(v, t, dt, ptr) {
    if (v.cols !== this.W || v.rows !== this.H) this.init(v);
    const { W, H, n, x, y, vx, vy, kind, trail, tkind } = this;
    dt = Math.min(dt, 0.05);
    this.steer(t, dt, ptr);

    const fade = dt * 4;
    for (let i = 0; i < trail.length; i++) if (trail[i] > 0) trail[i] -= fade;
    const tw = W * 2;
    for (let i = 0; i < n; i++) {
      // one dot a little behind the bird
      const s = Math.hypot(vx[i], vy[i]) || 1;
      const qx = ((x[i] - vx[i] / s * 1.5) * 2) | 0, qy = ((y[i] - vy[i] / s * 1.5) * 2) | 0;
      if (qx < 0 || qy < 0 || qx >= tw || qy >= H * 4) continue;
      trail[qy * tw + qx] = 1; tkind[qy * tw + qx] = kind[i];
    }

    this.scenery(v, t);
    for (let cy = 0; cy < H; cy++) {
      for (let cx = 0; cx < W; cx++) {
        let bits = 0, best = 0, k = 0;
        for (let j = 0; j < 4; j++) {
          const o = (cy * 4 + j) * tw + cx * 2;
          for (let i = 0; i < 2; i++) {
            const q = trail[o + i];
            if (q <= 0) continue;
            bits |= DOTS[j][i];
            if (q > best) { best = q; k = tkind[o + i]; }
          }
        }
        if (bits) v.put(cx, cy, 0x2800 + bits, best > 0.55 ? HUES[k][2] : FAINT[k], this.sky(cy));
      }
    }
    for (let i = 0; i < n; i++) {
      const a = Math.round(Math.atan2(vy[i], vx[i]) / (Math.PI / 4)) & 7;
      const cy = (y[i] / 2) | 0;
      v.put(x[i] | 0, cy, HEADING[a], HUES[kind[i]][0], this.sky(cy));
    }
    if (ptr.inside) {
      if (ptr.down) {
        const r = 3 + ((t * 18) % 5);
        for (let a = 0; a < 16; a++) {
          const yy = ptr.fy + Math.sin(a / 16 * 6.283) * r / 2;
          v.put(ptr.fx + Math.cos(a / 16 * 6.283) * r, yy, '*', 9, this.sky(yy | 0));
        }
        v.put(ptr.x, ptr.y, 'X', 9, this.sky(ptr.y));
      } else v.put(ptr.x, ptr.y, '¤', 11, this.sky(ptr.y));
    } else if (H > 12 && W > 36 && t % 11 < 4) v.center(H - 1, ' they follow you. press to scatter ', grey(12), 0);
  },

  sky(y) {
    const k = y / this.H;
    return k < 0.68 ? 0 : k < 0.8 ? rgb(0, 0, 1) : rgb(1, 0, 1);
  },

  scenery(v, t) {
    const { W, H } = this;
    // dusk sky, with a dithered step between the bands
    for (let y = 0; y < H; y++) {
      const bg = this.sky(y), next = y + 1 < H ? this.sky(y + 1) : bg;
      v.fill(0, y, W, 1, next !== bg ? '░' : ' ', next, bg);
    }
    for (const s of this.stars) {
      const b = Math.sin(t * 1.4 + s.p * 3);
      v.put(s.x, s.y, b > 0.8 ? '+' : '.', b > 0.8 ? grey(16) : grey(7), this.sky(s.y));
    }
    if (H >= 14) {
      const mx = Math.round(W * 0.78);
      const moon = ['  _..._', ' .::::. `.', ':::::::.  :', '::::::::  :', '`::::::´ .´', '  `\':..-´'];
      const small = [' .::.', '(::::)', " `''´"];
      const art = H >= 24 ? moon : small;
      art.forEach((l, j) => {
        for (let i = 0; i < l.length; i++) if (l[i] !== ' ') v.put(mx + i - (art[0].length >> 1), 2 + j, l[i], rgb(5, 5, 3), 0);
      });
    }
    // two ridges of hills, in half rows, with a few pines on the near one
    const hill = Math.max(2, H * 0.16);
    for (let x = 0; x < W; x++) {
      const a = Math.round((H - 1 - hill * (0.75 + 0.3 * Math.sin(x * 0.09 + 1) + 0.15 * Math.sin(x * 0.23))) * 2);
      const b = Math.round((H - 1 - hill * (0.35 + 0.22 * Math.sin(x * 0.13 + 4) + 0.1 * Math.sin(x * 0.37))) * 2);
      for (let y = Math.max(0, a >> 1); y < H; y++) {
        if (y * 2 < a) v.put(x, y, '▄', grey(3), this.sky(y));
        else v.put(x, y, ' ', 0, grey(3));
      }
      for (let y = Math.max(0, b >> 1); y < H; y++) {
        const far = y * 2 >= a ? grey(3) : this.sky(y);
        if (y * 2 < b) v.put(x, y, '▄', 0, far);
        else v.put(x, y, ' ', 0, 0);
      }
      const top = (b >> 1) - 1;
      if ((x * 13) % 17 < 5 && top > 0 && H >= 12) v.put(x, top, '▲', rgb(0, 1, 0), top * 2 >= a ? grey(3) : this.sky(top));
    }
  },
};
