// PC-TEXT: the 40x24 page buffer, the block mosaics and every page of the service.
import { C, wrap } from '../screen.js';
import { openURL } from '../ui.js';
import { ME, PROJECTS } from '../content.js';
import { board } from '../board.js';
import { SCENES } from '../scenes/index.js';

export const PW = 40, PH = 24;
const K = C.BLACK, R = C.BRED, G = C.BGREEN, Y = C.BYELLOW, B = C.BBLUE, M = C.BMAGENTA, Cy = C.BCYAN, W = C.BWHITE;

// ---------- mosaics ----------

// 2x3 pixels in one cell; bits: 1 2 / 4 8 / 16 32 (left to right, top to bottom)
export const SEXTANTS = Array.from({ length: 64 }, (_, p) => {
  if (p === 0) return 32;
  if (p === 21) return 0x258c;
  if (p === 42) return 0x2590;
  if (p === 63) return 0x2588;
  return 0x1fb00 + p - 1 - (p > 21 ? 1 : 0) - (p > 42 ? 1 : 0);
});

// shared pixel canvas, one byte per mosaic pixel: 0 = empty, else a colour
const BW = 80, BH = 72;
const px = new Uint8Array(BW * BH);
const wipe = () => px.fill(0);
function dot(x, y, c) {
  x = Math.round(x); y = Math.round(y);
  if (x >= 0 && y >= 0 && x < BW && y < BH) px[y * BW + x] = c;
}
function rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) dot(x + i, y + j, c); }
function disc(cx, cy, rx, ry, c) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    const a = (x - cx) / rx, b = (y - cy) / ry;
    if (a * a + b * b <= 1) dot(x, y, c);
  }
}
function line(x0, y0, x1, y1, c, thick = 1) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let i = 0; i <= n; i++) rect(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), thick, thick, c);
}
// filled triangle
function tri(ax, ay, bx, by, cx, cy, c) {
  const side = (x, y, x0, y0, x1, y1) => (x - x0) * (y1 - y0) - (y - y0) * (x1 - x0);
  for (let y = Math.min(ay, by, cy); y <= Math.max(ay, by, cy); y++) for (let x = Math.min(ax, bx, cx); x <= Math.max(ax, bx, cx); x++) {
    const a = side(x, y, ax, ay, bx, by), b = side(x, y, bx, by, cx, cy), d = side(x, y, cx, cy, ax, ay);
    if ((a >= 0 && b >= 0 && d >= 0) || (a <= 0 && b <= 0 && d <= 0)) dot(x, y, c);
  }
}

// ---------- page buffer ----------

export class Page {
  constructor() {
    this.cp = new Int32Array(PW * PH);
    this.fg = new Uint8Array(PW * PH);
    this.bg = new Uint8Array(PW * PH);
    this.hots = [];
    this.clear();
  }
  clear() { this.cp.fill(32); this.fg.fill(W); this.bg.fill(K); this.hots.length = 0; }
  put(x, y, cp, fg = W, bg = K) {
    if (x < 0 || y < 0 || x >= PW || y >= PH) return;
    const i = y * PW + x;
    this.cp[i] = typeof cp === 'number' ? cp : cp.codePointAt(0);
    this.fg[i] = fg; this.bg[i] = bg;
  }
  text(x, y, str, fg = W, bg = K) {
    for (let i = 0; i < str.length; i++) this.put(x++, y, str.charCodeAt(i), fg, bg);
    return x;
  }
  center(y, str, fg, bg) { return this.text((PW - str.length) >> 1, y, str, fg, bg); }
  bar(y, bg, h = 1) { for (let j = 0; j < h; j++) for (let x = 0; x < PW; x++) this.put(x, y + j, 32, W, bg); }
  hot(x, y, w, h, fn) { this.hots.push({ x, y, w, h, fn }); }
  // turn the pixel canvas (from px 0,0) into cells at x,y; w,h in cells
  blit(x, y, w, h, back = K) {
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
      let fg = 0, bg = 0, empty = false, bits = 0;
      for (let k = 0; k < 6; k++) {
        const v = px[(r * 3 + (k >> 1)) * BW + c * 2 + (k & 1)];
        if (!v) empty = true; else if (!fg) fg = v; else if (v !== fg && !bg) bg = v;
      }
      if (empty) bg = 0;
      for (let k = 0; k < 6; k++) {
        const v = px[(r * 3 + (k >> 1)) * BW + c * 2 + (k & 1)];
        if (v && v !== bg) bits |= 1 << k;
      }
      this.put(x + c, y + r, SEXTANTS[bits], fg || W, bg || back);
    }
  }
}

// ---------- lettering ----------

