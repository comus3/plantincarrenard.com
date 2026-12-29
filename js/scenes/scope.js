// Channel: an oscilloscope. XY figure plus both traces, all in braille dots.
// The numbers on screen are the ones being drawn: the sweep is 1 s wide.
import { rgb, grey } from '../screen.js';

const TAU = Math.PI * 2;
const BITS = [1, 2, 4, 64, 8, 16, 32, 128];
const FIGS = [[3, 2], [5, 4], [1, 2], [3, 4], [5, 6], [1, 1], [7, 4], [2, 3]];
const HOLD = 6, MORPH = 2.5;
const GRID = rgb(0, 1, 0), AXIS = rgb(0, 2, 0), DIM = rgb(0, 3, 1), MID = rgb(1, 5, 1), HOT = rgb(4, 5, 4);
const CH2 = rgb(5, 4, 0), CH1 = rgb(0, 4, 5);

let W = 0, H = 0, mask, col, pri;
let fx = 3, fy = 2, phase = 0.25;

function alloc(v) {
  W = v.cols; H = v.rows;
  mask = new Uint8Array(W * H); col = new Uint8Array(W * H); pri = new Uint8Array(W * H);
}

function dot(x, y, c, p) {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= W * 2 || y >= H * 4) return;
  const o = (y >> 2) * W + (x >> 1);
  mask[o] |= BITS[(x & 1) * 4 + (y & 3)];
  if (p >= pri[o]) { pri[o] = p; col[o] = c; }
}

function line(x0, y0, x1, y1, c, p) {
  const n = Math.min(400, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))) || 1;
  for (let i = 0; i <= n; i++) dot(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, c, p);
}

// graticule in dot coordinates: dotted divisions, ticked centre lines
function graticule(x, y, w, h, nx, ny) {
  for (let i = 0; i <= nx; i++) {
    const X = Math.round(x + w * i / nx), mid = i * 2 === nx;
    for (let j = 0; j <= h; j += mid ? 2 : 4) dot(X, y + j, mid ? AXIS : GRID, 1);
  }
  for (let i = 0; i <= ny; i++) {
    const Y = Math.round(y + h * i / ny), mid = i * 2 === ny;
    for (let j = 0; j <= w; j += mid ? 2 : 4) dot(x + j, Y, mid ? AXIS : GRID, 1);
  }
}

