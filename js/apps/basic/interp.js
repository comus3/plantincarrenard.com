// BASIC: tokenizer, recursive-descent compiler to closures, cooperative runtime. No eval.

export class BasicError extends Error {}
const err = (m) => { throw new BasicError(m); };
const syntax = () => err('SYNTAX');

const MAXSTR = 4096, MAXCELLS = 100000, MAXSTACK = 2000;

// ---------- tokenizer ----------
// token: { t: 'n' number | 's' string | 'i' word | 'o' operator | 'd' data | 'r' remark, v, a, b }
export function tokenize(src) {
  const out = [];
  let i = 0;
  const n = src.length;
  const add = (t, v, a) => out.push({ t, v, a, b: i });
  while (i < n) {
    const c = src[i], a = i;
    if (c === ' ' || c === '\t') { i++; continue; }
    if (c === '"') {
      const j = src.indexOf('"', i + 1);
      const v = src.slice(i + 1, j < 0 ? n : j);
      i = j < 0 ? n : j + 1;
      add('s', v, a);
    } else if (c === "'") { i = n; add('r', '', a); }
    else if (/[0-9.]/.test(c)) {
      const m = /^(\d+\.?\d*|\.\d+)([Ee][+-]?\d+)?/.exec(src.slice(i));
      if (!m) syntax();
      i += m[0].length;
      add('n', parseFloat(m[0]), a);
    } else if (/[A-Za-z]/.test(c)) {
      const m = /^[A-Za-z][A-Za-z0-9_]*\$?/.exec(src.slice(i));
      const w = m[0].toUpperCase();
      // GOTO10, THEN100
      const g = /^(GOTO|GOSUB|THEN|ELSE)(\d+)$/.exec(w);
      if (g) { i += g[1].length; add('i', g[1], a); continue; }
      i += w.length;
      if (w === 'REM') { i = n; add('r', '', a); }
      else if (w === 'DATA') {
        const items = [];
        let cur = '', quoted = false, inQ = false;
        const push = () => { items.push({ v: quoted ? cur : cur.trim(), q: quoted }); cur = ''; quoted = false; };
        for (; i < n; i++) {
          const d = src[i];
          if (inQ) { if (d === '"') inQ = false; else cur += d; }
          else if (d === '"') { inQ = true; quoted = true; cur = ''; }
          else if (d === ':') break;
          else if (d === ',') push();
          else if (!quoted) cur += d;
        }
        push();
        add('d', items, a);
      } else add('i', w, a);
    } else {
      const two = src.slice(i, i + 2);
      if (['<=', '>=', '<>', '=<', '=>', '><'].includes(two)) {
        i += 2;
        add('o', two === '=<' ? '<=' : two === '=>' ? '>=' : two === '><' ? '<>' : two, a);
      } else if ('+-*/^(),;:=<>?#'.includes(c)) { i++; add('o', c, a); }
      else syntax();
    }
  }
  return out;
}

// ---------- functions ----------
const int = Math.floor;
const code = (x) => { const c = int(x); if (c < 0 || c > 0x10ffff) err('ILLEGAL QUANTITY'); return c; };
const count = (x) => { const c = int(x); if (c < 0) err('ILLEGAL QUANTITY'); return c; };
const long = (s) => { if (s.length > MAXSTR) err('STRING TOO LONG'); return s; };
const finite = (x) => { if (Number.isNaN(x)) err('ILLEGAL QUANTITY'); if (!Number.isFinite(x)) err('OVERFLOW'); return x; };

export function fmtNum(x) {
  let s = Number.isInteger(x) && Math.abs(x) < 1e12 ? String(x) : String(+x.toPrecision(9));
  s = s.replace(/^(-?)0\./, '$1.').replace('e', 'E');
  return s;
}

