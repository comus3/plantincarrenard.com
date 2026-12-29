// Storm: a night city under slanting rain, with lightning. The pointer sets the wind.
import { rgb, grey } from '../screen.js';

const DOTS = [[0x01, 0x08], [0x02, 0x10], [0x04, 0x20], [0x40, 0x80]];
const rnd = (a, b) => a + Math.random() * (b - a);

export default {
  id: 'storm', title: 'STORM',
  init(v) {
    const W = this.W = v.cols, H = this.H = v.rows;
    this.street = H - Math.max(2, Math.round(H * 0.14));
    const street = this.street;
    // skyline: a far layer then a near layer
    this.roof = new Int16Array(W).fill(street);
    this.layers = [0, 1].map((near) => {
      const list = [];
      let x = near ? -2 : 0;
      while (x < W) {
        const w = Math.round(rnd(near ? 6 : 4, near ? 11 : 9));
        const h = Math.max(2, Math.round(H * (near ? rnd(0.16, 0.42) : rnd(0.3, 0.6))));
        const b = { x, w, top: street - h, lit: new Uint8Array(w * h), antenna: Math.random() < 0.35, steps: Math.random() < 0.3 };
        for (let i = 0; i < b.lit.length; i++) b.lit[i] = Math.random() < (near ? 0.28 : 0.16) ? 1 + ((Math.random() * 5) | 0) : 0;
        list.push(b);
        for (let i = Math.max(0, x); i < Math.min(W, x + w); i++) this.roof[i] = Math.min(this.roof[i], b.top);
        x += w + (near ? Math.round(rnd(0, 3)) : Math.round(rnd(-1, 1)));
      }
      return list;
    });
    const n = this.n = Math.round(W * H / 11);
    this.rx = new Float32Array(n); this.ry = new Float32Array(n); this.rs = new Float32Array(n); this.rend = new Float32Array(n);
    for (let i = 0; i < n; i++) { this.drop(i); this.ry[i] = rnd(0, H); }
    this.splash = Array.from({ length: 60 }, () => ({ x: 0, y: 0, age: 9 }));
    this.sp = 0;
    this.wind = 0.35;
    this.flash = 0; this.bolt = new Uint8Array(W * H); this.boltAge = 9; this.next = 1.6; this.was = false; this.pend = null;
  },

  pointer(e) { if (e.type === 'down') this.pend = { x: e.fx, y: e.fy }; },

  drop(i) {
    const near = Math.random() < 0.45;
    this.ry[i] = -rnd(0, this.H * 0.3);
    this.rx[i] = rnd(-0.2, 1.2) * this.W;
    this.rs[i] = (near ? rnd(1.3, 1.7) : rnd(0.7, 1)) * (this.H * 0.6 + 8);
    // where this drop lands: in the street, or for some on a rooftop
    this.rend[i] = near ? rnd(this.street, this.H) : -1;
  },

  strike(x, y) {
    const { W, H, bolt } = this;
    bolt.fill(0);
    this.boltAge = 0; this.flash = 1;
    const plot = (px, py) => {
      const ix = Math.floor(px * 2), iy = Math.floor(py * 4);
      if (ix >= 0 && iy >= 0 && ix < W * 2 && iy < H * 4) bolt[(iy >> 2) * W + (ix >> 1)] |= DOTS[iy & 3][ix & 1];
    };
    const seg = (x0, y0, x1, y1, rough, thick) => {
      if (rough > 0.7) {
        const mx = (x0 + x1) / 2 + rnd(-rough, rough), my = (y0 + y1) / 2 + rnd(-rough, rough) * 0.2;
        seg(x0, y0, mx, my, rough * 0.55, thick); seg(mx, my, x1, y1, rough * 0.55, thick);
        if (thick && Math.random() < 0.35) seg(mx, my, mx + rnd(-1, 1) * H * 0.4, my + rnd(0.08, 0.3) * H, rough * 0.55, false);
        return;
      }
      const n = Math.ceil(Math.max(Math.abs(x1 - x0) * 2, Math.abs(y1 - y0) * 4)) + 1;
      for (let i = 0; i <= n; i++) {
        const px = x0 + (x1 - x0) * i / n, py = y0 + (y1 - y0) * i / n;
        plot(px, py);
        if (thick) plot(px + 0.5, py);
      }
    };
    seg(x + rnd(-0.15, 0.15) * W, 0, x, y, Math.max(3, H * 0.22), true);
  },

  frame(v, t, dt, ptr) {
    if (v.cols !== this.W || v.rows !== this.H) this.init(v);
    const { W, H, street, bolt } = this;
    dt = Math.min(dt, 0.05);
    const click = this.pend || (ptr.down && !this.was ? { x: ptr.fx, y: ptr.fy } : null);
    this.was = ptr.down; this.pend = null;

    // wind, in cell widths per row fallen
    const target = ptr.inside ? (ptr.fx / W - 0.5) * 3 : 0.45 + Math.sin(t * 0.23) * 0.45;
    this.wind += (target - this.wind) * (1 - Math.exp(-dt * 2.5));
    const wind = this.wind;

    this.next -= dt;
    if (click) {
      const cx = Math.max(0, Math.min(W - 1, click.x | 0));
      this.strike(click.x, this.roof[cx]); this.next = rnd(4, 8);
    } else if (this.next <= 0) {
      const cx = (rnd(0.1, 0.9) * W) | 0;
      this.strike(cx + 0.5, this.roof[cx]); this.next = rnd(3.5, 9);
    }
    this.boltAge += dt;
    this.flash = Math.max(0, this.flash - dt * 2.6);
    // a second flicker just after the strike
    const a = this.boltAge;
    const light = a < 0.09 ? 1 : a < 0.15 ? 0.2 : a < 0.24 ? 0.8 : this.flash * 0.6;
    const sky = light > 0.75 ? rgb(2, 2, 3) : light > 0.35 ? rgb(1, 1, 2) : light > 0.12 ? rgb(0, 0, 1) : 0;

    // sky and clouds
    const deck = Math.max(2, H * 0.24);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let ch = 32, fg = 0;
        if (y < deck) {
          const u = x - t * wind * 2.2;
          const n = Math.sin(u * 0.13 + y * 0.7) + Math.sin(u * 0.29 - y * 1.3 + 2) + Math.sin(u * 0.061 + 4) - y / deck * 2.4;
          if (n > 0.9) { ch = 0x2593; fg = grey(2 + light * 9); } else if (n > 0.2) { ch = 0x2592; fg = grey(2 + light * 10); } else if (n > -0.6) { ch = 0x2591; fg = grey(4 + light * 11); }
        }
        v.put(x, y, ch, fg, sky);
      }
    }

    // bolt, behind the buildings
    if (a < 0.45 && !(a > 0.1 && a < 0.15)) {
      const col = a < 0.1 ? 15 : a < 0.28 ? rgb(5, 5, 3) : rgb(2, 2, 4);
      for (let k = 0; k < bolt.length; k++) if (bolt[k]) v.put(k % W, (k / W) | 0, 0x2800 + bolt[k], col, sky);
    }

    this.city(v, t, dt, light);

    // street and reflections
    for (let y = street; y < H; y++) {
      const d = y - street;
      for (let x = 0; x < W; x++) {
        if (d === 0) { v.put(x, y, '▀', light > 0.4 ? grey(14) : grey(6), 0); continue; }
        const sx = x + Math.round(Math.sin(t * 3 + y * 2.1 + x * 0.2) * 0.8);
        const lit = this.lightAt(sx, street - 1 - d * 2) || this.lightAt(sx, street - 2 - d * 2);
        const rip = Math.sin(x * 0.7 + t * 2.2 + y * 3) + Math.sin(x * 0.31 - t * 1.4);
        const bg = light > 0.5 ? rgb(1, 1, 2) : 0;
        if (lit) v.put(x, y, rip > 0 ? '~' : '=', rip > 0.8 ? rgb(4, 3, 0) : rgb(2, 1, 0), bg);
        else v.put(x, y, rip > 1.1 ? '~' : rip > 0.7 ? '-' : ' ', light > 0.4 ? rgb(3, 3, 5) : rgb(0, 1, 2), bg);
      }
    }

    // rain
    const slant = wind > 1.1 ? '\\' : wind > 0.3 ? '\\' : wind < -0.3 ? '/' : '|';
    for (let i = 0; i < this.n; i++) {
      const s = this.rs[i], near = this.rend[i] >= 0;
      this.ry[i] += s * dt;
      this.rx[i] += s * dt * wind;
      const x = this.rx[i], y = this.ry[i];
      const ix = Math.floor(x), iy = Math.floor(y);
      const end = near ? this.rend[i] : (ix >= 0 && ix < W ? this.roof[ix] : street);
      if (y >= end) {
        if (ix >= 0 && ix < W && (near || Math.random() < 0.3)) {
          const p = this.splash[this.sp++ % this.splash.length];
          p.x = ix; p.y = Math.min(H - 1, Math.floor(end) - (near ? 0 : 1)); p.age = 0;
        }
        this.drop(i);
        // start upwind so both sides stay wet
        this.rx[i] -= wind * this.H * 0.6;
        continue;
      }
      if (ix < 0 || ix >= W || iy < 0) continue;
      const col = light > 0.4 ? (near ? 15 : grey(17)) : near ? rgb(2, 3, 5) : rgb(1, 1, 3);
      this.over(v, ix, iy, near ? slant : (Math.abs(wind) < 0.3 ? ':' : slant), col);
    }
    for (const p of this.splash) {
      if (p.age > 0.3) continue;
      p.age += dt;
      const col = light > 0.4 ? 15 : rgb(3, 4, 5);
      if (p.age < 0.08) this.over(v, p.x, p.y, '•', col);
      else if (p.age < 0.17) { this.over(v, p.x - 1, p.y, '`', col); this.over(v, p.x + 1, p.y, '´', col); }
      else { this.over(v, p.x - 2, p.y, '.', col); this.over(v, p.x + 2, p.y, '.', col); }
    }

    if (ptr.inside && H > 12 && W > 30) {
      const n = Math.min(5, Math.round(Math.abs(wind) * 3.3));
      v.text(1, H - 1, ' WIND ' + (wind < 0 ? '<' : '>').repeat(n).padEnd(5) + ' ', grey(16), grey(3));
    }
  },

  // draw a glyph keeping the background already there
  over(v, x, y, ch, fg) {
    if (x < 0 || x >= v.cols || y < 0 || y >= v.rows) return;
    v.text(x, y, ch, fg, -1);
  },

  lightAt(x, y) {
    for (let l = 1; l >= 0; l--) {
      for (const b of this.layers[l]) {
        if (x < b.x || x >= b.x + b.w || y < b.top || y >= this.street) continue;
        const i = x - b.x, j = y - b.top;
        return i > 0 && i < b.w - 1 && j > 0 && b.lit[j * b.w + i] > 0 && (i % (l ? 2 : 1)) === (l ? 1 : 0);
      }
    }
    return false;
  },

  city(v, t, dt, light) {
    const { street } = this;
    for (let l = 0; l < 2; l++) {
      const near = l === 1;
      // in a flash the buildings turn into black shapes
      const wall = light > 0.4 ? 0 : grey(near ? 3 : 1);
      const edge = light > 0.4 ? grey(5) : grey(near ? 9 : 5);
      for (const b of this.layers[l]) {
        if (Math.random() < dt * 0.25) {
          const i = (Math.random() * b.lit.length) | 0;
          b.lit[i] = b.lit[i] ? 0 : 1 + ((Math.random() * 5) | 0);
        }
        for (let y = b.top; y < street; y++) {
          const j = y - b.top;
          for (let i = 0; i < b.w; i++) {
            let ch = ' ', fg = edge;
            if (j === 0) { ch = b.steps && (i < 2 || i >= b.w - 2) ? '▄' : '▀'; }
            else if (i === 0) ch = '▌';
            else if (i === b.w - 1) ch = '▐';
            else if (near ? i % 2 === 1 && j % 2 === 1 : j % 2 === 1) {
              const lit = b.lit[j * b.w + i];
              ch = near ? '■' : '·';
              fg = !lit ? (near ? grey(5) : grey(3)) : lit === 5 ? rgb(2, 4, 5) : near ? (lit > 2 ? rgb(5, 4, 1) : rgb(5, 5, 3)) : rgb(3, 2, 0);
              if (light > 0.4 && !lit) fg = grey(3);
            }
            const roofLine = j === 0 && b.steps && (i < 2 || i >= b.w - 2);
            if (roofLine) v.text(b.x + i, y, ch, wall, -1);
            else v.put(b.x + i, y, ch, fg, wall);
          }
        }
        if (b.antenna && b.top > 3) {
          const x = b.x + (b.w >> 1);
          v.text(x, b.top - 1, '┴', edge, -1);
          v.text(x, b.top - 2, '│', edge, -1);
          const on = (t + b.x * 0.37) % 1.8 < 0.35;
          v.text(x, b.top - 3, on ? '●' : '·', on ? 9 : grey(8), -1);
        }
      }
    }
  },
};
