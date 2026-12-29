// Channel: wireframe solids in braille dots, morphing into one another.
import { rgb, grey } from '../screen.js';

const PHI = (1 + Math.sqrt(5)) / 2, IP = 1 / PHI;
const SEG = 120; // divides 6, 12 and 30 edges
const HOLD = 8.5, MORPH = 1.5, SLOT = HOLD + MORPH;

function solid(name, faces, verts) {
  const n = verts.map((p) => { const l = Math.hypot(...p); return p.map((c) => c / l); });
  let min = 9;
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) min = Math.min(min, d(n[i], n[j]));
  const edges = [];
  for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) if (d(n[i], n[j]) < min * 1.01) edges.push([n[i], n[j]]);
  // cut every edge into pieces so that all shapes have SEG segments
  const per = SEG / edges.length, segs = new Float32Array(SEG * 6);
  let o = 0;
  for (const [a, b] of edges) for (let s = 0; s < per; s++) {
    for (let e = 0; e < 2; e++) for (let c = 0; c < 3; c++) segs[o++] = a[c] + (b[c] - a[c]) * ((s + e) / per);
  }
  return { name, info: `V${n.length} E${edges.length} F${faces}`, segs, verts: n };
}

const signs = [-1, 1];
const cube = [], octa = [], icosa = [], dodeca = [];
for (const a of signs) {
  octa.push([a, 0, 0], [0, a, 0], [0, 0, a]);
  for (const b of signs) {
    icosa.push([0, a, b * PHI], [a, b * PHI, 0], [b * PHI, 0, a]);
    dodeca.push([0, a * IP, b * PHI], [a * IP, b * PHI, 0], [b * PHI, 0, a * IP]);
    for (const c of signs) { cube.push([a, b, c]); dodeca.push([a, b, c]); }
  }
}
const SOLIDS = [
  solid('CUBE', 6, cube),
  solid('ICOSAHEDRON', 20, icosa),
  solid('OCTAHEDRON', 8, octa),
  solid('DODECAHEDRON', 12, dodeca),
  solid('TETRAHEDRON', 4, [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]),
];

// near to far
const SHADES = [rgb(4, 5, 5), rgb(1, 5, 5), rgb(0, 4, 5), rgb(0, 3, 4), rgb(0, 2, 4), rgb(1, 1, 3)];
const INNER = [rgb(5, 3, 5), rgb(5, 1, 4), rgb(4, 0, 4), rgb(3, 0, 3), rgb(2, 0, 3), rgb(1, 0, 2)];
const BITS = [1, 2, 4, 64, 8, 16, 32, 128];

let W = 0, H = 0, mask, col, pri;
let rx = 0.5, ry = 0, vx = 0.25, vy = 0.6, last = null;
const m = new Float32Array(9);

function alloc(v) {
  W = v.cols; H = v.rows;
  mask = new Uint8Array(W * H); col = new Uint8Array(W * H); pri = new Uint8Array(W * H);
}

function dot(x, y, c, p) {
  if (x < 0 || y < 0 || x >= W * 2 || y >= H * 4) return;
  const o = (y >> 2) * W + (x >> 1);
  mask[o] |= BITS[(x & 1) * 4 + (y & 3)];
  if (p > pri[o]) { pri[o] = p; col[o] = c; }
}

function line(x0, y0, x1, y1, c, p, step = 1) {
  const n = Math.min(600, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))) || 1;
  for (let i = 0; i <= n; i += step) dot(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), c, p);
}

function matrix(a, b) {
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
  m[0] = cb; m[1] = 0; m[2] = sb;
  m[3] = sa * sb; m[4] = ca; m[5] = -sa * cb;
  m[6] = -ca * sb; m[7] = sa; m[8] = ca * cb;
}

let px = 0, py = 0, pz = 0;
function project(x, y, z, scale, cx, cy) {
  const X = m[0] * x + m[1] * y + m[2] * z, Y = m[3] * x + m[4] * y + m[5] * z, Z = m[6] * x + m[7] * y + m[8] * z;
  const k = 3.4 / (3.4 + Z);
  px = cx + X * scale * k; py = cy - Y * scale * k; pz = Z;
}