// name: [argument types (n, s, ? optional), returns string, make(runtime)]
const FUNCS = {
  INT: ['n', false, () => int], ABS: ['n', false, () => Math.abs], SGN: ['n', false, () => Math.sign],
  SQR: ['n', false, () => (x) => (x < 0 ? err('ILLEGAL QUANTITY') : Math.sqrt(x))],
  SIN: ['n', false, () => Math.sin], COS: ['n', false, () => Math.cos], TAN: ['n', false, () => Math.tan],
  ATN: ['n', false, () => Math.atan], EXP: ['n', false, () => (x) => finite(Math.exp(x))],
  LOG: ['n', false, () => (x) => (x <= 0 ? err('ILLEGAL QUANTITY') : Math.log(x))],
  RND: ['?n', false, (rt) => (x) => (x === 0 ? rt.last : rt.random())],
  LEN: ['s', false, () => (s) => s.length],
  ASC: ['s', false, () => (s) => (s ? s.codePointAt(0) : err('ILLEGAL QUANTITY'))],
  VAL: ['s', false, () => (s) => { const v = parseFloat(s.replace(/\s+/g, '')); return Number.isFinite(v) ? v : 0; }],
  INSTR: ['ss', false, () => (s, t) => s.indexOf(t) + 1],
  'CHR$': ['n', true, () => (x) => String.fromCodePoint(code(x))],
  'STR$': ['n', true, () => (x) => (x < 0 ? '' : ' ') + fmtNum(x)],
  'LEFT$': ['sn', true, () => (s, k) => s.slice(0, count(k))],
  'RIGHT$': ['sn', true, () => (s, k) => (count(k) ? s.slice(-int(k)) : '')],
  'MID$': ['sn?n', true, () => (s, p, k) => {
    if (int(p) < 1) err('ILLEGAL QUANTITY');
    return s.substr(int(p) - 1, k === undefined ? s.length : count(k));
  }],
  'UCASE$': ['s', true, () => (s) => s.toUpperCase()],
  'SPACE$': ['n', true, () => (k) => long(' '.repeat(Math.min(count(k), MAXSTR + 1)))],
  'STRING$': ['nn', true, () => (k, c) => long(String.fromCodePoint(code(c)).repeat(Math.min(count(k), MAXSTR + 1)))],
  POINT: ['nn', false, (rt) => (x, y) => rt.io.point(int(x), int(y))],
  // no arguments
  'INKEY$': ['', true, (rt) => () => rt.keys.shift() || ''],
  TIMER: ['', false, () => () => { const d = new Date(); return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000; }],
  PI: ['', false, () => () => Math.PI],
  COLS: ['', false, (rt) => () => rt.io.cols],
  ROWS: ['', false, (rt) => () => rt.io.rows],
  XRES: ['', false, (rt) => () => rt.io.cols * 2],
  YRES: ['', false, (rt) => () => rt.io.rows * 4],
};

export const STATEMENTS = ['PRINT', 'INPUT', 'LET', 'IF', 'GOTO', 'GOSUB', 'RETURN', 'FOR', 'NEXT', 'DIM', 'REM', 'END', 'STOP',
  'DATA', 'READ', 'RESTORE', 'ON', 'RUN', 'CLS', 'LOCATE', 'COLOR', 'PLOT', 'LINE', 'CIRCLE', 'BEEP', 'SOUND', 'SLEEP', 'PAUSE', 'RANDOMIZE'];
export const FUNCTION_NAMES = Object.keys(FUNCS);
export const KEYWORDS = new Set([...STATEMENTS, ...FUNCTION_NAMES, 'THEN', 'ELSE', 'TO', 'STEP', 'AND', 'OR', 'XOR', 'NOT', 'MOD', 'TAB', 'SPC']);

// ---------- compiler ----------
// Each statement becomes one or more instructions f() in a flat list, so jumps are just indices.
class Compiler {
  constructor(rt, tokens, out, line) { this.rt = rt; this.tk = tokens; this.i = 0; this.out = out; this.line = line; }
  peek() { return this.tk[this.i]; }
  next() { return this.tk[this.i++] || syntax(); }
  is(v) { const t = this.tk[this.i]; return !!t && (t.t === 'o' || t.t === 'i') && t.v === v; }
  eat(v) { if (this.is(v)) { this.i++; return true; } return false; }
  need(v) { if (!this.eat(v)) syntax(); }
  atEnd() { const t = this.peek(); return !t || t.t === 'r' || this.is(':') || this.is('ELSE'); }
  emit(f) { const ins = { f, line: this.line }; this.out.push(ins); return ins; }

