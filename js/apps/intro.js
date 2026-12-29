// First picture after the set warms up: somebody types a name, fixes it into
// an address, and presses Enter.
import { C } from '../screen.js';

const NAME = 'Plantin-Carrenard, Côme';
// What the hands do to turn the name into the address: the name is typed in insert
// mode, then fixed with editor commands. Each kind of command has its own sound.
const EDITS = [
  ['pause', 1.0], ['esc'], ['pause', 0.6],
  ['x'],                                   // the last e
  ['walk', 1], ['rep', 'o'],               // ô -> o
  ['walk', 1], ['flip'],                   // C -> c
  ['pause', 0.3],
  ['walk', 3], ['x'], ['rep', '.'],        // ", " -> "."
  ['pause', 0.3],
  ['walk', 9], ['flip'],                   // C -> c
  ['walk', 2], ['x'],                      // drop the hyphen
  ['walk', 7], ['flip'],                   // P -> p
  ['pause', 0.8],
];
const human = (base) => base * (0.65 + Math.random() * 0.8) + (Math.random() < 0.08 ? base * 1.5 : 0);

export default {
  hidden: true, quietKeys: true,
  enter(sys, arg) {
    this.arg = arg; this.mode = 'INSERT'; this.cmd = ''; this.buf = ''; this.cur = 0; this.lines = []; this.prompt = false; this.born = sys.t; this.sent = false;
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
      await sys.wait(human(ch === ' ' || ch === ',' ? 0.2 : 0.115));
    }
    this.mode = 'INSERT';
    for (const [op, x] of EDITS) {
      if (op === 'pause') { await sys.wait(x); continue; }
      const b = [...this.buf];
      let pause = 0.34;
      this.cmd = '';
      if (op === 'esc') { this.mode = 'NORMAL'; this.cur = Math.max(0, this.cur - 1); a.play('enter2', { rate: 1.35, vol: 0.7 }); pause = 0.45; }
      else if (op === 'ins') { this.mode = 'INSERT'; this.cmd = 'i'; a.play('enter2', { rate: 1.1, vol: 0.7 }); pause = 0.25; }
      else if (op === 'home') { this.cur = 0; this.cmd = '0'; a.key('tick'); }
      else if (op === 'end') { this.cur = b.length - 1; this.cmd = '$'; a.key('tick'); }
      else if (op === 'right') { this.cur++; this.cmd = 'l'; a.key('tick'); pause = 0.24; }
      else if (op === 'walk') {
        this.cmd = 'h';
        for (let k = 0; k < x; k++) { this.cur--; a.key(k % 3 === 2 ? 'tick' : 'key'); await sys.wait(human(x > 3 ? 0.085 : 0.13)); }
        pause = 0.16;
      }
      else if (op === 'left') { this.cur--; this.cmd = 'h'; a.key('tick'); pause = 0.24; }
      else if (op === 'back') { // two keys: F, then the character, searching to the left
        this.cmd = 'F'; a.key('tick');
        await sys.wait(human(0.26));
        this.cmd = 'F' + x; this.cur = b.lastIndexOf(x, this.cur - 1); a.key('tick');
      }
      else if (op === 'find') { // two keys: f, then the character
        this.cmd = 'f'; a.key('tick');
        await sys.wait(human(0.26));
        this.cmd = 'f' + x; this.cur = b.indexOf(x, this.cur + 1); a.key('tick');
      } else if (op === 'x') { b.splice(this.cur, 1); this.cur = Math.min(this.cur, b.length - 1); this.cmd = 'x'; a.key(); a.play('tick', { rate: 0.7, vol: 1.1 }); pause = 0.3; }
      else if (op === 'flip') { // ~ changes the case and steps right
        const c = b[this.cur]; b[this.cur] = c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase();
        this.cur = Math.min(this.cur + 1, b.length - 1); this.cmd = '~'; a.key('tick'); // shift goes down first
        await sys.wait(0.09);
        a.key(); a.play('enter', { rate: 1.5, vol: 0.6 });
        pause = 0.36;
      } else if (op === 'rep') { // r, then the new character
        this.cmd = 'r'; a.key();
        await sys.wait(human(0.28));
        this.cmd = 'r' + x; b[this.cur] = x; a.key();
      } else if (op === 'type') { b.splice(this.cur++, 0, x); a.key(); }
      this.buf = b.join('');
      await sys.wait(human(pause));
    }
    this.cmd = '';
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
      if (!this.sent && this.buf) { // the editor's status line
        const insert = this.mode === 'INSERT';
        s.text(x0, y + 2, `-- ${this.mode} --`, insert ? C.GREEN : C.BLACK, insert ? C.BLACK : C.GREEN);
        s.text(x0 + 16, y + 2, this.cmd, C.BWHITE);
      }
    }
  },
};
