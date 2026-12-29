// Channel: flight down a textured tunnel. The pointer bends it.
import { rgb } from '../screen.js';

const TAU = Math.PI * 2;
const RAMP = [...' .:-=+*o%#@'].map((c) => c.charCodeAt(0));
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
let ox = 0, oy = 0;

const clamp5 = (n) => (n < 0 ? 0 : n > 5 ? 5 : n | 0);

export default {
  id: 'tunnel', title: 'TUNNEL',
  init() { ox = 0; oy = 0; },
  frame(v, t, dt, ptr) {
    const W = v.cols, H = v.rows;
    if (!W || !H) return;
    const wpx = W * 8, hpx = H * 16, R = Math.min(wpx, hpx) * 0.5;
    // vanishing point offset, -1..1
    let tx = Math.sin(t * 0.47) * 0.55 + Math.sin(t * 0.21) * 0.25, ty = Math.cos(t * 0.39) * 0.45;
    if (ptr.inside) { tx = ptr.fx / W * 2 - 1; ty = ptr.fy / H * 2 - 1; }
    const k = Math.min(1, dt * 3);
    ox += (tx - ox) * k; oy += (ty - oy) * k;
    const bx = ox * wpx * 0.3, by = oy * hpx * 0.3;
    const roll = Math.sin(t * 0.17) * 1.8 + t * 0.12;
    const fly = t * 2.6;
    const PANELS = W < 50 ? 8 : 12; // panels around the wall

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const sx = x * 8 + 4 - wpx / 2, sy = y * 16 + 8 - hpx / 2;
        // the far end follows the pointer, the near wall stays put: a bend
        let w = 1 / (1 + (sx * sx + sy * sy) / (R * R * 1.1));
        let dx = sx - bx * w, dy = sy - by * w;
        const r = Math.sqrt(dx * dx + dy * dy) / R + 0.001;
        const depth = 0.9 / r;
        const u = depth + fly;
        const a = (Math.atan2(dy, dx) + roll) / TAU * PANELS + Math.sin(u * 0.23) * 1.5;

        const iu = Math.floor(u * 1.4), fu = u * 1.4 - iu;
        const ia = Math.floor(a), fa = a - ia;
        const cell = ((ia % PANELS) + PANELS) % PANELS;
        const check = (iu + cell) & 1;
        // bevelled panel
        const edge = Math.min(fu, 1 - fu, fa, 1 - fa);
        let tex = check ? 0.62 : 0.34;
        tex += (0.5 - fu) * 0.25;
        if (edge < 0.09) tex = 0.14;
        // a bright ring every few panels and a pulse running down it
        const ring = ((iu % 7) + 7) % 7 === 0;
        const lamp = !ring && check && ((iu * 5 + cell * 3) % 11 + 11) % 11 === 0 && edge > 0.2;
        const fog = Math.max(0, Math.min(1, r * 1.5 - 0.08));
        let l = tex * fog;
        if (ring) l = (0.55 + 0.45 * Math.sin(a / PANELS * TAU * 3 - t * 5)) * Math.min(1, fog * 1.3);
        if (lamp) l = fog;

        const h = u * 0.5 + (ring ? 2.2 : 0) + t * 0.1;
        let cr = 0.5 + 0.5 * Math.cos(h), cg = 0.5 + 0.5 * Math.cos(h - 2.09), cb = 0.5 + 0.5 * Math.cos(h - 4.19);
        if (lamp) { cr = 1; cg = 0.9; cb = 0.5; }
        const d = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
        const base = l * 3.4;
        const bg = rgb(clamp5(cr * base + d), clamp5(cg * base + d), clamp5(cb * base + d));
        const hi = l * 6 + (l > 0.12 ? 0.8 : 0);
        const fg = rgb(clamp5(cr * hi + d + l), clamp5(cg * hi + d + l), clamp5(cb * hi + d + l));
        const g = RAMP[Math.max(0, Math.min(RAMP.length - 1, (l * 12 + d - 0.5) | 0))];
        v.put(x, y, g, fg, bg);
      }
    }
  },
};
