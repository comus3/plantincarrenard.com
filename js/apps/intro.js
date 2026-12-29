// First picture after the set warms up: somebody types a name, fixes it into
// an address, and presses Enter.
import { C } from '../screen.js';

const NAME = 'Plantin-Carrenard, Côme';
// what the hands do to turn the name into the address
const EDITS = [
  ['pause', 0.9],
  ['bs'], ['left'], ['bs'], ['type', 'o'], ['left'], ['bs'], ['type', 'c'], ['left'], ['bs'], ['bs'], ['type', '.'],
  ['pause', 0.35],
  ['run', 'left', 9], ['bs'], ['type', 'c'], ['left'], ['bs'],
  ['pause', 0.3],
  ['home'], ['del'], ['type', 'p'], ['end'],
  ['pause', 0.7],
];
const human = (base) => base * (0.65 + Math.random() * 0.8) + (Math.random() < 0.08 ? base * 1.5 : 0);

export default {
  hidden: true, quietKeys: true,
  enter(sys, arg) {
    this.arg = arg; this.buf = ''; this.cur = 0; this.lines = []; this.prompt = false; this.born = sys.t; this.sent = false;
    this.script(sys);
  },
  async script(sys) {
    const a = sys.audio, say = (s) => this.lines.push(s);
    await sys.wait(0.5);
    say('PC-1'); say('');
    await sys.wait(0.5);
    say('READY.');
    await sys.wait(0.6);
    this.prompt = true;
    await sys.wait(0.9);
    for (const ch of NAME) {
      this.buf += ch; this.cur++; a.key();
      await sys.wait(human(ch === ' ' || ch === ',' ? 0.17 : 0.095));
    }
    for (const [op, x, n] of EDITS) {
      if (op === 'pause') { await sys.wait(x); continue; }
      if (op === 'run') { for (let i = 0; i < n; i++) { this.cur--; a.key('tick'); await sys.wait(0.062); } await sys.wait(0.16); continue; }
      const b = [...this.buf];
      if (op === 'bs') { b.splice(--this.cur, 1); a.key('tick'); }
      else if (op === 'del') { b.splice(this.cur, 1); a.key('tick'); }
      else if (op === 'left') { this.cur--; a.key('tick'); }
      else if (op === 'home') { this.cur = 0; a.key('tick'); }
      else if (op === 'end') { this.cur = b.length; a.key('tick'); }
      else if (op === 'type') { b.splice(this.cur++, 0, x); a.key(); }
      this.buf = b.join('');
      await sys.wait(human(op === 'type' ? 0.2 : 0.17));
    }
    a.key('enter');
    this.sent = true;
    await sys.wait(0.45);
    sys.run('boot', this.arg);
  },
  skip(sys) { if (sys.t - this.born > 1.2) sys.run('boot', this.arg); },
  key(sys) { this.skip(sys); return true; },
  pointer(sys, e) { if (e.type === 'down') this.skip(sys); },
  frame(sys) {
    const s = sys.scr;
    s.clear();
    const x0 = sys.wide ? 4 : 1, y0 = sys.wide ? 3 : 2;
    this.lines.forEach((l, i) => s.text(x0, y0 + i, l, C.GREEN));
    const y = y0 + this.lines.length + 1;
    if (this.prompt) {
      s.text(x0, y, '>', C.GREEN);
      s.text(x0 + 2, y, this.buf, C.BGREEN);
      s.cursor.x = x0 + 2 + this.cur; s.cursor.y = this.sent ? y + 1 : y;
      if (this.sent) s.cursor.x = x0;
      s.cursor.on = true;
    }
  },
};
