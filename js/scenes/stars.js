// Channel: flying through stars. Steer with the pointer, hold it down for warp.
import { rgb, grey } from '../screen.js';

const BITS = [1, 2, 4, 64, 8, 16, 32, 128];
const MAX = 700;
const sx = new Float32Array(MAX), sy = new Float32Array(MAX), sz = new Float32Array(MAX);
const tint = new Uint8Array(MAX);
// brightness ramps: white, blue, amber, red
const RAMPS = [
  [grey(6), grey(10), grey(15), grey(20), 15],
  [rgb(0, 0, 2), rgb(1, 1, 3), rgb(2, 3, 4), rgb(3, 4, 5), rgb(4, 5, 5)],
  [rgb(1, 1, 0), rgb(2, 2, 0), rgb(4, 3, 1), rgb(5, 4, 2), rgb(5, 5, 4)],
  [rgb(1, 0, 0), rgb(2, 1, 1), rgb(4, 1, 1), rgb(5, 2, 2), rgb(5, 4, 3)],
];
const WARP = [rgb(0, 0, 2), rgb(0, 1, 4), rgb(0, 3, 5), rgb(2, 5, 5), 15];

let W = 0, H = 0, mask, col, pri;
let warp = 0, hx = 0, hy = 0, made = false;

function spawn(i, far) {
  sx[i] = (Math.random() - 0.5) * 2.4;
  sy[i] = (Math.random() - 0.5) * 2.4;
  sz[i] = far ? 0.8 + Math.random() * 0.2 : 0.05 + Math.random() * 0.95;
  const r = Math.random();
  tint[i] = r < 0.55 ? 0 : r < 0.78 ? 1 : r < 0.92 ? 2 : 3;
}

function alloc(v) {
  W = v.cols; H = v.rows;
  mask = new Uint8Array(W * H); col = new Uint8Array(W * H); pri = new Uint8Array(W * H);
  if (!made) { for (let i = 0; i < MAX; i++) spawn(i, false); made = true; }
}

function dot(x, y, c, p) {
  if (x < 0 || y < 0 || x >= W * 2 || y >= H * 4) return;
  const o = (y >> 2) * W + (x >> 1);
  mask[o] |= BITS[(x & 1) * 4 + (y & 3)];
  if (p >= pri[o]) { pri[o] = p; col[o] = c; }
}

export default {
  id: 'stars', title: 'STARFIELD',
  init(v) { alloc(v); },
  frame(v, t, dt, ptr) {
    if (v.cols !== W || v.rows !== H) alloc(v);
    if (!W || !H) return;
    const goal = ptr.inside && ptr.down ? 1 : 0;
    warp += (goal - warp) * Math.min(1, dt * (goal ? 1.8 : 2.6));
    let tx = Math.sin(t * 0.23) * 0.35, ty = Math.sin(t * 0.31) * 0.25;
    if (ptr.inside) { tx = ptr.fx / W * 2 - 1; ty = ptr.fy / H * 2 - 1; }
    const k = Math.min(1, dt * 2.5);
    hx += (tx - hx) * k; hy += (ty - hy) * k;

    mask.fill(0); pri.fill(0);
    const DW = W * 2, DH = H * 4;
    const cx = DW / 2 + hx * DW * 0.3, cy = DH / 2 + hy * DH * 0.3;
    const f = Math.max(DW, DH) * 0.32;
    const count = Math.max(90, Math.min(MAX, (W * H / 5) | 0));
    const speed = 0.2 + warp * warp * 1.5;
    const tail = speed * (0.05 + warp * 0.11);

    // faint distant dust that only shifts with steering
    for (let i = 0; i < count / 2; i++) {
      const x = ((i * 97.13) % 1 + (i * 0.6180339) % 1) % 1, y = (i * 0.7548776) % 1;
      dot(Math.round(x * (DW * 1.3) - DW * 0.15 - hx * DW * 0.08), Math.round(y * (DH * 1.3) - DH * 0.15 - hy * DH * 0.08), grey(4 + (i % 3)), 1);
    }

    for (let i = 0; i < count; i++) {
      sz[i] -= speed * dt;
      // turning: the whole field slides against the steering
      sx[i] -= hx * dt * 0.12; sy[i] -= hy * dt * 0.12;
      if (sz[i] <= 0.04) spawn(i, true);
      let z = sz[i];
      const x = cx + sx[i] * f / z, y = cy + sy[i] * f / z;
      if (x < -DW * 0.1 || x > DW * 1.1 || y < -DH * 0.1 || y > DH * 1.1) { spawn(i, warp > 0.3 || Math.random() < 0.7); continue; }
      const near = 1 - z;
      const level = Math.max(0, Math.min(4, (near * 5.3) | 0));
      const ramp = warp > 0.4 && tint[i] < 2 ? WARP : RAMPS[tint[i]];
      const z2 = z + tail;
      const x2 = cx + sx[i] * f / z2, y2 = cy + sy[i] * f / z2;
      const n = Math.min(160, Math.ceil(Math.max(Math.abs(x - x2), Math.abs(y - y2))));
      for (let s = 0; s < n; s++) {
        const q = s / n; // 0 at the tail
        const lv = Math.max(0, level - ((1 - q) * 3 | 0));
        dot(Math.round(x2 + (x - x2) * q), Math.round(y2 + (y - y2) * q), ramp[lv], 2 + lv);
      }
      const ix = Math.round(x), iy = Math.round(y);
      dot(ix, iy, ramp[level], 3 + level);
      if (z < 0.4) { dot(ix + 1, iy, ramp[level], 3 + level); dot(ix, iy + 1, ramp[level], 3 + level); dot(ix + 1, iy + 1, ramp[level], 3 + level); }
      if (z < 0.16 && warp < 0.3) {
        dot(ix - 1, iy, ramp[3], 6); dot(ix + 2, iy + 1, ramp[3], 6); dot(ix, iy - 1, ramp[3], 6); dot(ix + 1, iy + 2, ramp[3], 6);
      }
    }

    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const o = y * W + x;
      if (mask[o]) v.put(x, y, 0x2800 + mask[o], col[o], 0);
      else v.put(x, y, ' ', 7, 0);
    }

    if (W >= 34 && H >= 10) {
      const n = Math.round(warp * 10);
      const s = 'SPEED ' + (speed / 0.2).toFixed(1) + 'x';
      v.text(3, H - 1, s, warp > 0.4 ? 14 : grey(10), 0);
      if (warp > 0.02) v.text(5 + s.length, H - 1, '█'.repeat(n) + '░'.repeat(10 - n), rgb(0, 3, 5), 0);
      else v.text(5 + s.length, H - 1, 'hold to warp', grey(9), 0);
    }
  },
};