  // ----- expressions: { f: () => value, s: is string } -----
  num() { const e = this.expr(); if (e.s) err('TYPE MISMATCH'); return e.f; }
  str() { const e = this.expr(); if (!e.s) err('TYPE MISMATCH'); return e.f; }
  expr() {
    let a = this.and();
    for (;;) {
      const x = this.eat('OR') ? 1 : this.eat('XOR') ? 2 : 0;
      if (!x) return a;
      const l = a.f, b = this.and(), r = b.f;
      if (a.s || b.s) err('TYPE MISMATCH');
      a = { f: x === 1 ? () => l() | r() : () => l() ^ r(), s: false };
    }
  }
  and() {
    let a = this.not();
    while (this.eat('AND')) {
      const l = a.f, b = this.not(), r = b.f;
      if (a.s || b.s) err('TYPE MISMATCH');
      a = { f: () => l() & r(), s: false };
    }
    return a;
  }
  not() {
    if (this.eat('NOT')) { const a = this.not(); if (a.s) err('TYPE MISMATCH'); const f = a.f; return { f: () => ~f(), s: false }; }
    return this.rel();
  }
  rel() {
    let a = this.add();
    for (;;) {
      const t = this.peek();
      if (!t || t.t !== 'o' || !['=', '<', '>', '<=', '>=', '<>'].includes(t.v)) return a;
      this.i++;
      const l = a.f, b = this.add(), r = b.f;
      if (a.s !== b.s) err('TYPE MISMATCH');
      const f = {
        '=': () => (l() === r() ? -1 : 0), '<>': () => (l() !== r() ? -1 : 0), '<': () => (l() < r() ? -1 : 0),
        '>': () => (l() > r() ? -1 : 0), '<=': () => (l() <= r() ? -1 : 0), '>=': () => (l() >= r() ? -1 : 0),
      }[t.v];
      a = { f, s: false };
    }
  }
  add() {
    let a = this.mod();
    for (;;) {
      const plus = this.eat('+'), minus = !plus && this.eat('-');
      if (!plus && !minus) return a;
      const l = a.f, b = this.mod(), r = b.f;
      if (a.s !== b.s || (a.s && minus)) err('TYPE MISMATCH');
      a = { f: a.s ? () => long(l() + r()) : plus ? () => l() + r() : () => l() - r(), s: a.s };
    }
  }
  mod() {
    let a = this.mul();
    while (this.eat('MOD')) {
      const l = a.f, b = this.mul(), r = b.f;
      if (a.s || b.s) err('TYPE MISMATCH');
      a = { f: () => { const x = l(), y = int(r()); if (!y) err('DIVISION BY ZERO'); return int(x) % y; }, s: false };
    }
    return a;
  }
  mul() {
    let a = this.unary();
    for (;;) {
      const times = this.eat('*'), over = !times && this.eat('/');
      if (!times && !over) return a;
      const l = a.f, b = this.unary(), r = b.f;
      if (a.s || b.s) err('TYPE MISMATCH');
      a = { f: times ? () => finite(l() * r()) : () => { const x = l(), y = r(); if (y === 0) err('DIVISION BY ZERO'); return x / y; }, s: false };
    }
  }
  unary() {
    const neg = this.eat('-');
    if (neg || this.eat('+')) {
      const a = this.unary(), f = a.f;
      if (a.s) err('TYPE MISMATCH');
      return neg ? { f: () => -f(), s: false } : a;
    }
    let a = this.primary();
    while (this.eat('^')) {
      const minus = this.eat('-'), b = this.primary(), l = a.f, r = b.f;
      if (a.s || b.s) err('TYPE MISMATCH');
      a = { f: minus ? () => finite(l() ** -r()) : () => finite(l() ** r()), s: false };
    }
    return a;
  }
  primary() {
    const t = this.next();
    if (t.t === 'n' || t.t === 's') { const v = t.v; return { f: () => v, s: t.t === 's' }; }
    if (t.t === 'o' && t.v === '(') { const e = this.expr(); this.need(')'); return e; }
    if (t.t !== 'i') syntax();
    if (Object.hasOwn(FUNCS, t.v)) return this.func(t.v);
    this.i--;
    const v = this.variable();
    return { f: v.get, s: v.s };
  }
  func(name) {
    const [sig, s, make] = FUNCS[name];
    const fn = make(this.rt);
    const types = sig.match(/\??[ns]/g) || [];
    const args = [];
    if (types.length && this.eat('(')) {
      for (let k = 0; k < types.length; k++) {
        if (k && !this.eat(',')) break;
        args.push(types[k].endsWith('s') ? this.str() : this.num());
      }
      this.need(')');
    }
    if (args.length < types.filter((x) => x[0] !== '?').length) syntax();
    const [a, b, c] = args;
    const f = args.length === 0 ? () => fn() : args.length === 1 ? () => fn(a()) : args.length === 2 ? () => fn(a(), b()) : () => fn(a(), b(), c());
    return { f, s };
  }
  // scalar or array element: { s, get(), set(v) }
  variable() {
    const t = this.next();
    if (t.t !== 'i' || KEYWORDS.has(t.v)) syntax();
    const name = t.v, s = name.endsWith('$');
    if (this.eat('(')) {
      const idx = [this.num()];
      while (this.eat(',')) idx.push(this.num());
      this.need(')');
      const arr = this.rt.array(name);
      const at = () => {
        if (!arr.a) this.rt.dim(arr, idx.map(() => 10), s);
        const d = arr.dims;
        if (d.length !== idx.length) err('BAD SUBSCRIPT');
        let o = 0;
        for (let k = 0; k < idx.length; k++) {
          const x = int(idx[k]());
          if (x < 0 || x >= d[k]) err('BAD SUBSCRIPT');
          o = o * d[k] + x;
        }
        return o;
      };
      return { s, name, get: () => { const o = at(); return arr.a[o]; }, set: (v) => { const o = at(); arr.a[o] = v; } };
    }
    const box = this.rt.scalar(name);
    return { s, name, box, get: () => box.v, set: (v) => { box.v = v; } };
  }

