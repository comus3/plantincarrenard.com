// Shown by 404.html: the address does not exist, the set finds nothing on it.
import { C, bigText } from '../screen.js';
import { button } from '../ui.js';

export default {
  hidden: true, title: 'NO SIGNAL',
  enter(sys) { sys.crt.u.stat = 0.55; this.born = sys.t; },
  leave(sys) { sys.crt.u.stat = 0; },
  home(sys) { history.replaceState(null, '', '/'); delete document.documentElement.dataset.lost; sys.crt.u.stat = 0; sys.run('boot', { warm: true }); },
  key(sys, e) { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') { this.home(sys); return true; } return false; },
  frame(sys) {
    const s = sys.scr;
    s.clear();
    sys.crt.u.stat = 0.32 + 0.08 * Math.sin(sys.t * 0.9);
    const rows = bigText(sys.font8, sys.wide ? 'NO SIGNAL' : 'NO'), rows2 = sys.wide ? null : bigText(sys.font8, 'SIGNAL');
    // the caption drifts and bounces like the idle screen of a player
    const w = (sys.wide ? 9 : 6) * 4 + 4, h = sys.wide ? 8 : 13;
    const tri = (v, span) => { const m = v % (2 * span); return m < span ? m : 2 * span - m; };
    const t = sys.calm ? 0 : sys.t - this.born;
    const x = Math.round(tri(t * 7, Math.max(1, s.cols - w))), y = Math.round(tri(t * 3.1, Math.max(1, s.rows - h - 1)));
    s.fill(x, y, w, h, ' ', 7, C.BLACK);
    rows.forEach((l, i) => s.text(x + 2 + (sys.wide ? 0 : 8), y + 1 + i, l, C.BWHITE, C.BLACK));
    if (rows2) rows2.forEach((l, i) => s.text(x + 2, y + 6 + i, l, C.BWHITE, C.BLACK));
    s.text(x + 2, y + h - 2, location.pathname.slice(0, w - 4), C.GREEN, C.BLACK);
    button(sys, 1, s.rows - 1, 'CH 1', () => this.home(sys));
  },
};
