// BASIC: the computer as it starts. READY, a cursor, numbered lines.
import { C } from '../screen.js';
import { chrome } from '../ui.js';
import { Runtime, tokenize, KEYWORDS, STATEMENTS, FUNCTION_NAMES } from './basic/interp.js';
import { Term, INK } from './basic/term.js';
import { PROGRAMS } from './basic/programs.js';

const PREFIX = 'pc1.basic.';
const MAXLINES = 2000, MAXLINE = 250;
const ARROWS = { ArrowRight: 28, ArrowLeft: 29, ArrowUp: 30, ArrowDown: 31 };

// phone shortcuts: [label, command]
const QUICK = [
  [['FILES', 'FILES'], ['RUN', 'RUN'], ['LIST', 'LIST'], ['HELP', 'HELP'], ['CLS', 'CLS']],
  [['LOAD BOUNCE', 'LOAD "BOUNCE"'], ['LOAD STARS', 'LOAD "STARS"'], ['LOAD FIRE', 'LOAD "FIRE"']],
];

const fileName = (s) => s.trim().replace(/^"|"$/g, '').trim().toUpperCase();
const validName = (s) => /^[A-Z0-9][A-Z0-9 _.-]{0,15}$/.test(s);

function parseProgram(text) {
  const map = new Map();
  for (const l of text.split('\n')) {
    const m = /^\s*(\d+)\s?(.*)$/.exec(l);
    if (m) map.set(+m[1], m[2]);
  }
  return map;
}

function savedNames() {
  const out = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.startsWith(PREFIX)) out.push(k.slice(PREFIX.length));
    }
  } catch { /* storage blocked */ }
  return out.sort();
}

// upper case outside quotes, as the old machines stored it
const crunch = (s) => s.split('"').map((p, i) => (i % 2 ? p : p.toUpperCase())).join('"');

const size = (sys) => [sys.cols - 2, sys.rows - 2 - (sys.coarse ? QUICK.length * 2 : 0)];