// 5x6 capitals, rows top to bottom; each letter is 3 cells wide and 2 high
const FONT = {
  A: '.###.|#...#|#...#|#####|#...#|#...#', B: '####.|#...#|####.|#...#|#...#|####.',
  C: '.####|#....|#....|#....|#....|.####', D: '####.|#...#|#...#|#...#|#...#|####.',
  E: '#####|#....|####.|#....|#....|#####', F: '#####|#....|####.|#....|#....|#....',
  G: '.####|#....|#....|#..##|#...#|.###.', H: '#...#|#...#|#####|#...#|#...#|#...#',
  I: '#####|..#..|..#..|..#..|..#..|#####', J: '..###|...#.|...#.|...#.|#..#.|.##..',
  K: '#...#|#..#.|###..|#..#.|#...#|#...#', L: '#....|#....|#....|#....|#....|#####',
  M: '#...#|##.##|#.#.#|#...#|#...#|#...#', N: '#...#|##..#|#.#.#|#..##|#...#|#...#',
  O: '.###.|#...#|#...#|#...#|#...#|.###.', P: '####.|#...#|#...#|####.|#....|#....',
  Q: '.###.|#...#|#...#|#.#.#|#..#.|.##.#', R: '####.|#...#|#...#|####.|#..#.|#...#',
  S: '.####|#....|.###.|....#|....#|####.', T: '#####|..#..|..#..|..#..|..#..|..#..',
  U: '#...#|#...#|#...#|#...#|#...#|.###.', V: '#...#|#...#|#...#|#...#|.#.#.|..#..',
  W: '#...#|#...#|#...#|#.#.#|##.##|#...#', X: '#...#|.#.#.|..#..|..#..|.#.#.|#...#',
  Y: '#...#|.#.#.|..#..|..#..|..#..|..#..', Z: '#####|...#.|..#..|.#...|#....|#####',
  0: '.###.|#..##|#.#.#|#.#.#|##..#|.###.', 1: '..#..|.##..|..#..|..#..|..#..|.###.',
  2: '.###.|#...#|...#.|..#..|.#...|#####', 3: '####.|....#|.###.|....#|....#|####.',
  4: '#..#.|#..#.|#..#.|#####|...#.|...#.', 5: '#####|#....|####.|....#|....#|####.',
  6: '.###.|#....|####.|#...#|#...#|.###.', 7: '#####|....#|...#.|..#..|..#..|..#..',
  8: '.###.|#...#|.###.|#...#|#...#|.###.', 9: '.###.|#...#|.####|....#|....#|.###.',
  '-': '.....|.....|.###.|.....|.....|.....', '?': '.###.|#...#|...#.|..#..|.....|..#..',
  '!': '..#..|..#..|..#..|..#..|.....|..#..', '.': '.....|.....|.....|.....|.##..|.##..',
};
const glyphs = Object.fromEntries(Object.entries(FONT).map(([k, v]) => [k, v.split('|')]));

export const bigWidth = (str) => str.length * 3;

// mosaic headline, 2 rows high; colours is one colour or [top, bottom]
function big(p, x, y, str, colour, back = K) {
  wipe();
  const [top, low] = Array.isArray(colour) ? colour : [colour, colour];
  let gx = 0;
  for (const ch of str.toUpperCase()) {
    const g = glyphs[ch === 'Ô' ? 'O' : ch];
    if (g) for (let j = 0; j < 6; j++) for (let i = 0; i < 5; i++) if (g[j][i] === '#') dot(gx + i, j, j < 3 ? top : low);
    gx += 6;
  }
  p.blit(x, y, str.length * 3, 2, back);
  // accents go in the line above
  const hat = str.toUpperCase().indexOf('Ô');
  if (hat >= 0) {
    wipe();
    dot(2, 0, top); dot(1, 1, top); dot(3, 1, top);
    p.blit(x + hat * 3, y - 1, 3, 1, back);
  }
}
const bigC = (p, y, str, colour, back) => big(p, (PW - str.length * 3 + 1) >> 1, y, str, colour, back);

// letters from the computer's own 8x8 font, stretched into mosaic pixels
function stretched(p, font8, x, y, str, sx, sy, colour, back = K) {
  wipe();
  let gx = 0;
  for (const ch of str) {
    const cp = ch.codePointAt(0);
    for (let j = 0; j < Math.floor(8 * sy); j++) for (let i = 0; i < 8 * sx; i++) {
      if (font8.pixel(cp, Math.floor(i / sx), Math.floor(j / sy))) dot(gx + i, j, colour(Math.floor(j / sy)));
    }
    gx += 8 * sx;
  }
  p.blit(x, y, Math.ceil(gx / 2), Math.ceil(Math.floor(8 * sy) / 3), back);
}

// split a project name into lines of mosaic letters
function nameLines(name) {
  const out = [];
  for (const w of name.split('_')) {
    const last = out[out.length - 1];
    if (last !== undefined && last.length + 1 + w.length <= 13) out[out.length - 1] += ' ' + w;
    else out.push(w);
  }
  return out;
}