  // ----- statements -----
  statements() {
    for (;;) {
      while (this.eat(':'));
      const t = this.peek();
      if (!t || t.t === 'r' || this.is('ELSE')) return;
      this.statement();
      if (!this.atEnd()) syntax();
    }
  }
  lineRef() { const t = this.next(); if (t.t !== 'n') syntax(); return t.v; }
  statement() {
    const rt = this.rt, t = this.peek();
    if (t.t === 'd') { this.i++; for (const d of t.v) rt.data.push({ ...d, line: this.line }); return; }
    if (this.eat('?')) return this.print();
    if (t.t !== 'i') syntax();
    if (!KEYWORDS.has(t.v)) return this.let();
    this.i++;
    switch (t.v) {
      case 'PRINT': return this.print();
      case 'LET': return this.let();
      case 'INPUT': return this.input();
      case 'IF': return this.if();
      case 'GOTO': { const n = this.lineRef(); return void this.emit(() => rt.jump(n)); }
      case 'GOSUB': { const n = this.lineRef(); return void this.emit(() => rt.gosub(n)); }
      case 'RETURN': return void this.emit(() => rt.ret());
      case 'ON': return this.on();
      case 'FOR': return this.for();
      case 'NEXT': return this.nextStmt();
      case 'DIM': return this.dimStmt();
      case 'END': return void this.emit(() => rt.finish());
      case 'STOP': return void this.emit(() => rt.finish('break'));
      case 'RUN': { const n = this.atEnd() ? null : this.lineRef(); return void this.emit(() => rt.rerun(n)); }
      case 'READ': {
        do {
          const v = this.variable();
          this.emit(() => rt.read(v));
        } while (this.eat(','));
        return;
      }
      case 'RESTORE': { const n = this.atEnd() ? null : this.lineRef(); return void this.emit(() => rt.restore(n)); }
      case 'CLS': return void this.emit(() => rt.io.cls());
      case 'LOCATE': {
        const r = this.num(); this.need(',');
        const c = this.num();
        return void this.emit(() => rt.io.locate(int(r()), int(c())));
      }
      case 'COLOR': {
        const f = this.atEnd() ? null : this.num();
        const b = this.eat(',') ? this.num() : null;
        const ok = (x) => { const c = int(x); if (c < 0 || c > 255) err('ILLEGAL QUANTITY'); return c; };
        return void this.emit(() => rt.io.color(f ? ok(f()) : null, b ? ok(b()) : f ? undefined : null));
      }
      case 'PLOT': return this.draw(2, (a, c) => rt.io.plot(a[0], a[1], c));
      case 'LINE': return this.draw(4, (a, c) => rt.io.line(a[0], a[1], a[2], a[3], c));
      case 'CIRCLE': return this.draw(3, (a, c) => rt.io.circle(a[0], a[1], a[2], c));
      case 'BEEP': {
        const f = this.atEnd() ? null : this.num();
        const d = this.eat(',') ? this.num() : null;
        return void this.emit(() => rt.io.sound(f ? f() : 880, d ? d() : 0.1));
      }
      case 'SOUND': {
        const f = this.num(); this.need(',');
        const d = this.num();
        return void this.emit(() => { const s = Math.max(0, Math.min(3, d())); rt.io.sound(f(), s); rt.sleep(s); });
      }
      case 'SLEEP': case 'PAUSE': {
        const d = this.atEnd() ? null : this.num();
        return void this.emit(d ? () => rt.sleep(d()) : () => rt.waitKey());
      }
      case 'RANDOMIZE': {
        const s = this.atEnd() ? null : this.num();
        return void this.emit(() => rt.seed(s ? s() : Date.now()));
      }
      default: syntax();
    }
  }
  draw(n, fn) {
    const args = [this.num()];
    while (args.length < n) { this.need(','); args.push(this.num()); }
    const col = this.eat(',') ? this.num() : null;
    const v = new Array(n);
    this.emit(() => {
      for (let k = 0; k < n; k++) v[k] = Math.round(args[k]());
      let c = null;
      if (col) { c = int(col()); if (c < 0 || c > 255) err('ILLEGAL QUANTITY'); }
      fn(v, c);
    });
  }
  let() {
    const v = this.variable();
    this.need('=');
    const e = this.expr();
    if (e.s !== v.s) err('TYPE MISMATCH');
    const f = e.f;
    if (v.box) { const box = v.box; this.emit(() => { box.v = f(); }); } else this.emit(() => v.set(f()));
  }
  print() {
    const rt = this.rt, parts = [];
    let newline = true;
    while (!this.atEnd()) {
      newline = true;
      if (this.eat(';')) { newline = false; continue; }
      if (this.eat(',')) { newline = false; parts.push(() => rt.io.zone()); continue; }
      if (this.is('TAB') || this.is('SPC')) {
        const tab = this.next().v === 'TAB';
        this.need('(');
        const n = this.num();
        this.need(')');
        parts.push(tab ? () => rt.io.tab(int(n())) : () => rt.io.write(' '.repeat(Math.max(0, Math.min(255, int(n()))))));
        continue;
      }
      const e = this.expr(), f = e.f;
      parts.push(e.s ? () => rt.io.write(f()) : () => { const x = f(); rt.io.number((x < 0 ? '' : ' ') + fmtNum(x) + ' '); });
    }
    this.emit(() => {
      for (let k = 0; k < parts.length; k++) parts[k]();
      if (newline) rt.io.newline();
    });
  }
  input() {
    const rt = this.rt;
    let prompt = '? ';
    const t = this.peek();
    if (t && t.t === 's') {
      this.i++;
      if (this.eat(';')) prompt = t.v + '? ';
      else { this.need(','); prompt = t.v; }
    }
    const vars = [this.variable()];
    while (this.eat(',')) vars.push(this.variable());
    this.emit(() => rt.ask(prompt, vars));
  }
  if() {
    const rt = this.rt, cond = this.num();
    let to = -1;
    this.emit(() => { if (!cond()) rt.pc = to; });
    const branch = () => {
      const t = this.peek();
      if (t && t.t === 'n') { const n = this.lineRef(); this.emit(() => rt.jump(n)); }
      else this.statements();
    };
    if (this.is('GOTO')) this.statement();
    else this.need('THEN');
    branch();
    const mark = this.i;
    while (this.eat(':'));
    if (!this.is('ELSE')) this.i = mark;
    if (this.eat('ELSE')) {
      let end = -1;
      this.emit(() => { rt.pc = end; });
      to = this.out.length;
      branch();
      end = this.out.length;
    } else to = this.out.length;
  }
  on() {
    const rt = this.rt, x = this.num();
    const sub = this.eat('GOSUB');
    if (!sub) this.need('GOTO');
    const list = [this.lineRef()];
    while (this.eat(',')) list.push(this.lineRef());
    this.emit(() => {
      const n = list[int(x()) - 1];
      if (n !== undefined) sub ? rt.gosub(n) : rt.jump(n);
    });
  }
  for() {
    const rt = this.rt, v = this.variable();
    if (v.s || !v.box) syntax();
    this.need('=');
    const from = this.num();
    this.need('TO');
    const to = this.num();
    const step = this.eat('STEP') ? this.num() : null;
    this.emit(() => rt.forLoop(v.box, from(), to(), step ? step() : 1));
  }
  nextStmt() {
    const rt = this.rt;
    if (this.atEnd()) return void this.emit(() => rt.nextLoop(null));
    do {
      const v = this.variable();
      if (!v.box) syntax();
      this.emit(() => rt.nextLoop(v.box));
    } while (this.eat(','));
  }
  dimStmt() {
    do {
      const t = this.next();
      if (t.t !== 'i' || KEYWORDS.has(t.v)) syntax();
      this.need('(');
      const dims = [this.num()];
      while (this.eat(',')) dims.push(this.num());
      this.need(')');
      const arr = this.rt.array(t.v), s = t.v.endsWith('$');
      this.emit(() => {
        if (arr.a) err('REDIMMED ARRAY');
        this.rt.dim(arr, dims.map((d) => int(d()) + 1), s);
      });
    } while (this.eat(','));
  }
}