function shape(A, B, e, scale, cx, cy, shades, base, thick) {
  for (let i = 0; i < SEG * 6; i += 6) {
    const a = A.segs, b = B.segs;
    project(a[i] + (b[i] - a[i]) * e, a[i + 1] + (b[i + 1] - a[i + 1]) * e, a[i + 2] + (b[i + 2] - a[i + 2]) * e, scale, cx, cy);
    const x0 = px, y0 = py, z0 = pz;
    project(a[i + 3] + (b[i + 3] - a[i + 3]) * e, a[i + 4] + (b[i + 4] - a[i + 4]) * e, a[i + 5] + (b[i + 5] - a[i + 5]) * e, scale, cx, cy);
    const z = (z0 + pz) / 2;
    const s = Math.max(0, Math.min(5, ((z + 1) * 3) | 0));
    line(x0, y0, px, py, shades[s], base - s);
    // near edges are drawn twice as thick
    if (thick && z < -0.15) line(x0 + 1, y0, px + 1, py, shades[s], base - s);
  }
}

export default {
  id: 'wire', title: 'WIREFRAME',
  init(v) { alloc(v); last = null; },
  frame(v, t, dt, ptr) {
    if (v.cols !== W || v.rows !== H) alloc(v);
    if (!W || !H) return;
    // drag spins with inertia, hovering steers the spin
    if (ptr.inside && ptr.down) {
      if (last && dt > 0) {
        const dx = (ptr.fx - last[0]) / W * 5, dy = (ptr.fy - last[1]) / H * 4;
        ry += dx; rx += dy;
        vy = Math.max(-6, Math.min(6, dx / dt)); vx = Math.max(-6, Math.min(6, dy / dt));
      }
      last = [ptr.fx, ptr.fy];
    } else {
      last = null;
      const tx = ptr.inside ? (ptr.fy / H - 0.5) * 4 : 0.35 + 0.2 * Math.sin(t * 0.31);
      const ty = ptr.inside ? (ptr.fx / W - 0.5) * 5 : 0.6;
      const k = Math.min(1, dt * 1.6);
      vx += (tx - vx) * k; vy += (ty - vy) * k;
      rx += vx * dt; ry += vy * dt;
    }
    mask.fill(0); pri.fill(0);

    const DW = W * 2, DH = H * 4;
    const slot = Math.floor(t / SLOT), into = t - slot * SLOT;
    let e = into > HOLD ? (into - HOLD) / MORPH : 0;
    e = e * e * (3 - 2 * e);
    const A = SOLIDS[slot % SOLIDS.length], B = SOLIDS[(slot + 1) % SOLIDS.length];
    const label = H >= 7;
    const cx = DW / 2, cy = DH / 2 - (label ? 3 : 0);
    const scale = Math.min(DW * 0.40, (DH - (label ? 8 : 0)) * 0.41);

    // floor grid sliding towards the viewer
    if (H >= 20) {
      const hy = cy + scale * 0.62, bottom = DH - 1;
      for (let i = 0; i < 9; i++) {
        const z = 1 - ((i + t * 0.6) % 9) / 9;
        const y = Math.round(hy + (bottom - hy) * (0.12 / (z + 0.12)));
        if (y - hy > (bottom - hy) * 0.16) for (let x = 0; x < DW; x += 3) dot(x, y, grey(3), 1);
      }
      for (let i = -9; i <= 9; i++) line(cx + i * DW * 0.052, hy + (bottom - hy) * 0.22, cx + i * DW * 0.2, bottom, grey(3), 1, 3);
    }

    matrix(rx, ry);
    shape(A, B, e, scale, cx, cy, SHADES, 40, scale > 40);
    // vertex beads
    const V = e < 0.5 ? A : B;
    if (e < 0.04 || e > 0.96) {
      for (const p of V.verts) {
        project(p[0], p[1], p[2], scale, cx, cy);
        const x = Math.round(px), y = Math.round(py), c = pz < 0 ? 15 : SHADES[3];
        const r = pz < 0 && scale > 30 ? 2 : 1;
        for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r) dot(x + i, y + j, c, pz < 0 ? 60 : 30);
      }
    }
    // small dual solid tumbling the other way inside
    matrix(-rx * 1.7 + t * 0.2, -ry * 1.3);
    shape(B, A, e, scale * 0.38, cx, cy, INNER, 20, false);

    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const o = y * W + x;
      if (mask[o]) v.put(x, y, 0x2800 + mask[o], col[o], 0);
      else v.put(x, y, ' ', 7, 0);
    }
    if (label) {
      const name = e < 0.5 ? A.name : B.name, info = e < 0.5 ? A.info : B.info;
      const c = e > 0 && Math.abs(e - 0.5) < 0.25 ? grey(9) : rgb(2, 5, 5);
      const full = name + '  ' + info;
      v.center(H - 1, full.length <= W ? full : name, c, 0);
      if (full.length <= W) v.text(((W - full.length) / 2 | 0) + name.length + 2, H - 1, info, grey(11), 0);
    }
  },
};
