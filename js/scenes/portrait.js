// Portrait: the stored ASCII picture, resampled to the view, with a scan reveal and a lens.
import { rgb, grey } from '../screen.js';

const RAMP = ' .:-=+*#%@';
const GL = [..." .':-=+*o#%&8@"].map((c) => c.charCodeAt(0));
let source = null, loading = false;

function load() {
  if (source || loading) return;
  loading = true;
  fetch('assets/ascii_art.txt').then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status)))).then((txt) => {
    const lines = txt.split('\n').map((l) => l.replace(/\r$/, ''));
    while (lines.length && !lines[lines.length - 1]) lines.pop();
    const w = Math.max(...lines.map((l) => l.length)), h = lines.length;
    // the file is ink on paper: '@' is darkest, so light = 1 - ink
    const sum = new Float32Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const ink = Math.max(0, RAMP.indexOf(lines[y][x] || ' '));
      sum[(y + 1) * (w + 1) + x + 1] = 1 - ink / 9 + sum[y * (w + 1) + x + 1] + sum[(y + 1) * (w + 1) + x] - sum[y * (w + 1) + x];
    }
    source = { w, h, sum };
  }).catch((e) => { console.error('portrait', e); loading = false; });
}

// mean light over a rectangle of the source, with fractional edges
function integral(x, y) {
  const { w, h, sum } = source;
  x = x < 0 ? 0 : x > w ? w : x; y = y < 0 ? 0 : y > h ? h : y;
  const xi = Math.min(w - 1, x | 0), yi = Math.min(h - 1, y | 0), fx = x - xi, fy = y - yi, s = w + 1, k = yi * s + xi;
  const a = sum[k] + (sum[k + 1] - sum[k]) * fx, b = sum[k + s] + (sum[k + s + 1] - sum[k + s]) * fx;
  return a + (b - a) * fy;
}
const area = (x0, y0, x1, y1) => (integral(x1, y1) - integral(x0, y1) - integral(x1, y0) + integral(x0, y0)) / ((x1 - x0) * (y1 - y0));