// ---------- runtime ----------
// io: cols, rows, write, newline, zone, tab, cls, locate, color, plot, point, line, circle, sound, ask,
//     scrolled (lines scrolled so far), done(reason, line, message)
export class Runtime {
  constructor(io) {
    this.io = io;
    this.vars = new Map();
    this.arrays = new Map();
    this.keys = [];
    this.state = 'idle';          // idle | run | input | key
    this.t = 0; this.wake = 0;
    this.seed(Math.random() * 1e9);
    this.clear();
  }
  get running() { return this.state !== 'idle'; }
  seed(s) { this.s = (Math.floor(s) ^ 0x2f6b1d) >>> 0; this.last = 0; }
  random() {
    let t = this.s = (this.s + 0x6d2b79f5) >>> 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (this.last = ((t ^ (t >>> 14)) >>> 0) / 4294967296);
  }
  scalar(name) {
    let b = this.vars.get(name);
    if (!b) { b = { v: name.endsWith('$') ? '' : 0 }; this.vars.set(name, b); }
    return b;
  }
  array(name) {
    let a = this.arrays.get(name);
    if (!a) { a = { a: null, dims: null }; this.arrays.set(name, a); }
    return a;
  }
  dim(arr, dims, s) {
    let n = 1;
    for (const d of dims) { if (d < 1) err('ILLEGAL QUANTITY'); n *= d; }
    let used = n;
    for (const a of this.arrays.values()) if (a.a) used += a.a.length;
    if (used > MAXCELLS) err('OUT OF MEMORY');
    arr.dims = dims;
    arr.a = new Array(n).fill(s ? '' : 0);
  }
  clear() {
    for (const [k, b] of this.vars) b.v = k.endsWith('$') ? '' : 0;
    for (const a of this.arrays.values()) a.a = null;
    this.fors = []; this.subs = []; this.dp = 0;
  }