// ---------- pictures (80 x 51 mosaic pixels, animated) ----------

function computer(t) {
  rect(17, 1, 46, 31, W); rect(20, 4, 40, 25, K);
  const code = [14, 22, 9, 27, 18];
  const shown = (t * 14) % 130;
  let n = 0;
  code.forEach((w, row) => {
    const len = Math.max(0, Math.min(w, Math.floor(shown - n)));
    rect(23, 7 + row * 4, len, 2, G);
    if (shown > n && shown < n + w && t % 0.4 < 0.25) rect(23 + len, 7 + row * 4, 2, 2, W);
    n += w;
  });
  if (shown >= n && t % 0.8 < 0.45) rect(23, 27, 3, 1, G);
  dot(58, 30, t % 1.3 < 0.2 ? K : R); dot(59, 30, t % 1.3 < 0.2 ? K : R);
  rect(33, 32, 14, 3, W); rect(24, 35, 32, 2, W);
  rect(10, 40, 60, 10, Cy);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 14; i++) {
    const hit = Math.floor(t * 7) % 42 === (i * 11 + j * 17) % 42;
    rect(13 + i * 4, 41 + j * 3, 3, 2, hit ? Y : K);
  }
}

function television(t) {
  const wag = Math.round(Math.sin(t * 1.4) * 3);
  line(32, 11, 20 + wag, 0, W); line(46, 11, 60 + wag, 0, W);
  rect(10, 11, 60, 36, R); rect(10, 11, 2, 2, K); rect(68, 11, 2, 2, K); rect(10, 45, 2, 2, K); rect(68, 45, 2, 2, K);
  const bars = [W, Y, Cy, G, M, R, B];
  const roll = Math.floor(t * 1.5);
  for (let i = 0; i < 7; i++) rect(14 + i * 6, 15, 6, 28, bars[(i + roll) % 7]);
  const scan = 15 + Math.floor((t * 9) % 28);
  rect(14, scan, 42, 1, K);
  rect(59, 15, 8, 28, W);
  disc(63, 21, 3, 3, K); disc(63, 30, 3, 3, K);
  line(63, 21, 63 + Math.round(Math.cos(t * 2) * 2), 21 + Math.round(Math.sin(t * 2) * 2), Y);
  for (let j = 0; j < 4; j++) rect(60, 36 + j * 2, 6, 1, K);
  rect(16, 47, 6, 4, W); rect(58, 47, 6, 4, W);
}

function cassette(t) {
  rect(6, 6, 68, 42, W); rect(10, 9, 60, 27, Y);
  rect(10, 9, 60, 4, R); rect(10, 31, 60, 2, R);
  for (let i = 0; i < 3; i++) rect(14, 15 + i * 2, 52, 1, K);
  rect(18, 21, 44, 10, K);
  const phase = (t * 0.04) % 1;
  disc(29, 26, 3 + 4 * (1 - phase), 3 + 4 * (1 - phase), M); disc(51, 26, 3 + 4 * phase, 3 + 4 * phase, M);
  for (const cx of [29, 51]) {
    disc(cx, 26, 3, 3, W);
    for (let k = 0; k < 3; k++) {
      const a = t * 3 + k * 2.094;
      line(cx, 26, cx + Math.cos(a) * 3, 26 + Math.sin(a) * 3, K);
    }
  }
  rect(34, 29, 12, 1, W);
  tri(17, 48, 63, 48, 56, 39, W); tri(17, 48, 56, 39, 24, 39, W);
  for (const x of [27, 35, 44, 52]) rect(x, 42, 2, 2, K);
  for (let i = 0; i < 9; i++) {
    const x = (i * 9 + Math.floor(t * 10)) % 80, h = 1 + Math.round(Math.abs(Math.sin(t * 5 + i * 1.7)) * 3);
    rect(x, 4 - h, 2, h, G);
  }
}

function rocket(t) {
  for (let i = 0; i < 34; i++) {
    const x = (i * 37 + 11) % 80, y = Math.floor((i * 23 + t * (6 + (i % 4) * 5)) % 52);
    if ((t * 2 + i) % 5 > 0.4) dot(x, y, i % 5 === 0 ? Y : W);
  }
  const bob = Math.round(Math.sin(t * 2.2) * 2), y = 4 + bob;
  tri(40, y, 33, y + 11, 47, y + 11, R);
  rect(33, y + 11, 15, 20, W);
  disc(40, y + 18, 5, 5, B); disc(40, y + 18, 3, 3, Cy); dot(38, y + 16, W);
  tri(33, y + 21, 33, y + 32, 24, y + 35, R); tri(47, y + 21, 47, y + 32, 56, y + 35, R);
  rect(36, y + 31, 9, 3, M);
  const f = 8 + Math.round(Math.sin(t * 23) * 2 + Math.sin(t * 37) * 2);
  tri(35, y + 34, 45, y + 34, 40, y + 34 + f, R);
  tri(37, y + 34, 43, y + 34, 40, y + 34 + Math.round(f * 0.65), Y);
}

