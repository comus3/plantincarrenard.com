// Channel: a shaded torus, z-buffered into ASCII. The pointer tilts it and moves the lamp.
import { rgb, grey } from '../screen.js';

const RAMP = [...'.,-~:;=!*#$@'].map((c) => c.charCodeAt(0));
const TAU = Math.PI * 2;
const R1 = 2, R2 = 0.95;

let W = 0, H = 0, zbuf, lum, hue;
let ax = 0.9, az = 0, lx = -0.5, ly = 0.7;

function alloc(v) {
  W = v.cols; H = v.rows;
  zbuf = new Float32Array(W * H);
  lum = new Float32Array(W * H);
  hue = new Float32Array(W * H);
}

// base colour around the ring: six cube steps blended
function colour(h, l, spec, dx, dy) {
  const r = 0.55 + 0.45 * Math.cos(h), g = 0.55 + 0.45 * Math.cos(h - 2.09), b = 0.55 + 0.45 * Math.cos(h - 4.19);
  const k = 0.3 + 0.7 * l, d = (((dx & 1) * 2 + (dy & 1) * 3) & 3) / 4 - 0.375;
  const ch = (c) => Math.max(0, Math.min(5, Math.round((c * k + spec) * 5 + d * 0.7)));
  return rgb(ch(r), ch(g), ch(b));
}

export default {
  id: 'donut', title: 'TORUS',
  init(v) { alloc(v); },
  frame(v, t, dt, ptr) {
    if (v.cols !== W || v.rows !== H) alloc(v);
    if (!W || !H) return;
    const k = Math.min(1, dt * 4);
    let tx, ty, tax, taz;
    if (ptr.inside) {
      tx = (ptr.fx / W) * 2 - 1; ty = 1 - (ptr.fy / H) * 2;
      tax = ty * 1.5 + 0.5; taz = tx * 1.6;
      lx += (tx * 1.6 - lx) * k; ly += (ty * 1.6 - ly) * k;
      ax += (tax - ax) * k; az += (taz - az) * k;
    } else {
      lx += (-0.6 + 0.5 * Math.sin(t * 0.37) - lx) * k; ly += (0.7 - ly) * k;
      ax += dt * 0.83; az += dt * 0.37;
      ax %= TAU; az %= TAU;
    }
    zbuf.fill(0); lum.fill(-1);

    const ll = Math.hypot(lx, ly, 0.75), Lx = lx / ll, Ly = ly / ll, Lz = -0.75 / ll;
    // half vector for the highlight (viewer is at -z)
    const hl = Math.hypot(Lx, Ly, Lz - 1), Hx = Lx / hl, Hy = Ly / hl, Hz = (Lz - 1) / hl;

    const wpx = W * 8, hpx = H * 16, dist = 9;
    // focal length in pixels so the whole ring fits at any tilt
    const f = Math.min(wpx, hpx) * 0.5 * (dist - 1.6) / (R1 + R2) * (hpx > wpx ? 1.04 : 0.94);
    const rpx = f / dist;
    const nu = Math.min(520, Math.max(80, (TAU * (R1 + R2) * rpx / 4.5) | 0));
    const nv = Math.min(200, Math.max(36, (TAU * R2 * rpx / 4.5) | 0));
    const ca = Math.cos(ax), sa = Math.sin(ax), cz = Math.cos(az), sz = Math.sin(az);
    const spin = t * 0.5;

    for (let i = 0; i < nu; i++) {
      const u = (i / nu) * TAU, cu = Math.cos(u), su = Math.sin(u);
      for (let j = 0; j < nv; j++) {
        const w = (j / nv) * TAU, cw = Math.cos(w), sw = Math.sin(w);
        // point and normal, tilted about x then turned about z
        const r = R1 + R2 * cw;
        const x0 = r * cu, y0 = r * su, z0 = R2 * sw;
        const nx0 = cw * cu, ny0 = cw * su, nz0 = sw;
        const y1 = y0 * ca - z0 * sa, z1 = y0 * sa + z0 * ca;
        const ny1 = ny0 * ca - nz0 * sa, nz1 = ny0 * sa + nz0 * ca;
        const x = x0 * cz - y1 * sz, y = x0 * sz + y1 * cz;
        const inv = 1 / (z1 + dist);
        const px = ((wpx / 2 + x * f * inv) / 8) | 0, py = ((hpx / 2 - y * f * inv) / 16) | 0;
        if (px < 0 || py < 0 || px >= W || py >= H) continue;
        const o = py * W + px;
        if (inv <= zbuf[o]) continue;
        zbuf[o] = inv;
        const nx = nx0 * cz - ny1 * sz, ny = nx0 * sz + ny1 * cz;
        const d = nx * Lx + ny * Ly + nz1 * Lz;
        let s = nx * Hx + ny * Hy + nz1 * Hz;
        s = s > 0 ? s * s : 0; s *= s; s *= s; s *= s;
        lum[o] = Math.min(1, 0.12 + (d > 0 ? d * 0.78 : 0) + s * 0.6);
        hue[o] = u + spin + s * 0.001;
      }
    }

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const o = y * W + x, l = lum[o];
        if (l < 0) {
          // sparse twinkling backdrop
          const n = ((x * 73856093) ^ (y * 19349663)) >>> 0;
          if (n % 47 === 0) {
            const tw = Math.sin(t * 1.5 + (n % 628) / 100);
            v.put(x, y, tw > 0.85 ? '+' : '.', grey(3 + ((tw + 1) * 3 | 0)), 0);
          } else v.put(x, y, ' ', 7, 0);
          continue;
        }
        const spec = l > 0.85 ? (l - 0.85) * 4 : 0;
        const c = colour(hue[o], l, spec, x, y);
        v.put(x, y, RAMP[Math.min(RAMP.length - 1, (l * RAMP.length) | 0)], c, 0);
      }
    }
  },
};
