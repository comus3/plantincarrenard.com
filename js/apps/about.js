import { C, wrap } from '../screen.js';
import { chrome, Pager } from '../ui.js';
import { ME } from '../content.js';
import { SCENES } from '../scenes/index.js';

export default {
  title: 'ABOUT',
  enter(sys) { this.pager = new Pager(700); this.build(sys); this.pic = SCENES.find((s) => s.id === 'portrait') || null; this.picInit = false; },
  resize(sys) { this.build(sys, true); this.picInit = false; },
  build(sys, keep) {
    const w = this.textWidth(sys) - 2, L = [];
    const head = (t) => { L.push(''); L.push({ t, fg: C.BWHITE }); L.push({ t: '─'.repeat(t.length), fg: C.GREEN }); };
    L.push({ t: ME.name, fg: C.BWHITE });
    L.push({ t: `${ME.line}  ·  ${ME.where}`, fg: C.BGREEN });
    L.push('');
    for (const p of ME.about) { for (const l of wrap(p, w)) L.push(l); L.push(''); }
    L.pop();
    head('SKILLS');
    for (const l of wrap(ME.skills.join(', '), w)) L.push(l);
    head('LANGUAGES');
    for (const [a, b] of ME.languages) L.push(`${a.padEnd(10)}${b}`);
    head('EDUCATION');
    for (const [y, where, what] of ME.education) { L.push({ t: `${y.padEnd(11)}${where}`, fg: C.BGREEN }); L.push(`${' '.repeat(11)}${what}`.slice(0, w + 2)); }
    head('LINKS');
    for (const l of ME.links) L.push({ t: `${l.label.padEnd(10)}${l.text}`, fg: C.BCYAN, url: l.url });
    this.pager.set(L, keep);
  },
  textWidth(sys) { return sys.wide ? 44 : sys.cols - 2; },
  key(sys, e) { return this.pager.key(e); },
  wheel(sys, d) { this.pager.wheel(d); },
  pointer(sys, e) { this.pager.pointer(e); },
  frame(sys, dt) {
    const s = sys.scr;
    s.clear();
    const v = chrome(sys, 'ABOUT', [['↑↓', 'SCROLL'], ['P', 'PROJECTS', () => sys.go('projects')], ['C', 'CONTACT', () => sys.go('contact')]]);
    const tw = this.textWidth(sys);
    if (sys.wide && this.pic) {
      const bx = tw + 5, bw = v.cols - bx - 2, bh = v.rows - 2;
      v.box(bx, 1, bw, bh, C.GREEN, 0);
      const inner = v.view(bx + 1, 2, bw - 2, bh - 2);
      if (!this.picInit) { this.picInit = true; try { this.pic.init && this.pic.init(inner, sys); } catch (e) { console.error(e); } }
      const p = sys.ptr, px = p.fx - inner.ox, py = p.fy - inner.oy;
      try { this.pic.frame(inner, sys.t, dt, { fx: px, fy: py, x: Math.floor(px), y: Math.floor(py), down: p.down, inside: p.inside && px >= 0 && py >= 0 && px < inner.cols && py < inner.rows }, sys); } catch (e) { console.error(e); }
    }
    this.pager.draw(sys, v.view(sys.wide ? 3 : 1, 1, tw, v.rows - 2), dt);
  },
};