function cat(t) {
  const sway = Math.sin(t * 2);
  for (let i = 0; i < 26; i++) {
    const k = i / 25;
    disc(52 + k * 17 + Math.sin(k * 3) * 2 + sway * k * k * 7, 43 - k * k * 27, 2.2, 2.2, Y);
  }
  disc(38, 37, 17, 13, Y);
  tri(24, 3, 22, 17, 34, 11, Y); tri(52, 3, 54, 17, 42, 11, Y);
  tri(26, 7, 25, 14, 31, 11, M); tri(50, 7, 51, 14, 45, 11, M);
  disc(38, 18, 16, 11, Y);
  const blink = t % 4 > 3.8;
  const look = Math.round(Math.sin(t * 0.7) * 1.4);
  for (const ex of [31, 45]) {
    if (blink) { rect(ex - 3, 17, 7, 1, K); continue; }
    disc(ex, 16, 3.5, 3.5, G); rect(ex + look, 13, 1, 7, K);
  }
  tri(36, 21, 40, 21, 38, 23, M);
  line(38, 23, 35, 26, K); line(38, 23, 41, 26, K);
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) line(38 + s * 9, 22 + k, 38 + s * 24, 19 + k * 4, W);
  rect(28, 45, 7, 6, W); rect(42, 45, 7, 6, W);
  for (const x of [30, 32, 44, 46]) rect(x, 49, 1, 2, K);
}

const ART = [['COMPUTER', computer], ['TELEVISION', television], ['CASSETTE', cassette], ['ROCKET', rocket], ['CAT', cat]];

// ---------- pages ----------

const QUIZ = [
  ['HOW MANY COLUMNS DOES THE IBM PUNCHED CARD HAVE?', ['40', '80', '132'], 1, 'The 80 column card of 1928.'],
  ['WHICH PROCESSOR RUNS THE APPLE II?', ['Zilog Z80', 'Intel 8080', 'MOS 6502'], 2, 'The 6502, also found in the BBC Micro.'],
  ['WHAT IS THE ASCII CODE OF THE CAPITAL A?', ['65', '97', '41'], 0, '65, which is 41 in hexadecimal.'],
  ['WHAT DOES THE CONTROL CODE BEL, NUMBER 7, DO?', ['Clears the screen', 'Rings the bell', 'Ends the file'], 1, 'On a teletype it struck a real bell.'],
  ['HOW MANY BLOCKS MAKE ONE TELETEXT MOSAIC CELL?', ['4', '8', '6'], 2, '2 across and 3 down: 64 patterns.'],
  ['WHICH PROCESSOR IS INSIDE THE ZX SPECTRUM?', ['Zilog Z80', 'MOS 6502', 'Motorola 68000'], 0, 'A Z80 running at 3.5 MHz.'],
  ['WHAT DOES THE LETTER R STAND FOR IN CRT?', ['Raster', 'Ray', 'Refresh'], 1, 'Cathode ray tube.'],
];

const RIDDLES = [
  ['How many programmers does it take to change a light bulb?', 'None. That is a hardware problem.'],
  ['Why did the computer go to the doctor?', 'It had caught a virus.'],
  ['What does a computer eat when it is peckish?', 'Microchips.'],
  ['Why was the television so calm?', 'It had excellent reception.'],
  ['What did the cursor say to the screen?', 'Wait for me, I will be there in a blink.'],
];

const SUBS = [
  [null, '[ FAN WHIRRING ]'],
  ['TV', 'You have been on all night.'],
  ['PC', 'I was computing.'],
  ['TV', 'You were drawing a cat.'],
  ['PC', 'A very demanding cat.'],
  [null, '[ TUBE HUMMING ]'],
  ['TV', 'Somebody is reading this.'],
  ['PC', 'Quick. Look busy.'],
  [null, '[ FRANTIC KEYBOARD ]'],
  ['TV', 'That was not busy.'],
  ['PC', 'It was forty columns of busy.'],
  [null, '[ LONG SILENCE ]'],
];

const clean = (font, str) => [...str.replace(/[‘’]/g, "'").replace(/[“”]/g, '"')].map((c) => (font.has(c.codePointAt(0)) ? c : ' ')).join('');

// title band used by most pages: mosaic word on a coloured bar
function banner(p, word, fg, bg, y = 1) {
  p.bar(y, bg, 2);
  bigC(p, y, word, fg, bg);
}

