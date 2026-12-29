// The program disk. Sizes are the real sizes of the files the browser loads.
import { C } from '../screen.js';
import { chrome } from '../ui.js';

const DISK = [
  { id: 'basic', name: 'BASIC', files: ['js/apps/basic.js'] },
  { id: 'paint', name: 'PAINT', files: ['js/apps/paint.js'] },
  { id: 'typist', name: 'TYPIST', files: ['js/apps/typist.js'] },
  { id: 'vcr', name: 'VCR', files: ['js/apps/vcr.js'] },
  { id: 'adventure', name: 'ADVENT', files: ['js/apps/adventure.js'] },
  { id: 'teletext', name: 'PCTEXT', files: ['js/apps/teletext.js'] },
  { id: 'shell', name: 'SHELL', files: ['js/apps/shell.js'] },
];
const sizes = {};
const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

export default {
  title: 'PROGRAMS',
  enter(sys) {
    this.list = DISK.filter((d) => sys.has(d.id));
    this.sel = Math.min(this.sel || 0, this.list.length - 1); this.born = sys.t;
    for (const d of this.list) {
      if (sizes[d.id] !== undefined) continue;
      sizes[d.id] = null;
      Promise.all(d.files.map((f) => fetch(f).then((r) => (r.ok ? r.blob() : null)).then((b) => (b ? b.size : 0))))
        .then((a) => { sizes[d.id] = a.reduce((x, y) => x + y, 0); }).catch(() => { sizes[d.id] = 0; });
    }
  },
  key(sys, e) {
    const n = this.list.length;
    if (e.key === 'ArrowDown' || e.key === 'j') this.sel = (this.sel + 1) % n;
    else if (e.key === 'ArrowUp' || e.key === 'k') this.sel = (this.sel + n - 1) % n;
    else if (e.key === 'Enter' || e.key === ' ') sys.go(this.list[this.sel].id);
    else if (e.char >= '1' && e.char <= String(n)) sys.go(this.list[+e.char - 1].id);
    else return false;
    return true;
  },
  frame(sys) {
    const s = sys.scr;
    s.clear();
    const v = chrome(sys, 'PROGRAMS', [['↑↓', 'SELECT'], ['ENTER', 'RUN', () => sys.go(this.list[this.sel].id)]]);
    const x = sys.wide ? 6 : 1, w = Math.min(v.cols - x * 2, 44), step = v.rows >= this.list.length * 2 + 8 ? 2 : 1;
    // the listing arrives line by line, as a drive would deliver it
    const shown = Math.floor((sys.t - this.born) * 14);
    v.text(x, 1, 'A:\\>DIR', C.GREEN);
    let y = 3, total = 0, known = 0;
    this.list.forEach((d, i) => {
      if (i >= shown) return;
      const on = i === this.sel, size = sizes[d.id];
      if (size) { total += size; known++; }
      if (sys.hot(v.ox + x, v.oy + y, w, 1, () => { this.sel = i; sys.go(d.id); }) && sys.ptr.moved) this.sel = i;
      const right = size ? fmt(size) : size === null ? '...' : '';
      v.text(x, y, (` ${i + 1} ${d.name.padEnd(8)} COM`).padEnd(w - right.length - 1) + right + ' ', on ? C.BLACK : C.BGREEN, on ? C.BGREEN : C.BLACK);
      y += step;
    });
    if (shown > this.list.length && known) v.text(x, y + 1, `${String(known).padStart(3)} FILE(S) ${fmt(total).padStart(12)} BYTES`, C.GREEN);
  },
};
