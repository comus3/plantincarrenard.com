// The forum of the old site, shown like a bulletin board. Read only.
import { C, wrap } from '../screen.js';
import { chrome, Pager } from '../ui.js';
import { FORUM } from '../content.js';

export default {
  title: 'FORUM',
  enter(sys) { this.pager = new Pager(1100); this.build(sys); },
  resize(sys) { this.build(sys, true); },
  build(sys, keep) {
    const w = Math.min(sys.cols - 4, 70), L = [];
    FORUM.forEach(([user, time, text], i) => {
      const n = String(FORUM.length - i).padStart(2, '0');
      L.push({ t: `#${n} ${user}`.padEnd(w - time.length) + time, fg: C.BWHITE });
      for (const l of wrap(text, w - 4)) L.push({ t: '    ' + l, fg: C.BGREEN });
      L.push('');
    });
    this.pager.set(L, keep);
  },
  key(sys, e) { return this.pager.key(e); },
  wheel(sys, d) { this.pager.wheel(d); },
  pointer(sys, e) { this.pager.pointer(e); },
  frame(sys, dt) {
    const s = sys.scr;
    s.clear();
    const v = chrome(sys, 'FORUM', [['↑↓', 'SCROLL']]);
    const w = Math.min(v.cols - 2, 72), x = ((v.cols - w) / 2) | 0;
    v.text(x, 1, `${FORUM.length} MESSAGES`, C.GREEN);
    v.right(1, 'READ ONLY', C.GREEN, 0, x);
    v.hline(x, 2, w, '─', C.GREEN);
    this.pager.draw(sys, v.view(x, 3, w, v.rows - 4), dt);
  },
};