// a row of a selectable list
function entry(p, st, y, i, label, num, fn) {
  const on = st.cursor === i;
  const bg = on ? B : K;
  p.bar(y, bg);
  p.text(2, y, label, on ? Y : W, bg);
  for (let x = label.length + 3; x < 33; x++) p.put(x, y, '.', on ? W : B, bg);
  p.text(34, y, String(num), Cy, bg);
  p.hot(0, y, PW, 1, fn);
}

export function buildPages(sys, go) {
  const font = sys.font, font8 = sys.font8;
  const pages = new Map();
  const add = (num, def) => pages.set(num, { num, subs: 1, secs: 8, ...def });
  const to = (n) => () => go(n);
  const INDEX = ['INDEX', 100];
  const firstProject = 103, lastProject = firstProject + PROJECTS.length - 1;

  // ---- 100 index ----
  const contents = [
    ['WHO', 101], ['PROJECTS', 102], ['CONTACT', 150], ['MESSAGE BOARD', 200], ['QUIZ', 300], ['RIDDLES', 310],
    ['TV GUIDE', 400], ['GALLERY', 500], ['CLOCK', 600], ['SUBTITLES', 888], ['COLOPHON', 999],
  ];
  add(100, {
    title: 'INDEX',
    links: [['WHO', 101], ['PROJECTS', 102], ['QUIZ', 300], ['TV GUIDE', 400]],
    items: contents.map(([, n]) => to(n)),
    draw(p, st) {
      p.bar(1, B, 4);
      stretched(p, font8, 6, 1, 'PC-TEXT', 1, 1.5, () => Y, B);
      for (let x = 0; x < PW; x++) p.put(x, 5, SEXTANTS[3], (x + Math.floor(st.t * 8)) % 8 < 4 ? Cy : B);
      contents.forEach(([label, n], i) => entry(p, st, 7 + i, i, label, n, this.items[i]));
      // a small rocket crosses the foot of the page, when the glass has all 24 rows
      if (st.short) return;
      wipe();
      const x = Math.floor((st.t * 9) % 104) - 16;
      tri(x + 9, 1, x + 9, 7, x + 15, 4, R); rect(x + 2, 2, 8, 5, W); rect(x + 6, 3, 2, 3, B);
      tri(x + 2, 1, x + 2, 3, x + 5, 3, R); tri(x + 2, 7, x + 2, 5, x + 5, 5, R);
      tri(x + 1, 3, x + 1, 5, x - 3 - (Math.floor(st.t * 14) % 3) * 2, 4, Y);
      for (let k = 1; k < 7; k++) if ((k + Math.floor(st.t * 12)) % 3) dot(x - 6 - k * 3, 4 + (k % 2), k % 2 ? M : B);
      p.blit(0, 19, PW, 3);
    },
  });

  // ---- 101 who ----
  const about = ME.about.map((t) => wrap(clean(font, t), 36));
  const nameParts = ME.name.toUpperCase().replace('-', '- ').split(' ');
  add(101, {
    title: 'WHO',
    subs: 3 + about.length,
    links: [['PROJECTS', 102], ['CONTACT', 150], ['QUIZ', 300], INDEX],
    draw(p, st) {
      const s = st.sub;
      if (s === 0) {
        banner(p, 'WHO', Y, B);
        nameParts.forEach((w, i) => bigC(p, 5 + i * 3, w, [Cy, G]));
        p.center(15, ME.line, Y);
        p.bar(17, R);
        p.center(17, ME.where.toUpperCase(), W, R);
      } else if (s <= about.length) {
        banner(p, 'ABOUT', W, M);
        about[s - 1].forEach((l, i) => p.text(2, 5 + i * 2, l, i === 0 ? Y : W));
      } else if (s === about.length + 1) {
        banner(p, 'SKILLS', B, G);
        ME.skills.forEach((k, i) => { p.put(2, 4 + i, SEXTANTS[63], [R, G, Y, B, M, Cy, W][i % 7]); p.text(5, 4 + i, k, W); });
        p.bar(13, B); p.text(2, 13, 'LANGUAGES', Y, B);
        ME.languages.forEach(([l, lv], i) => { p.text(2, 15 + i, l, Cy); p.text(16, 15 + i, lv, W); });
      } else {
        banner(p, 'STUDIES', B, Cy);
        ME.education.forEach(([when, where, what], i) => {
          const y = 5 + i * 5;
          p.text(2, y, when, Y); p.text(2, y + 1, clean(font, where), Cy);
          wrap(clean(font, what), 36).forEach((l, j) => p.text(2, y + 2 + j, l, W));
        });
      }
    },
  });

  // ---- 102 project list, then one page each ----
  add(102, {
    title: 'PROJECTS',
    links: [['FIRST', firstProject], ['WHO', 101], ['CONTACT', 150], INDEX],
    items: PROJECTS.map((_, i) => to(firstProject + i)),
    draw(p, st) {
      banner(p, 'PROJECTS', Y, R);
      const step = PROJECTS.length <= 9 ? 2 : 1;
      PROJECTS.slice(0, 16).forEach((pr, i) => {
        const y = 5 + i * step;
        entry(p, st, y, i, pr.name.slice(0, 27), firstProject + i, this.items[i]);
      });
    },
  });
  PROJECTS.forEach((pr, i) => {
    const num = firstProject + i;
    const names = nameLines(pr.name);
    const body = wrap(clean(font, pr.text), 36);
    const url = pr.url.replace(/^https?:\/\//, '');
    const urls = url.length > 36 ? [url.slice(0, url.lastIndexOf('/') + 1), url.slice(url.lastIndexOf('/') + 1)] : [url];
    const open = () => openURL(pr.url);
    add(num, {
      title: pr.name,
      links: [['OPEN', open], ['PREV', i ? num - 1 : lastProject], ['NEXT', i < PROJECTS.length - 1 ? num + 1 : firstProject], ['LIST', 102]],
      enter: open,
      draw(p) {
        p.bar(1, B);
        p.text(1, 1, 'PROJECT', Y, B);
        p.text(31, 1, `${String(i + 1).padStart(2)}/${String(PROJECTS.length).padEnd(2)}`, W, B);
        let y = 3;
        for (const n of names) { bigC(p, y, n.slice(0, 13), [Y, Y]); y += 3; }
        p.bar(y, M);
        p.text(2, y, pr.lang, W, M);
        p.text(34, y, String(pr.year), W, M);
        y += 2;
        body.forEach((l, j) => p.text(2, y + j, l, W));
        const uy = 19;
        urls.forEach((l, j) => p.text(2, uy + j, l, Cy));
        p.hot(0, uy, PW, urls.length, open);
        p.text(2, 21, ' OPEN THE PAGE \u25b6 ', K, G);
        p.hot(2, 21, 18, 1, open);
      },
    });
  });

  // ---- 150 contact ----
  const colours = [G, M, Y];
  add(150, {
    title: 'CONTACT',
    links: [...ME.links.slice(0, 3).map((l) => [l.label.toUpperCase(), () => openURL(l.url)]), INDEX],
    items: ME.links.map((l) => () => openURL(l.url)),
    draw(p, st) {
      banner(p, 'CONTACT', B, Y);
      ME.links.forEach((l, i) => {
        const y = 4 + i * 5, on = st.cursor === i;
        p.bar(y, on ? B : K);
        p.text(2, y, l.label.toUpperCase(), colours[i % 3], on ? B : K);
        const lines = wrap(l.text, 36);
        lines.forEach((t, j) => p.text(2, y + 2 + j, t, on ? Y : W));
        p.hot(0, y, PW, 3, this.items[i]);
      });
      // an envelope on its way
      wipe();
      const x = 30 + Math.round(Math.sin(st.t * 1.3) * 26), bob = Math.round(Math.sin(st.t * 5));
      rect(x, 1 + bob, 20, 9, W); line(x, 1 + bob, x + 10, 6 + bob, R); line(x + 19, 1 + bob, x + 10, 6 + bob, R);
      p.blit(0, 18, PW, 4);
    },
  });

  // ---- 200 message board ----
  const boards = [[]];
  let used = 0;
  const FORUM = board.tuples().slice(0, 40);
  FORUM.forEach(([user, time, text], i) => {
    const lines = wrap(clean(font, text), 37);
    if (used + lines.length + 2 > 17 && boards[boards.length - 1].length) { boards.push([]); used = 0; }
    boards[boards.length - 1].push({ user: clean(font, user), time, lines, num: FORUM.length - i });
    used += lines.length + 2;
  });
  add(200, {
    title: 'MESSAGE BOARD',
    subs: boards.length,
    secs: 12,
    links: [['WHO', 101], ['QUIZ', 300], ['TV GUIDE', 400], INDEX],
    draw(p, st) {
      banner(p, 'MESSAGES', W, B);
      let y = 4;
      for (const m of boards[st.sub]) {
        p.text(0, y, `${String(m.num).padStart(2, '0')} ${m.user}`, Y);
        p.text(PW - m.time.length, y, m.time, G);
        m.lines.forEach((l, j) => p.text(3, y + 1 + j, l, m.num % 2 ? W : Cy));
        y += m.lines.length + 2;
      }
    },
  });

  // ---- 300 quiz ----
  const questions = QUIZ.map(([q, a, ok, why]) => ({ q: wrap(q, 36), a, ok, why: wrap(why, 36) }));
  add(300, {
    title: 'QUIZ',
    subs: questions.length,
    secs: 15,
    reveals: true,
    links: [['RIDDLES', 310], ['GALLERY', 500], ['MESSAGES', 200], INDEX],
    picks: [0, 1, 2].map((i) => (st) => () => st.pick(i)),
    draw(p, st) {
      const q = questions[st.sub];
      banner(p, 'QUIZ', W, M);
      p.text(2, 4, `QUESTION ${st.sub + 1}`, G);
      q.q.forEach((l, i) => p.text(2, 6 + i, l, Y));
      q.a.forEach((a, i) => {
        const y = 10 + i * 3;
        const right = st.revealed && i === q.ok, wrong = st.revealed && st.picked === i && i !== q.ok;
        const bg = right ? G : wrong ? R : K;
        p.bar(y, bg);
        p.text(2, y, ` ${'ABC'[i]} `, K, [R, Y, Cy][i]);
        p.text(7, y, a, right || wrong ? K : W, bg);
        if (right) p.text(32, y, 'RIGHT', K, bg);
        if (wrong) p.text(34, y, 'NO', K, bg);
        p.hot(0, y - 1, PW, 3, this.picks[i](st));
      });
      if (st.revealed) q.why.forEach((l, i) => p.text(2, 19 + i, l, Cy));
      else if (st.t % 1 < 0.6) p.center(20, 'PRESS REVEAL', W);
    },
  });

  // ---- 310 riddles ----
  const riddles = RIDDLES.map(([q, a]) => ({ q: wrap(q, 34), a: wrap(a, 34) }));
  add(310, {
    title: 'RIDDLES',
    subs: riddles.length,
    secs: 12,
    reveals: true,
    links: [['QUIZ', 300], ['GALLERY', 500], ['CLOCK', 600], INDEX],
    draw(p, st) {
      const r = riddles[st.sub];
      banner(p, 'RIDDLES', B, Y);
      r.q.forEach((l, i) => p.center(5 + i, l, W));
      // a large question mark that becomes a laughing face
      wipe();
      if (st.revealed) {
        disc(20, 11, 14, 11, Y); rect(14, 6, 3, 3, K); rect(24, 6, 3, 3, K);
        disc(20, 14, 7, 5 + Math.round(Math.abs(Math.sin(st.t * 7))), K); rect(12, 8, 17, 6, Y);
        p.blit(10, 9, 20, 8);
        r.a.forEach((l, i) => p.center(18 + i, l, G));
      } else {
        const bob = Math.round(Math.sin(st.t * 3));
        const g = glyphs['?'];
        for (let j = 0; j < 6; j++) for (let i = 0; i < 5; i++) if (g[j][i] === '#') rect(10 + i * 4, 1 + bob + j * 4, 4, 4, [Cy, M, G][Math.floor(st.t * 2) % 3]);
        p.blit(10, 9, 20, 9);
        p.center(20, 'PRESS REVEAL', st.t % 1 < 0.6 ? R : Y);
      }
    },
  });

  // ---- 400 TV guide ----
  const channels = SCENES.map((sc, i) => ({ n: i + 2, title: sc.title }));
  const perPage = 15;
  add(400, {
    title: 'TV GUIDE',
    subs: Math.max(1, Math.ceil(channels.length / perPage)),
    links: [['GALLERY', 500], ['SUBTITLES', 888], ['CLOCK', 600], INDEX],
    items: channels.map((c) => () => { sys.channel = c.n - 1; sys.tune(+1); }),
    draw(p, st) {
      banner(p, 'TV GUIDE', Y, B);
      p.text(2, 4, 'CH', G); p.text(7, 4, 'CHANNEL', G);
      for (let j = 0; j < perPage; j++) {
        const i = st.sub * perPage + j, c = channels[i];
        if (!c) break;
        const y = 5 + j, on = st.cursor === i, bg = on ? B : K;
        p.bar(y, bg);
        p.text(2, y, String(c.n).padStart(2), Cy, bg);
        p.text(7, y, c.title, on ? Y : W, bg);
        p.text(35, y, '\u25b6', on ? Y : G, bg);
        p.hot(0, y, PW, 1, this.items[i]);
      }
      p.center(21, sys.coarse ? 'TAP A CHANNEL TO WATCH' : '\u25c4\u25ba SELECT   ENTER WATCH', G);
    },
  });

  // ---- 500 gallery ----
  add(500, {
    title: 'GALLERY',
    subs: ART.length,
    links: [['CLOCK', 600], ['QUIZ', 300], ['TV GUIDE', 400], INDEX],
    draw(p, st) {
      const [name, art] = ART[st.sub];
      wipe(); art(st.t);
      p.blit(0, 2, PW, 17);
      const hues = [R, Y, G, Cy, B, M];
      const hue = hues[Math.floor(st.t * 2.5) % 6];
      p.bar(1, hue);
      p.center(1, 'M O S A I C   G A L L E R Y', K, hue);
      bigC(p, 20, name, [W, hue]);
    },
  });

  // ---- 600 clock ----
  add(600, {
    title: 'CLOCK',
    links: [['TV GUIDE', 400], ['SUBTITLES', 888], ['GALLERY', 500], INDEX],
    draw(p, st) {
      const d = st.date;
      const hm = `${String(d.getHours()).padStart(2, '0')}${d.getSeconds() % 2 ? ' ' : ':'}${String(d.getMinutes()).padStart(2, '0')}`;
      const roll = Math.floor(st.t * 4);
      const hues = [Y, Y, G, G, Cy, Cy, B, B];
      p.bar(1, B);
      p.center(1, 'LOCAL TIME', Y, B);
      stretched(p, font8, 0, 4, hm, 2, 3, (row) => hues[(row + roll) % 8]);
      stretched(p, font8, 12, 13, String(d.getSeconds()).padStart(2, '0'), 2, 1.5, () => W);
      for (let x = 0; x < PW; x++) p.put(x, 18, x < Math.round((d.getSeconds() + d.getMilliseconds() / 1000) / 60 * PW) ? SEXTANTS[63] : SEXTANTS[12], R);
      p.center(20, d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase(), Cy);
    },
  });

  // ---- 888 subtitles ----
  const lines = SUBS.map(([who, text]) => ({ who, text: wrap(text, 30) }));
  add(888, {
    title: 'SUBTITLES',
    links: [['QUIZ', 300], ['TV GUIDE', 400], ['CLOCK', 600], INDEX],
    draw(p, st) {
      const step = Math.floor(st.since / 2.8) % lines.length, l = lines[step];
      const talk = l.who && (st.since % 2.8) < 1.4 && st.t % 0.3 < 0.15;
      wipe();
      // the television on the left, the computer on the right, facing each other
      line(12, 8, 6, 0, W); line(20, 8, 28, 0, W);
      rect(3, 8, 28, 22, R); rect(6, 11, 22, 16, B);
      rect(11, 15, 3, 3, W); rect(21, 15, 3, 3, W);
      rect(13, 22, 10, l.who === 'TV' && talk ? 4 : 1, W);
      rect(48, 6, 28, 20, W); rect(51, 9, 22, 14, K);
      rect(56, 13, 3, 3, G); rect(66, 13, 3, 3, G);
      rect(58, 19, 9, l.who === 'PC' && talk ? 3 : 1, G);
      rect(58, 26, 8, 3, W); rect(46, 29, 32, 4, Cy);
      rect(0, 33, 80, 2, M);
      p.blit(0, 1, PW, 12);
      if (!l.who) p.center(19, ` ${l.text[0]} `, W);
      else {
        const fg = l.who === 'TV' ? Y : Cy;
        l.text.forEach((t, i) => {
          const s = ` ${t} `;
          p.text(l.who === 'TV' ? 1 : PW - 1 - s.length, 18 + i * 2, s, fg);
        });
      }
    },
  });

  // ---- 999 colophon ----
  add(999, {
    title: 'COLOPHON',
    links: [['WHO', 101], ['CONTACT', 150], ['GALLERY', 500], INDEX],
    draw(p, st) {
      banner(p, 'COLOPHON', W, R);
      p.text(2, 5, 'TYPE', G); p.text(9, 5, 'Unscii, by Viznut', W);
      p.text(9, 6, 'public domain', W);
      p.text(2, 9, 'THE 64 MOSAICS', G);
      const lit = Math.floor(st.t * 10) % 64;
      for (let i = 0; i < 64; i++) {
        p.put(4 + (i % 16) * 2, 11 + Math.floor(i / 16) * 2, SEXTANTS[i], i === lit ? K : [Cy, Y, G, M][Math.floor(i / 16)], i === lit ? W : K);
      }
      stretched(p, font8, 12, 19, 'END', 1, 1, () => [R, Y, G][Math.floor(st.t * 3) % 3]);
    },
  });

  return pages;
}

export function notFound(p, st, num) {
  p.bar(1, R, 2);
  bigC(p, 1, 'SORRY', W, R);
  wipe();
  const g = [...String(num)];
  g.forEach((ch, k) => {
    const rows = glyphs[ch];
    for (let j = 0; j < 6; j++) for (let i = 0; i < 5; i++) if (rows[j][i] === '#') rect(4 + k * 26 + i * 4, j * 3, 4, 3, st.t % 0.8 < 0.55 ? Y : R);
  });
  p.blit(0, 6, PW, 6);
  p.center(14, `PAGE ${num} NOT FOUND`, W);
  p.center(16, 'THE INDEX IS ON PAGE 100', Cy);
  wipe();
  for (let x = 0; x < 80; x++) {
    const n = Math.sin(x * 12.9898 + Math.floor(st.t * 14) * 4.1) * 43758.5453;
    const h = Math.floor((n - Math.floor(n)) * 6);
    rect(x, 6 - h, 1, h, x % 14 < 7 ? G : Cy);
  }
  p.blit(0, 19, PW, 2);
}
