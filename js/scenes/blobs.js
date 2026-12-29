// Channel: a lava lamp. Half blocks give square pixels, dithering smooths the colours.
// One blob of wax follows the pointer.

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const N = 8;
// palettes: liquid dark, liquid glow, wax rim, wax body, wax core (r g b in 0..5)
const PALS = [
  [[0, 0, 1], [1, 0, 1], [3, 0, 1], [5, 1, 0], [5, 4, 0]],
  [[0, 0, 1], [0, 0, 2], [2, 0, 3], [5, 0, 3], [5, 3, 4]],
  [[0, 0, 0], [0, 1, 1], [0, 2, 1], [1, 4, 0], [4, 5, 1]],
];
const LUT = new Float32Array(256 * 3);
const bx = new Float32Array(N + 1), by = new Float32Array(N + 1), br = new Float32Array(N + 1);
const stop = new Float32Array(15);
let mx = 0, my = 0, mr = 0;

function palette(t) {
  const slot = t / 16, i = Math.floor(slot) % PALS.length, j = (i + 1) % PALS.length;
  let e = Math.max(0, (slot % 1 - 0.75) * 4);
  e = e * e * (3 - 2 * e);
  for (let s = 0; s < 5; s++) for (let c = 0; c < 3; c++) stop[s * 3 + c] = PALS[i][s][c] + (PALS[j][s][c] - PALS[i][s][c]) * e;
  // field value 0..2 mapped on 256 entries; the wax surface is at 1
  const at = [0, 0.96, 1.04, 1.45, 2];
  let s = 0;
  for (let n = 0; n < 256; n++) {
    const f = n / 127.5;
    while (s < 3 && f > at[s + 1]) s++;
    let q = Math.min(1, (f - at[s]) / (at[s + 1] - at[s]));
    if (s === 0) q *= q * q;
    for (let c = 0; c < 3; c++) LUT[n * 3 + c] = stop[s * 3 + c] + (stop[(s + 1) * 3 + c] - stop[s * 3 + c]) * q;
  }
}

let field = new Float32Array(0);

export default {
  id: 'blobs', title: 'LAVA',
  init(v) { mr = 0; field = new Float32Array(v.cols * v.rows * 2); },
  frame(v, t, dt, ptr) {
    const W = v.cols, H = v.rows * 2;
    if (!W || !H) return;
    if (field.length !== W * H) field = new Float32Array(W * H);
    palette(t);
    // everything in pixel units of one cell width
    const m = Math.sqrt(W * H);
    for (let i = 0; i < N; i++) {
      const p = i * 2.399, sp = 0.13 + (i % 4) * 0.035;
      const rise = Math.sin(t * sp * 1.7 + p * 2.3);
      bx[i] = W * ((i + 0.5) / N) + Math.sin(t * sp + p) * W * 0.13;
      by[i] = H * (0.5 + 0.43 * rise);
      br[i] = m * (0.066 + 0.036 * ((i * 5) % 3) / 2 + 0.012 * Math.sin(t * 0.8 + p)) * (W > H * 1.6 ? 1.15 : 1);
    }
    const k = Math.min(1, dt * 5);
    if (ptr.inside) {
      if (mr < 0.2) { mx = ptr.fx; my = ptr.fy * 2; }
      mx += (ptr.fx - mx) * k; my += (ptr.fy * 2 - my) * k;
    }
    mr += ((ptr.inside ? m * (ptr.down ? 0.2 : 0.13) : 0) - mr) * Math.min(1, dt * 3);
    bx[N] = mx; by[N] = my; br[N] = mr;

    const pool = H * 0.05;
    for (let y = 0; y < H; y++) {
      // wax resting at the bottom and a little stuck at the top
      const a = (H - y + pool * 0.2), b = (y + pool * 1.4);
      const base = (pool * pool * 1.5) / (a * a) + (pool * pool * 0.7) / (b * b);
      for (let x = 0; x < W; x++) {
        let f = base * (1 + 0.25 * Math.sin(x * 0.35 + t * 0.6) * Math.sin(x * 0.13 - t * 0.4));
        for (let i = 0; i <= N; i++) {
          const dx = x + 0.5 - bx[i], dy = y + 0.5 - by[i];
          const q = (br[i] * br[i]) / (dx * dx + dy * dy + 0.5);
          f += q * Math.sqrt(q);
        }
        // compress the far end so big merged blobs keep some shading
        field[y * W + x] = f > 1 ? 1 + (1 - 1 / f) : f;
      }
    }

    for (let y = 0; y < v.rows; y++) {
      for (let x = 0; x < W; x++) {
        let top = 0, bot = 0;
        for (let h = 0; h < 2; h++) {
          const py = y * 2 + h, o = py * W + x;
          const f = field[o];
          const n = Math.min(255, (f * 127.5) | 0) * 3;
          // light from above-left on the wax surface
          let lit = 0;
          if (f > 1) {
            const up = py > 0 ? field[o - W] : f, left = x > 0 ? field[o - 1] : f;
            lit = Math.max(-0.7, Math.min(1.4, (f - up) * 6 + (f - left) * 3)) * Math.max(0, 1 - (f - 1) * 1.6);
          }
          const d = 0.5 + ((BAYER[(py & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5) * (f > 1 ? 0.85 : 0.6);
          // the bulb under the lamp warms the liquid near the bottom
          const warm = f < 1 ? Math.max(0, py / H - 0.66) * 3.2 * (1 - f) : 0;
          let r = LUT[n] + lit + warm + d, g = LUT[n + 1] + lit * 0.8 + d, b = LUT[n + 2] + lit * 0.5 + d;
          r = r < 0 ? 0 : r > 5 ? 5 : r | 0;
          g = g < 0 ? 0 : g > 5 ? 5 : g | 0;
          b = b < 0 ? 0 : b > 5 ? 5 : b | 0;
          const c = 16 + 36 * r + 6 * g + b;
          if (h) bot = c; else top = c;
        }
        v.put(x, y, 0x2580, top, bot);
      }
    }
  },
};