export default {
  id: 'portrait', title: 'PORTRAIT',
  init(v) {
    this.W = v.cols; this.H = v.rows;
    this.img = null; this.start = null; this.lens = 0; this.mx = 0; this.my = 0;
    this.waves = []; this.was = false;
    load();
  },

  build() {
    const { W, H } = this;
    const aspect = source.w / (source.h * 2);       // width over height on the glass
    let ph = H, pw = Math.round(ph * 2 * aspect);
    if (pw > W) { pw = W; ph = Math.round(pw / (2 * aspect)); }
    pw = Math.max(1, pw); ph = Math.max(1, ph);
    // two samples per cell, one above the other
    const raw = new Float32Array(pw * ph * 2), out = new Float32Array(pw * ph * 2);
    const sx = source.w / pw, sy = source.h / (ph * 2);
    for (let y = 0; y < ph * 2; y++) for (let x = 0; x < pw; x++) raw[y * pw + x] = area(x * sx, y * sy, (x + 1) * sx, (y + 1) * sy);
    // sharpen a little so eyes and glasses survive the shrink, then lift the mid tones
    for (let y = 0; y < ph * 2; y++) for (let x = 0; x < pw; x++) {
      const k = y * pw + x;
      const n = (raw[y > 0 ? k - pw : k] + raw[y < ph * 2 - 1 ? k + pw : k] + raw[x > 0 ? k - 1 : k] + raw[x < pw - 1 ? k + 1 : k]) / 4;
      let q = raw[k] + (raw[k] - n) * 0.7;
      q = q < 0 ? 0 : q > 1 ? 1 : q;
      out[k] = 0.04 + 0.96 * (q * q * (3 - 2 * q) * 0.35 + q * 0.65);
    }
    this.img = out; this.pw = pw; this.ph = ph;
    this.px = (W - pw) >> 1; this.py = (H - ph) >> 1;
  },

  sample(x, y) {
    const { pw, ph, img } = this;
    const xi = x < 0 ? 0 : x >= pw ? pw - 1 : x | 0, yi = y < 0 ? 0 : y >= ph * 2 ? ph * 2 - 1 : y | 0;
    return img[yi * pw + xi];
  },

  frame(v, t, dt, ptr, sys) {
    if (v.cols !== this.W || v.rows !== this.H) this.init(v, sys);
    const { W, H } = this;
    if (!source) { load(); v.clear(0); v.center(H >> 1, 'TUNING...', grey(12), 0); return; }
    if (!this.img) this.build();
    if (this.start === null) this.start = t;
    const { pw, ph, px, py } = this;
    const age = t - this.start;
    const reveal = age / 2.6 * ph;                  // beam position, in picture rows
    const click = ptr.down && !this.was; this.was = ptr.down;
    if (click) this.waves.push({ x: ptr.fx, y: ptr.fy, t });
    this.waves = this.waves.filter((w) => t - w.t < 2);
    if (ptr.inside) {
      if (this.lens < 0.02) { this.mx = ptr.fx; this.my = ptr.fy; }
      const s = 1 - Math.exp(-dt * 16);
      this.mx += (ptr.fx - this.mx) * s; this.my += (ptr.fy - this.my) * s;
    }
    this.lens += ((ptr.inside ? 1 : 0) - this.lens) * (1 - Math.exp(-dt * 7));
    const R = Math.max(7, Math.min(20, W * 0.2));
    // a slow band of light that keeps passing over the picture
    const band = ((t * 0.22) % 1.6) * ph - 4;

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const ix = x - px, iy = y - py;
        let ux = ix + 0.5, uy = iy + 0.5, gain = 1, glow = 0;
        if (this.lens > 0.01) {
          const dx = x + 0.5 - this.mx, dy = (y + 0.5 - this.my) * 2;
          const d = Math.hypot(dx, dy);
          if (d < R) {
            const k = d / R, mag = 1 - (1 - k * k) * 0.45 * this.lens;
            const rip = Math.sin(d * 0.9 - t * 7) * (1 - k) * 0.8 * this.lens;
            ux = this.mx - px + dx * mag + (d ? dx / d * rip : 0);
            uy = this.my - py + dy * mag / 2 + (d ? dy / d * rip / 2 : 0);
            gain = 1 + (1 - k) * 0.35 * this.lens;
            glow = (1 - k) * this.lens;
          }
        }
        for (const w of this.waves) {
          const dx = x + 0.5 - w.x, dy = (y + 0.5 - w.y) * 2, d = Math.hypot(dx, dy) || 1;
          const off = d - (t - w.t) * 40;
          if (off > -5 && off < 5) {
            const a = Math.cos(off * 0.314) * (1 - (t - w.t) / 2);
            ux += dx / d * a * 1.8; uy += dy / d * a * 0.9; gain += a * 0.4; glow = Math.max(glow, a);
          }
        }
        const inside = ux >= 0 && ux < pw && uy >= 0 && uy < ph;
        if (!inside || iy > reveal) {
          // quiet static around the picture
          const n = Math.sin(x * 12.9898 + y * 78.233 + Math.floor(t * 6) * 3.7) * 43758.5453;
          const r = n - Math.floor(n);
          v.put(x, y, r > 0.985 ? '·' : ' ', grey(3), 0);
          continue;
        }
        const top = this.sample(ux, uy * 2 - 0.5), bot = this.sample(ux, uy * 2 + 0.5);
        let q = (top + bot) / 2 * gain;
        q += Math.sin(t * 2.1 + ix * 0.7 + iy * 1.3) * 0.022;
        const db = iy - band;
        if (db > -3 && db < 0) q *= 1 + (3 + db) * 0.07;
        q = q < 0 ? 0 : q > 1 ? 1 : q;
        const fresh = reveal - iy;
        const g = GL[Math.min(GL.length - 1, (q * GL.length) | 0)];
        let fg = grey(q * 19 + 5), bg = q < 0.1 ? 0 : grey(q * 18 - 1);
        if (glow > 0.25) fg = rgb(Math.min(5, (q * 5) | 0), Math.min(5, 1 + ((q * 6) | 0)), Math.min(5, 1 + ((q * 5) | 0)));
        if (fresh < 2.5 && age < 3) { fg = fresh < 1.2 ? 15 : 10; bg = fresh < 1.2 ? rgb(0, 2, 0) : rgb(0, 1, 0); }
        // where the two samples differ a lot, a half block keeps the edge sharp
        const diff = (top - bot) * gain;
        if ((diff > 0.2 || diff < -0.2) && glow <= 0.25 && !(fresh < 2.5 && age < 3)) {
          v.put(x, y, 0x2580, grey(Math.min(1, top * gain) * 21 + 1), grey(Math.min(1, bot * gain) * 21 + 1));
          continue;
        }
        v.put(x, y, g, fg, bg);
      }
    }
    // the beam itself
    if (reveal < ph) for (let x = 0; x < pw; x++) v.put(px + x, py + Math.ceil(reveal), '▀', 10, 0);

    // captions in the side margins when there is room
    if (px >= 12 && H >= 14 && age > 2.6) {
      const c = grey(9);
      v.text(1, H - 3, 'CAMERA 1', c, -1);
      v.text(1, H - 2, `${pw}x${ph} CELLS`, c, -1);
      if (t % 1 < 0.6) v.put(W - 9, 1, '●', 9, 0);
      v.text(W - 7, 1, 'ON AIR', c, -1);
    }
  },
};