  // program: sorted [number, text]; direct: an immediate line, or null to RUN
  start(program, direct = null, from = null) {
    this.program = program;
    this.out = []; this.data = []; this.lineAt = new Map();
    if (direct === null) { this.clear(); this.vars.clear(); this.arrays.clear(); }
    else { this.fors = []; this.subs = []; }
    for (const [n, text] of program) { this.lineAt.set(n, this.out.length); this.compileLine(n, text); }
    this.out.push({ f: () => this.finish(), line: null });
    const imm = this.out.length;
    if (direct !== null) {
      this.compileLine(null, direct);
      this.out.push({ f: () => this.finish(), line: null });
    }
    this.pc = direct !== null ? imm : 0;
    this.dp = 0; this.wake = 0; this.keys.length = 0; this.state = 'run'; this.line = null;
    if (from !== null) {
      try { this.jump(from); } catch (e) { this.fail(e); }
    }
  }
  compileLine(n, text) {
    const start = this.out.length;
    try {
      const c = new Compiler(this, tokenize(text), this.out, n);
      c.statements();
      if (c.peek() && c.peek().t !== 'r') syntax();
    } catch (e) {
      if (!(e instanceof BasicError) && !(e instanceof RangeError)) throw e;
      const msg = e instanceof RangeError ? 'FORMULA TOO COMPLEX' : e.message;
      this.out.length = start;
      this.out.push({ f: () => err(msg), line: n });
    }
  }

