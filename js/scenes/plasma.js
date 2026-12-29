// Reference scene. A scene draws into the surface `v` it is given, every frame.
//   init(v, sys)                 optional, called when the scene starts or the view changes size
//   frame(v, t, dt, ptr, sys)    draw; v.cols x v.rows cells; ptr = {x, y, fx, fy, inside, down} in view cells
import { rgb } from '../screen.js';

const RAMP = ' .:-=+*#%@';

export default {
  id: 'plasma', title: 'PLASMA',
  frame(v, t, dt, ptr) {
    const W = v.cols, H = v.rows;
    const mx = ptr.inside ? ptr.fx : W / 2 + Math.cos(t * 0.4) * W * 0.3, my = ptr.inside ? ptr.fy : H / 2 + Math.sin(t * 0.5) * H * 0.3;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const dx = (x - mx) * 0.5, dy = y - my;
        let a = Math.sin(x * 0.11 + t) + Math.sin(y * 0.19 - t * 1.3) + Math.sin((x * 0.5 + y) * 0.09 + t * 0.7) + Math.sin(Math.sqrt(dx * dx + dy * dy) * 0.35 - t * 2);
        a = (a + 4) / 8;
        const hue = a * 6 + t * 0.3;
        const r = Math.round(2.5 + 2.5 * Math.sin(hue)), g = Math.round(2.5 + 2.5 * Math.sin(hue + 2.1)), b = Math.round(2.5 + 2.5 * Math.sin(hue + 4.2));
        v.put(x, y, RAMP[Math.min(9, (a * 10) | 0)], rgb(r, g, b), 0);
      }
    }
  },
};