export default {
  id: 'basic',
  title: 'BASIC',
  // the phone keyboard stays out of the way while a program only reads keys or draws
  get keyboard() { return !this.rt || this.rt.state === 'idle' || this.rt.state === 'input'; },

  boot(sys) {
    const app = this;
    this.term = new Term(...size(sys));
    this.program = new Map();
    this.hist = [];
    this.hi = -1; this.input = ''; this.cur = 0; this.lastBeep = 0; this.budget = 0;
    const t = this.term;
    const io = {
      get cols() { return t.cols; },
      get rows() { return t.rows; },
      get scrolled() { return t.scrolled; },
      write: (s) => t.write(s),
      // a number is never cut at the end of a line
      number: (s) => { if (t.x > 0 && t.x + s.length - 1 > t.cols) t.newline(); t.write(s); },
      newline: () => t.newline(),
      zone: () => t.zone(),
      tab: (n) => t.tab(n),
      cls: () => t.cls(),
      locate: (r, c) => t.locate(r, c),
      color: (f, b) => t.color(f, b),
      plot: (x, y, c) => t.plot(x, y, c),
      point: (x, y) => t.point(x, y),
      line: (a, b, c, d, col) => t.line(a, b, c, d, col),
      circle: (x, y, r, c) => t.circle(x, y, r, c),
      sound: (f, d) => {
        if (app.sys.t - app.lastBeep < 0.03) return;
        app.lastBeep = app.sys.t;
        app.sys.audio.beep(Math.max(40, Math.min(8000, +f || 0)), Math.max(0.02, Math.min(3, +d || 0)), 0.08);
      },
      ask: (prompt) => { t.view = 0; t.write(prompt); app.input = ''; app.cur = 0; },
      done: (why, line, message) => app.done(why, line, message),
    };
    this.rt = new Runtime(io);
    const n = Object.keys(PROGRAMS).length;
    t.newline();
    t.print('  **** PC-1 BASIC ****', C.BWHITE); t.newline();
    t.newline();
    t.print(`${n} PROGRAMS IN ROM  `, INK);
    t.print('FILES', C.BYELLOW, { cmd: 'FILES' });
    t.newline(); t.newline();
    this.ready();
  },

  enter(sys, arg) {
    this.sys = sys;
    if (!this.term) this.boot(sys);
    else this.term.resize(...size(sys));
    this.drag = null;
    if (arg && arg.load) this.enterLine(`LOAD "${arg.load}"`);
  },
  leave(sys) {
    this.rt.stop();
    sys.scr.cursor.on = false;
  },
  resize(sys) { this.term.resize(...size(sys)); },

  // ---------- messages ----------
  say(text, fg = INK) {
    const t = this.term;
    if (t.x > 0) t.newline();
    t.print(text, fg); t.newline();
  },
  ready() { this.say('READY.'); },
  done(why, line, message) {
    this.term.color(null, null);
    this.input = ''; this.cur = 0;
    const at = line === null || line === undefined ? '' : ` IN ${line}`;
    if (why === 'error') { this.say(`?${message} ERROR${at}`, C.BRED); }
    else if (why === 'break') this.say(`BREAK${at}`, C.BYELLOW);
    this.ready();
  },
  oops(message) { this.say(`?${message} ERROR`, C.BRED); this.ready(); },

  sorted() { return [...this.program].sort((a, b) => a[0] - b[0]); },

  // ---------- a line typed at the prompt ----------
  enterLine(raw) {
    const line = raw.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").trim();
    if (!line) return;
    const num = /^(\d+)\s*(.*)$/.exec(line);
    if (num) return this.store(+num[1], num[2]);
    const m = /^([A-Za-z]+)\s*(.*)$/.exec(line);
    const word = m ? m[1].toUpperCase() : '', rest = m ? m[2].trim() : '';
    switch (word) {
      case 'LIST': return this.list(rest);
      case 'NEW': this.program.clear(); this.rt.clear(); return this.ready();
      case 'RUN': {
        if (rest && !/^\d+$/.test(rest)) { if (this.load(rest)) this.enterLine('RUN'); return; }
        this.rt.start(this.sorted(), null, rest ? +rest : null);
        return;
      }
      case 'LOAD': if (this.load(rest)) this.ready(); return;
      case 'SAVE': return this.save(rest);
      case 'KILL': return this.kill(rest);
      case 'FILES': case 'DIR': case 'CATALOG': return this.files();
      case 'HELP': return this.help();
      case 'EDIT': return this.edit(+rest);
      case 'BYE': case 'EXIT': case 'SYSTEM': this.ready(); this.sys.go('home'); return;
      default:
        this.rt.start(this.sorted(), line);
        // a short command is over before the next key, so nothing typed is lost
        this.rt.frame(this.sys.t, 4, this.term.rows);
    }
  },
  store(n, text) {
    if (n > 63999) return this.oops('ILLEGAL QUANTITY');
    if (!text) this.program.delete(n);
    else if (this.program.size >= MAXLINES && !this.program.has(n)) return this.oops('OUT OF MEMORY');
    else this.program.set(n, crunch(text));
  },
  list(range) {
    let from = 0, to = Infinity;
    if (range) {
      const m = /^(\d*)\s*([-,]?)\s*(\d*)$/.exec(range);
      if (!m) return this.oops('SYNTAX');
      if (m[1]) from = +m[1];
      if (m[3]) to = +m[3]; else if (!m[2]) to = from;
    }
    const t = this.term;
    if (t.x > 0) t.newline();
    for (const [n, text] of this.sorted()) {
      if (n < from || n > to) continue;
      t.print(String(n), C.BYELLOW, { edit: n });
      t.print(' ');
      this.colored(text);
      t.newline();
    }
    this.ready();
  },
  // light syntax colouring for LIST
  colored(text) {
    const t = this.term;
    let toks;
    try { toks = tokenize(text); } catch { t.print(text, INK); return; }
    let at = 0;
    for (const k of toks) {
      if (k.a > at) t.print(text.slice(at, k.a), INK);
      const fg = k.t === 's' ? C.BCYAN : k.t === 'r' ? C.GREY : k.t === 'd' ? C.CYAN
        : k.t === 'i' && KEYWORDS.has(k.v) ? C.BWHITE : k.t === 'o' ? C.GREEN : INK;
      t.print(text.slice(k.a, k.b), fg);
      at = k.b;
    }
    if (at < text.length) t.print(text.slice(at), INK);
  },
  load(arg) {
    const name = fileName(arg);
    let text = null;
    if (validName(name)) {
      try { text = localStorage.getItem(PREFIX + name); } catch { /* storage blocked */ }
      if (text === null && Object.hasOwn(PROGRAMS, name)) text = PROGRAMS[name];
    }
    if (text === null) { this.oops('FILE NOT FOUND'); return false; }
    this.program = parseProgram(text);
    this.rt.clear();
    this.say(`LOADED ${name}, ${this.program.size} LINE${this.program.size === 1 ? '' : 'S'}`, C.GREEN);
    return true;
  },
  save(arg) {
    const name = fileName(arg);
    if (!validName(name)) return this.oops('BAD FILE NAME');
    if (!this.program.size) return this.oops('NO PROGRAM');
    try { localStorage.setItem(PREFIX + name, this.sorted().map(([n, s]) => `${n} ${s}`).join('\n')); }
    catch { return this.oops('DISK FULL'); }
    this.say(`SAVED ${name}`, C.GREEN);
    this.ready();
  },
  kill(arg) {
    const name = fileName(arg);
    let found = false;
    try { found = localStorage.getItem(PREFIX + name) !== null; if (found) localStorage.removeItem(PREFIX + name); } catch { /* storage blocked */ }
    if (!found) return this.oops('FILE NOT FOUND');
    this.say(`DELETED ${name}`, C.GREEN);
    this.ready();
  },
  files() {
    const t = this.term;
    const group = (title, names) => {
      if (!names.length) return;
      if (t.x > 0) t.newline();
      t.print(title, C.GREY); t.newline();
      for (const n of names) {
        if (t.x + 12 > t.cols) t.newline();
        const start = t.x;
        t.print(n, C.BYELLOW, { cmd: `LOAD "${n}"` });
        while (t.x < start + 12 && t.x < t.cols) t.print(' ');
      }
      t.newline();
    };
    group('ROM', Object.keys(PROGRAMS));
    group('SAVED', savedNames());
    this.ready();
  },
  help() {
    const t = this.term;
    const group = (title, words) => {
      if (t.x > 0) t.newline();
      t.print(title, C.GREY); t.newline();
      for (const w of words) {
        if (t.x + w.length > t.cols) t.newline();
        t.print(w + (t.x + w.length + 1 < t.cols ? ' ' : ''), INK);
      }
      t.newline();
    };
    group('COMMANDS', ['LIST', 'RUN', 'NEW', 'LOAD"', 'SAVE"', 'KILL"', 'FILES', 'EDIT', 'CLS', 'HELP', 'BYE']);
    group('STATEMENTS', STATEMENTS.filter((s) => !['RUN', 'CLS'].includes(s)));
    group('FUNCTIONS', FUNCTION_NAMES);
    group('OPERATORS', ['+', '-', '*', '/', '^', 'MOD', '=', '<>', '<', '>', '<=', '>=', 'AND', 'OR', 'XOR', 'NOT']);
    group('BREAK', ['ESC', 'CTRL+C']);
    this.ready();
  },
  // put a stored line back on the prompt
  edit(n) {
    const text = this.program.get(n);
    if (text === undefined) return this.oops("UNDEF'D STATEMENT");
    this.input = `${n} ${text}`;
    this.cur = [...this.input].length;
    this.term.view = 0;
  },

  // ---------- input ----------
  submit() {
    const t = this.term, text = this.input;
    this.input = ''; this.cur = 0; this.hi = -1; t.view = 0;
    t.print(text); t.newline();
    if (this.rt.state === 'input') {
      if (!this.rt.answer(text)) {
        t.print('?REDO FROM START', C.BRED); t.newline();
        t.write(this.rt.pending.prompt);
      }
      return;
    }
    if (text.trim() && this.hist[this.hist.length - 1] !== text) this.hist.push(text);
    if (this.hist.length > 100) this.hist.shift();
    this.enterLine(text);
  },
  // run a shortcut as if it had been typed
  command(cmd) {
    this.brk();
    this.input = cmd; this.cur = cmd.length;
    this.submit();
  },
  brk() {
    if (!this.rt.running) return;
    if (this.rt.state === 'input') { this.term.print(this.input); this.input = ''; this.cur = 0; }
    this.rt.stop();
  },
  key(sys, e) {
    this.sys = sys;
    const rt = this.rt, t = this.term;
    if (e.ctrl && e.key.toLowerCase() === 'c') {
      if (rt.running) this.brk();
      else { t.print(this.input + '^C'); t.newline(); this.input = ''; this.cur = 0; this.ready(); }
      return true;
    }
    if (rt.running && e.key === 'Escape') { this.brk(); return true; }
    if (rt.state === 'run' || rt.state === 'key') {
      if (e.char) rt.key(e.char);
      else if (e.key === 'Enter') rt.key('\r');
      else if (e.key === 'Backspace') rt.key('\b');
      else if (ARROWS[e.key]) rt.key(String.fromCharCode(ARROWS[e.key]));
      return true;
    }
    if (e.ctrl) {
      if (e.key === 'l') { t.cls(); if (rt.state === 'input') t.write(rt.pending.prompt); }
      else if (e.key === 'u') { this.input = ''; this.cur = 0; }
      else if (e.key === 'd') sys.go('home');
      return true;
    }
    const inp = [...this.input];
    const recall = (s) => { this.input = s; this.cur = [...s].length; };
    switch (e.key) {
      case 'Enter': this.submit(); break;
      case 'Backspace': if (this.cur > 0) { inp.splice(--this.cur, 1); this.input = inp.join(''); } break;
      case 'Delete': inp.splice(this.cur, 1); this.input = inp.join(''); break;
      case 'ArrowLeft': this.cur = Math.max(0, this.cur - 1); break;
      case 'ArrowRight': this.cur = Math.min(inp.length, this.cur + 1); break;
      case 'Home': this.cur = 0; break;
      case 'End': this.cur = inp.length; break;
      case 'ArrowUp':
        if (this.hist.length) { this.hi = this.hi < 0 ? this.hist.length - 1 : Math.max(0, this.hi - 1); recall(this.hist[this.hi]); }
        break;
      case 'ArrowDown':
        if (this.hi >= 0) {
          if (++this.hi >= this.hist.length) { this.hi = -1; recall(''); } else recall(this.hist[this.hi]);
        }
        break;
      case 'PageUp': t.scrollView(t.rows - 2); return true;
      case 'PageDown': t.scrollView(2 - t.rows); return true;
      case 'F1': this.command('HELP'); break;
      case 'F2': this.command('RUN'); break;
      case 'F3': this.command('LIST'); break;
      case 'F4': this.command('FILES'); break;
      case 'Escape': if (this.input) { this.input = ''; this.cur = 0; break; } return false;
      default:
        if (!e.char) return false;
        if (inp.length < MAXLINE) { inp.splice(this.cur++, 0, e.char); this.input = inp.join(''); }
    }
    t.view = 0;
    return true;
  },
  pointer(sys, e) {
    if (this.rt.state === 'run' || this.rt.state === 'key') {
      if (e.type === 'down') this.rt.key(' ');
      return;
    }
    if (e.type === 'down') this.drag = { y: e.fy, view: this.term.view };
    else if (e.type === 'move' && this.drag && sys.ptr.down) {
      this.term.view = this.drag.view;
      this.term.scrollView(Math.round(e.fy - this.drag.y));
    } else if (e.type === 'up') this.drag = null;
  },
  wheel(sys, dir) { this.term.scrollView(-dir * 3); },

  focusKeyboard() {
    const k = document.getElementById('kbd');
    if (k && this.sys.coarse) k.focus({ preventScroll: true });
  },

  // ---------- frame ----------
  frame(sys, dt) {
    this.sys = sys;
    const s = sys.scr, rt = this.rt, t = this.term;
    t.resize(...size(sys));

    // the program: a few milliseconds, and no faster scrolling than the eye can follow
    this.budget = Math.min(2, this.budget + dt * 45);
    const before = t.scrolled;
    if (rt.state === 'run') rt.frame(sys.t, 4, Math.max(1, Math.floor(this.budget)));
    this.budget = Math.max(-1, this.budget - (t.scrolled - before));

    s.clear();
    const type = ['KB', 'TYPE', () => this.focusKeyboard()];
    const keys = rt.running ? [['^C', 'BREAK', () => this.brk()], ...(sys.coarse && rt.state === 'input' ? [type] : [])]
      : sys.coarse ? [type]
        : [['F1', 'HELP', () => this.command('HELP')], ['F2', 'RUN', () => this.command('RUN')], ['F3', 'LIST', () => this.command('LIST')], ['F4', 'FILES', () => this.command('FILES')]];
    const v = chrome(sys, 'BASIC', keys);
    const editing = rt.state === 'idle' || rt.state === 'input';

    // the line being typed lies over the screen; scroll until it fits
    const chars = editing ? [...this.input] : [];
    if (editing && !t.view) {
      t.ensureRoom();
      let over = t.y + Math.floor((t.x + Math.max(chars.length, this.cur + 1) - 1) / t.cols) - (t.rows - 1);
      while (over-- > 0 && t.y > 0) { t.scroll(); t.y--; }
    }

    const x0 = 1;
    for (let y = 0; y < t.rows; y++) {
      const r = t.row(y);
      if (!r) continue;
      for (let x = 0; x < t.cols; x++) {
        const link = r.link[x];
        if (!link) { v.put(x0 + x, y, r.ch[x], r.fg[x], r.bg[x]); continue; }
        let n = 1;
        while (x + n < t.cols && r.link[x + n] === link) n++;
        const hover = editing && sys.hot(v.ox + x0 + x, v.oy + y, Math.max(n, 2), 1, () => {
          if (link.cmd) this.command(link.cmd);
          else if (rt.state === 'idle') { this.edit(link.edit); this.focusKeyboard(); }
        });
        for (let i = 0; i < n; i++) v.put(x0 + x + i, y, r.ch[x + i], hover ? C.BLACK : r.fg[x + i], hover ? C.BWHITE : r.bg[x + i]);
        x += n - 1;
      }
    }

    s.cursor.on = false;
    if (editing && !t.view) {
      for (let i = 0; i < chars.length; i++) {
        const k = t.x + i, y = t.y + Math.floor(k / t.cols);
        if (y < t.rows) v.put(x0 + (k % t.cols), y, chars[i], C.BWHITE, 0);
      }
      const k = t.x + this.cur, y = t.y + Math.floor(k / t.cols);
      if (y < t.rows) { s.cursor.x = v.ox + x0 + (k % t.cols); s.cursor.y = v.oy + y; s.cursor.on = true; }
    }
    if (t.view) v.right(0, ` -${t.view} `, C.BLACK, C.GREEN, 1);

    if (sys.coarse) {
      v.hline(0, t.rows, v.cols, '─', C.GREEN);
      QUICK.forEach((row, j) => {
        let x = 1;
        for (const [label, cmd] of row) {
          const w = label.length + 2, yy = t.rows + 1 + j * 2;
          if (x + w > v.cols) break;
          sys.hot(v.ox + x, v.oy + yy, w, j < QUICK.length - 1 ? 2 : 1, () => this.command(cmd));
          v.text(x, yy, ` ${label} `, C.BLACK, j ? C.YELLOW : C.GREEN);
          x += w + 1;
        }
      });
    }
  },
};