  jump(n) {
    const i = this.lineAt.get(n);
    if (i === undefined) err("UNDEF'D STATEMENT");
    this.pc = i;
  }
  gosub(n) {
    if (this.subs.length >= MAXSTACK) err('OUT OF MEMORY');
    this.subs.push({ pc: this.pc, fors: this.fors.length });
    this.jump(n);
  }
  ret() {
    const r = this.subs.pop();
    if (!r) err('RETURN WITHOUT GOSUB');
    this.pc = r.pc;
    if (this.fors.length > r.fors) this.fors.length = r.fors;
  }
  forLoop(box, from, to, step) {
    box.v = from;
    const k = this.fors.findIndex((f) => f.box === box);
    if (k >= 0) this.fors.length = k;
    if (this.fors.length >= MAXSTACK) err('OUT OF MEMORY');
    this.fors.push({ box, to, step, pc: this.pc });
  }
  nextLoop(box) {
    let k = this.fors.length - 1;
    if (box) while (k >= 0 && this.fors[k].box !== box) k--;
    if (k < 0) err('NEXT WITHOUT FOR');
    this.fors.length = k + 1;
    const f = this.fors[k], v = (f.box.v += f.step);
    if (f.step >= 0 ? v <= f.to : v >= f.to) this.pc = f.pc;
    else this.fors.pop();
  }
  read(v) {
    const d = this.data[this.dp];
    if (!d) err('OUT OF DATA');
    this.dp++;
    if (v.s) return v.set(d.v);
    const x = d.v === '' ? 0 : Number(d.v);
    if (d.q || !Number.isFinite(x)) err('SYNTAX');
    v.set(x);
  }
  restore(n) {
    if (n === null) { this.dp = 0; return; }
    const i = this.data.findIndex((d) => d.line !== null && d.line >= n);
    this.dp = i < 0 ? this.data.length : i;
  }
  rerun(n) { this.start(this.program, null, n); this.pause = true; }
  sleep(s) {
    if (!(s > 0)) { this.pause = true; return; }
    this.wake = this.t + Math.min(s, 3600);
    this.pause = true;
  }
  waitKey() { this.state = 'key'; this.keys.length = 0; this.pause = true; }
  ask(prompt, vars) {
    this.pending = { prompt, vars };
    this.state = 'input';
    this.pause = true;
    this.io.ask(prompt);
  }
  // a typed line for INPUT; false = wrong type, ask again
  answer(text) {
    const { vars } = this.pending;
    let parts = [text];
    if (vars.length > 1 || text.trim().startsWith('"')) parts = (text.match(/("[^"]*"?|[^,]*)(,|$)/g) || []).map((p) => p.replace(/,$/, ''));
    const values = [];
    for (let i = 0; i < vars.length; i++) {
      let p = (parts[i] ?? '').trim();
      if (i >= parts.length) return false;
      if (vars[i].s) { if (p.startsWith('"')) p = p.replace(/^"|"$/g, ''); values.push(p); }
      else {
        const x = p === '' ? 0 : Number(p);
        if (!Number.isFinite(x)) return false;
        values.push(x);
      }
    }
    this.state = 'run';
    try { vars.forEach((v, i) => v.set(values[i])); } catch (e) { this.fail(e); }
    return true;
  }
  key(ch) {
    if (this.state === 'key') { this.state = 'run'; return; }
    if (this.keys.length < 16) this.keys.push(ch);
  }

  finish(reason = 'end') {
    this.state = 'idle';
    this.pause = true;
    this.io.done(reason, this.line);
  }
  fail(e) {
    if (!(e instanceof BasicError)) console.error(e);
    this.state = 'idle';
    this.io.done('error', this.line, e instanceof BasicError ? e.message : 'INTERNAL');
  }
  stop() { if (this.running) this.finish('break'); }

  // run for about `ms` milliseconds, or until the screen has scrolled `lines` times
  frame(t, ms, lines) {
    this.t = t;
    if (this.state !== 'run' || t < this.wake) return;
    const t0 = performance.now(), sc = this.io.scrolled;
    this.pause = false;
    try {
      for (let n = 1; ; n++) {
        const ins = this.out[this.pc++];
        this.line = ins.line;
        ins.f();
        if (this.pause || this.io.scrolled - sc >= lines) return;
        if ((n & 31) === 0 && performance.now() - t0 > ms) return;
      }
    } catch (e) { this.fail(e); }
  }
}