export default {
  id: 'scope', title: 'SCOPE',
  init(v) { alloc(v); },
  frame(v, t, dt, ptr) {
    if (v.cols !== W || v.rows !== H) alloc(v);
    if (!W || !H) return;
    // parameters: a tour of figures, or whatever the pointer says
    let tfx, tfy, tph;
    if (ptr.inside) {
      const u = Math.max(0, Math.min(0.999, ptr.fx / W)), q = Math.max(0, Math.min(1, ptr.fy / H));
      tfx = 1 + u * 6; tfy = 2;
      // settle on whole and half ratios so figures can close
      const near = Math.round(tfx * 2) / 2, d = tfx - near;
      tfx = near + Math.sign(d) * Math.max(0, Math.abs(d) - 0.08) * 1.47;
      tph = q;
    } else {
      const slot = t / (HOLD + MORPH), i = Math.floor(slot) % FIGS.length, into = (slot % 1) * (HOLD + MORPH);
      let e = into > HOLD ? (into - HOLD) / MORPH : 0;
      e = e * e * (3 - 2 * e);
      const a = FIGS[i], b = FIGS[(i + 1) % FIGS.length];
      tfx = a[0] + (b[0] - a[0]) * e; tfy = a[1] + (b[1] - a[1]) * e;
      tph = (t * 0.07) % 1;
    }
    const k = Math.min(1, dt * 6);
    fx += (tfx - fx) * k; fy += (tfy - fy) * k;
    let dp = tph - phase; dp -= Math.round(dp);
    phase = (phase + dp * k + 1) % 1;

    mask.fill(0); pri.fill(0);
    const text = H >= 9;
    const top = text ? 1 : 0, bot = text ? 1 : 0;
    const rows = H - top - bot;
    const side = W * 8 > rows * 16 * 1.45; // traces beside the XY figure, else below
    let xw, xh, x0, y0, tx, ty, tw, th;
    if (side) {
      // XY screen square in pixels: braille dots are square
      const s = Math.min(rows * 4, Math.round(W * 2 * 0.55)) - 2;
      xw = s; xh = s; x0 = 2; y0 = top * 4 + ((rows * 4 - s) >> 1);
      tx = x0 + s + 6; tw = W * 2 - tx - 2; ty = y0; th = s;
    } else {
      const s = Math.min(W * 2 - 4, Math.round(rows * 4 * 0.62));
      xw = s; xh = s; x0 = (W * 2 - s) >> 1; y0 = top * 4 + 1;
      tx = 2; tw = W * 2 - 5; ty = y0 + s + 5; th = (H - bot) * 4 - ty - 2;
    }
    graticule(x0, y0, xw, xh, 8, 8);
    const half = th / 2 - 2;
    const trace = th >= 12 && tw >= 12;
    if (trace) { graticule(tx, ty, tw, half, 10, 4); graticule(tx, ty + half + 4, tw, half, 10, 4); }

    const cx = x0 + xw / 2, cy = y0 + xh / 2, A = xw * 0.44;
    const ph = phase * TAU;
    const steps = Math.min(2400, Math.max(200, Math.ceil(A * Math.max(fx, fy) * 7)));
    let ox = cx + A * Math.sin(ph), oy = cy;
    for (let i = 1; i <= steps; i++) {
      const s = i / steps;
      const x = cx + A * Math.sin(TAU * fx * s + ph), y = cy - A * Math.sin(TAU * fy * s);
      line(ox, oy, x, y, MID, 3);
      ox = x; oy = y;
    }
    // the beam, running round the figure once every 4 s
    const beam = (t / 4) % 1;
    for (let i = 0; i < 40; i++) {
      const s = beam - i * 0.0016;
      const x = cx + A * Math.sin(TAU * fx * s + ph), y = cy - A * Math.sin(TAU * fy * s);
      const c = i < 14 ? 15 : HOT;
      dot(x, y, c, 6 - (i > 13 ? 1 : 0));
      if (i < 6) { dot(x + 1, y, 15, 6); dot(x, y + 1, 15, 6); dot(x - 1, y, 15, 6); dot(x, y - 1, 15, 6); }
    }
    if (trace) {
      for (let ch = 0; ch < 2; ch++) {
        const mid = ty + ch * (half + 4) + half / 2, amp = half * 0.44;
        const c = ch ? CH2 : CH1;
        let last = 0;
        for (let i = 0; i <= tw; i++) {
          const s = i / tw;
          const y = mid - amp * Math.sin(TAU * (ch ? fy * s : fx * s) + (ch ? 0 : ph));
          if (i) line(tx + i - 1, last, tx + i, y, c, 3);
          last = y;
        }
        const s = beam;
        const y = mid - amp * Math.sin(TAU * (ch ? fy * s : fx * s) + (ch ? 0 : ph));
        const x = tx + s * tw;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) dot(x + i, y + j, 15, 7);
      }
    }

    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const o = y * W + x;
      if (mask[o]) v.put(x, y, 0x2800 + mask[o], col[o], 0);
      else v.put(x, y, ' ', 7, 0);
    }

    if (text) {
      const deg = Math.round(phase * 360) % 360;
      const wide = W >= 50;
      let x = v.text(3, 0, 'CH1 ', CH1, 0);
      x = v.text(x, 0, fx.toFixed(2) + ' Hz', grey(16), 0);
      x = v.text(x + 2, 0, 'CH2 ', CH2, 0);
      v.text(x, 0, fy.toFixed(2) + ' Hz', grey(16), 0);
      if (wide) v.right(0, 'PHASE ' + String(deg).padStart(3) + ' deg', DIM, 0, 3);
      v.text(3, H - 1, wide ? 'XY MODE   SWEEP 100 ms/div' : '100 ms/div', DIM, 0);
      if (!wide) v.right(H - 1, 'PHASE ' + String(deg).padStart(3) + ' deg', DIM, 0, 3);
    } else if (W >= 30) {
      v.right(0, fx.toFixed(1) + ':' + fy.toFixed(1), DIM, 0, 1);
    }
  },
};
