// Inside the PC-1: a text adventure played from within the old computer.
// The rules and the words are in adventure-world.js; this file is the screen, the pictures and the input.
import { C, rgb, grey, wrap, bigText } from '../screen.js';
import { chrome } from '../ui.js';
import { ROOMS, THINGS, MAX_SCORE, newGame, run, look, lit, exits, nameOf, carried, present } from './adventure-world.js';

export { WALKTHROUGH } from './adventure-world.js';

const STORE = 'pc1.adventure';
const AW = 32, AH = 8;                 // size of a room picture
const KIND = { '': C.BGREEN, room: C.BWHITE, obj: C.BCYAN, score: C.BYELLOW, meta: C.GREEN, quote: rgb(5, 4, 2), echo: C.WHITE };
// you, as the character generator sees you: 8x16
const YOU = ['..####..', '.######.', '.#.##.#.', '.######.', '.##..##.', '..####..', '...##...', '.######.', '########', '#.####.#', '#.####.#', '..####..', '..#..#..', '..#..#..', '.##..##.', '.##..##.'];

function readStore() {
  try { const d = JSON.parse(localStorage.getItem(STORE)); return d && typeof d === 'object' ? d : {}; } catch { return {}; }
}
function writeStore(patch) {
  try { localStorage.setItem(STORE, JSON.stringify({ ...readStore(), ...patch })); return true; } catch { return false; }
}
const valid = (s) => !!(s && s.v === 1 && ROOMS[s.room] && s.at && s.f && s.done && !s.over);

// ---------- pictures ----------
// strings drawn with blanks left alone
function ink(a, x, y, lines, fg) {
  for (let j = 0; j < lines.length; j++) { const l = lines[j]; for (let i = 0; i < l.length; i++) if (l[i] !== ' ') a.put(x + i, y + j, l[i], fg); }
}
const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
const SPIN = ['|', '/', '-', '\\'];

const ART = {
  glass(a, t, s, fx) {
    ink(a, 0, 0, ['╭──────────────────────────────╮', '│', '│', '│', '│', '│', '│', '╰──────────────────────────────╯'], C.GREEN);
    ink(a, 31, 1, ['│', '│', '│', '│', '│', '│'], C.GREEN);
    // the room outside, out of focus
    ink(a, 3, 1, [' ▄███▄', '▀▀▀█▀▀▀', '   █', '  ▄█▄'], grey(7));
    ink(a, 22, 2, ['█', '█▄▄▄▄', '█   █', '█   █'], grey(6));
    ink(a, 14, 3, ['▗▄▖', '▝▀▘'], grey(8));
    a.put(5, 2, '░', rgb(3, 3, 1)); a.put(6, 2, '░', rgb(3, 3, 1));
    ink(a, 3, 1, [' ╱', '╱'], grey(12));
    a.text(1, 6, '▁'.repeat(30), rgb(0, 2, 0));
    ink(a, 10, 5, ['o', 'Λ'], C.BWHITE);
    // the cursor blinks, or answers: once for yes, twice for no
    let on = (t * 1.6) % 1 < 0.6;
    const age = t - (fx.blinkAt ?? -9);
    if (age < 2) on = fx.blinks === 3 ? Math.floor(age * 14) % 2 === 0 : (age % 0.6) < 0.35 && age < fx.blinks * 0.6;
    if (on) a.put(17, 6, '█', C.BGREEN);
  },
  cathedral(a, t) {
    ink(a, 0, 0, ['        _.-""""""""""""-._', '    .-"                      "-.', '  .\'                            \'.', ' /', '|', '|', '|', '|'], C.GREEN);
    ink(a, 31, 3, ['\\', ' ', ' ', ' ', ' '], C.GREEN);
    ink(a, 31, 4, ['|', '|', '|', '|'], C.GREEN);
    // the raster: a bright head, lines cooling behind it
    const rows = 5, p = (t * 3.2) % rows, line = Math.floor(p), x = Math.floor((p - line) * 28);
    for (let j = 0; j < rows; j++) {
      const age = (p - j + rows) % rows;
      for (let i = 0; i < 28; i++) {
        const done = j < line || (j === line && i <= x), a2 = done ? age : age + rows;
        if (j === line && i === x) a.put(2 + i, 3 + j, '█', C.BWHITE);
        else if (j === line && i < x && x - i < 7) a.put(2 + i, 3 + j, '▓▓▒▒░░'[x - i - 1], C.BGREEN);
        else if (a2 < 2.2 && (i * 7 + j * 3) % 5 < 2) a.put(2 + i, 3 + j, a2 < 1 ? '▒' : '░', a2 < 1 ? rgb(1, 4, 1) : rgb(0, 2, 0));
      }
    }
    if (x > 2) a.put(2 + x, 2, '▼', C.BWHITE);
  },
  gun(a, t) {
    ink(a, 1, 1, ['┌────┐', '│▓▓▓▓╞══╗', '│▓▓▓▓│  ╠═▷', '│▓▓▓▓╞══╝', '└────┘'], C.WHITE);
    const heat = [rgb(3, 1, 0), rgb(4, 2, 0), rgb(5, 3, 0)];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) a.put(2 + i, 2 + j, '▓', heat[(hash(i + j * 9 + Math.floor(t * 7)) * 3) | 0]);
    for (let k = 0; k < 7; k++) {
      const x = (t * 18 + k * 3.1) % 19;
      a.put(13 + x, 3, x > 12 ? '═' : '-', x > 6 ? C.BGREEN : C.GREEN);
    }
    ink(a, 24, 5, ['┌──────┐', '│  ●   │', '└──────┘'], C.GREY);
    a.put(27, 6, '●', (t % 1.2) < 0.6 ? C.BRED : C.RED);
    a.text(24, 4, 'DEGAUSS', C.BRED);
    ink(a, 0, 6, ['══════════════════════'], C.GREEN);
  },
  board(a, t) {
    const road = rgb(2, 1, 0);
    ink(a, 0, 0, ['──────┐        ┌────────────────', '      └────────┘', '', '────────┬───────────┬───────────', '        │           │', '        │           │', '────────┘           └───┐', '                        └───────'], road);
    for (const [x, y, w, label] of [[3, 2, 9, '6502'], [16, 1, 8, 'SID'], [22, 5, 9, 'ULA']]) {
      a.text(x, y - 1, '╷'.repeat(w), C.WHITE); a.fill(x, y, w, 1, ' ', C.BWHITE, grey(3)); a.text(x + 1, y, label.replace('6502', 'CPU'), C.BWHITE, grey(3)); a.text(x, y + 1, '╵'.repeat(w), C.WHITE);
    }
    for (let k = 0; k < 3; k++) {
      const x = Math.floor((t * (9 + k * 4) + k * 11) % 32);
      a.put(x, 3, '•', C.BYELLOW);
      if (k < 2) a.put(8 + k * 12, 3 + Math.floor((t * 4 + k) % 4), '•', C.BYELLOW);
    }
  },
  keys(a, t, s) {
    const names = ['ESC', 'Q', 'W', 'E', 'R'], beat = Math.floor(t * 2.3);
    for (let k = 0; k < 5; k++) {
      const x = 1 + k * 6, down = k > 0 && Math.floor(hash(beat) * 5) === k && (t * 2.3) % 1 < 0.45;
      const off = k === 0 && s.f.cap;
      const top = down ? 3 : 1;
      if (!off) {
        const lean = k === 0 ? 1 : 0;
        a.text(x + lean, top - lean, '▄▄▄▄', C.GREY);
        a.fill(x, top + 1 - lean, 4, 1, ' ', C.BLACK, lean ? C.WHITE : C.GREY);
        a.text(x, top + 1 - lean, (names[k].length === 1 ? ' ' + names[k] : names[k]).padEnd(4), C.BLACK, lean ? C.BYELLOW : C.GREY);
      }
      if (k > 0 || !s.f.cap || s.at.spring === 'keys') for (let y = top + 2; y < 7; y++) a.text(x, y, down ? '≡≡≡≡' : y % 2 ? ' ╲╱ ' : ' ╱╲ ', k === 0 && s.f.cap ? C.BYELLOW : C.WHITE);
      a.text(x, 7, '▀▀▀▀', rgb(0, 2, 0));
    }
  },
  spacebar(a, t, s) {
    a.text(0, 0, '█'.repeat(32), C.GREY); a.text(0, 1, '▀'.repeat(32), C.GREY);
    a.text(12, 0, ' SPACE ', C.BLACK, C.GREY);
    ink(a, 2, 2, ['╿', '│', '╽'], C.WHITE); ink(a, 29, 2, ['╿', '│', '╽'], C.WHITE);
    if (s.at.crumb === 'spacebar') ink(a, 19, 4, [' ▄▟█▄', '▐█▓██▙', ' ▀▀▜▀'], rgb(4, 3, 1));
    ink(a, 6, 4, ['  ~  ', ' ╭─╮', '╶╯ ╵'], grey(9));
    a.text(0, 7, '░▒░░░▒▒░░░░▒░░▒▒▒░░░░▒░░▒░░░▒▒░', grey(7));
    for (let k = 0; k < 6; k++) a.put((hash(k) * 30 + Math.sin(t * 0.6 + k) * 2 + 1) | 0, 2 + ((hash(k + 9) * 5 + t * 0.25) % 5 | 0), '·', grey(11));
  },
  rom(a, t, s) {
    const hues = [rgb(3, 1, 1), rgb(1, 2, 3), rgb(3, 3, 1), rgb(1, 3, 1), rgb(2, 1, 3)];
    for (let y = 0; y < 3; y++) {
      for (let x = 0; x < 32; x++) a.put(x, y * 2, x % 11 === 10 ? '│' : '▌▐█▊'[(hash(x + y * 40) * 4) | 0], x % 11 === 10 ? C.GREY : hues[(hash(x * 3 + y) * 5) | 0]);
      a.text(0, y * 2 + 1, '▔'.repeat(32), rgb(2, 1, 0));
    }
    a.fill(10, 4, 12, 4, ' ');
    const flap = s.f.moth ? (t * 1.3) % 1 < 0.5 : (t * 3) % 1 < 0.5;
    ink(a, 11, 4, flap ? ['▗▄ \\ / ▄▖', '▝██▙●▟██▘', '  ▝▘█▝▘'] : ['   \\ /', ' ▗▟▙●▟▙▖', '  ▝▘█▝▘'], grey(17));
    a.text(12, 7, s.f.moth ? '◯ FFFC' : '═FFFC═', s.f.moth ? C.BYELLOW : C.GREY);
  },
  stacks(a, t) {
    for (const x of [0, 3, 26, 29]) for (let y = 0; y < 8; y++) a.text(x, y, y % 3 === 2 ? '▀▀▀' : '▌█▐', y % 3 === 2 ? rgb(2, 1, 0) : grey(6));
    ink(a, 8, 1, ['  _______ _______', ' /       V       \\', '/ ~~~~~  |  ~~~~~ \\', '\\ ~~~~   |   ~~~~ /', ' \\_______^_______/', '        ||', '      __||__'], C.WHITE);
    const n = Math.floor(t * 8) % 24;
    for (let i = 0; i < Math.min(n, 12); i++) a.put(11 + (i % 5) + (i > 5 ? 8 : 0), i % 10 > 4 ? 4 : 3, '▪', C.BYELLOW);
    a.text(12, 0, 'READ ONLY', C.GREEN);
  },
  ram(a, t, s, fx) {
    const dipped = t - (fx.dipAt ?? -9) < 1.2;
    for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) {
      const x = 1 + i * 5 + (j % 2) * 1, y = j * 3 - 1;
      const n = hash(i + j * 7 + Math.floor(t * (s.f.wheel ? 0.3 : 1.7) + i * 0.3));
      const on = dipped ? false : s.f.wheel ? true : n > 0.35;
      ink(a, x, y, [' ▲ '], C.RED); ink(a, x, y + 1, ['███'], grey(8));
      a.put(x + 1, y + 1, on ? (n > 0.6 ? '1' : '0') : '?', on ? C.BYELLOW : C.GREY, 0);
    }
  },
  tower(a, t, s) {
    ink(a, 6, 0, ['     ▄▄▄▄▄▄▄▄', '   ▄▀        ▀▄', '  █            █', '  █            █', '  █            █', '   ▀▄        ▄▀', '     ▀▀▀▀▀▀▀▀'], s.f.wheel ? C.BGREEN : C.GREY);
    const ang = s.f.wheel ? t * 7 : 0.4;
    for (let k = 0; k < 4; k++) {
      const q = ang + k * Math.PI / 2;
      for (let r = 1; r <= 3; r++) a.put(Math.round(14.5 + Math.cos(q) * r * 1.7), Math.round(3 + Math.sin(q) * r * 0.75), '•', s.f.wheel ? C.BWHITE : C.WHITE);
    }
    a.text(14, 3, '◉', C.BYELLOW);
    ink(a, 25, 2, s.f.sprung ? ['╱╲', '╲╱', '╱╲', '▀▀'] : ['', '', '┊┊', '▀▀'], s.f.sprung ? C.BYELLOW : C.GREY);
    a.text(0, 7, '▔'.repeat(32), C.GREEN);
  },
  chargen(a, t, s, fx) {
    const age = t - (fx.stampAt ?? -9);
    const down = age < 1 ? 2 : (t % 3 < 0.25 ? 1 : 0);
    ink(a, 2, 0, ['▐███████▌', '    █'], C.GREY);
    ink(a, 2, 2 + down, ['  ▐███▌', ' ▀▀▀▀▀▀▀'], C.WHITE);
    ink(a, 1, 6, ['▄▄▄▄▄▄▄▄▄▄▄', '███████████'], C.GREY);
    if (s.at.tile === 'press') a.text(4, 5, '[▒▒▒]', C.BYELLOW);
    // a letter being born, dot by dot
    const ch = 'AQGPC&R@'.charCodeAt(Math.floor(t / 3) % 8), n = Math.floor((t % 3) * 36);
    a.text(17, 0, '┌────────┬───────┐', C.GREEN);
    for (let j = 0; j < 4; j++) {
      let row = '';
      for (let i = 0; i < 8; i++) { const top = j * 2 * 8 + i, bot = top + 8; row += fx.font8.pixel(ch, i, j * 2) && top < n ? (fx.font8.pixel(ch, i, j * 2 + 1) && bot < n ? '█' : '▀') : fx.font8.pixel(ch, i, j * 2 + 1) && bot < n ? '▄' : '·'; }
      a.text(17, 1 + j, '│' + row + '│', C.GREEN);
      a.text(18, 1 + j, row, C.BGREEN);
      a.put(33, 1 + j, ' ');
    }
    a.text(17, 5, '└────────┘', C.GREEN);
    ink(a, 27, 1, ['A B', 'C D', 'E F', 'G H'], rgb(0, 3, 0));
    a.fill(26, 0, 6, 1, ' ');
    a.text(17, 0, '┌────────┐', C.GREEN);
  },
  harbour(a, t, s) {
    ink(a, 9, 0, ['      │▶', '    ▁▁│▁▁▁', '    █ ▪ ▪ █', '▀████████████▀', '  ▀████████▀'], C.WHITE);
    a.text(13, 4, 'PARALLEL', C.BLACK, C.WHITE);
    if (s.f.ferry) a.text(22, 3, '▁▂▃', C.BYELLOW);
    else for (let k = 0; k < 3; k++) { const p = (t * 0.7 + k / 3) % 1; a.put(22 + p * 5, 2 - p * 2.5, p > 0.5 ? 'Z' : 'z', p > 0.8 ? C.GREEN : C.BCYAN); }
    for (let y = 5; y < 8; y++) for (let x = 0; x < 32; x++) {
      const w = Math.sin(x * 0.7 + y * 2 - t * (2.4 - (y - 5) * 0.4));
      if (w > 0.35) a.put(x, y, w > 0.8 ? '≈' : '~', y === 5 ? C.BBLUE : C.BLUE);
    }
    ink(a, 0, 3, ['┌─────┐', '│▂ ▂ ▇│', '└──┬──┘'], rgb(4, 3, 1));
    a.text(0, 6, '▀▀▀▀▀▀▀▀', C.GREY);
  },
  sound(a, t, s, fx) {
    const age = t - (fx.noteAt ?? -9);
    for (let k = 0; k < 3; k++) {
      const period = [12, 8, 4][k], shift = Math.floor(t * (8 + k * 3)), col = [C.BCYAN, C.BGREEN, C.BMAGENTA][k], y = k * 2;
      let prev = ((shift) % period) < period / 2;
      for (let x = 0; x < 19; x++) {
        const hi = ((x + shift) % period) < period / 2;
        if (hi !== prev) { a.put(x, y, hi ? '┌' : '┐', col); a.put(x, y + 1, hi ? '┘' : '└', col); } else a.put(x, y + (hi ? 0 : 1), '─', col);
        prev = hi;
      }
    }
    ink(a, 20, 0, ['        ▗▟▌', ' ▄▄▄▄▄▟███▌', ' ▀▀▀▀▀▜███▌', '        ▝▜▌'], rgb(5, 4, 1));
    const names = ['LOW', 'MID', 'HI'], ids = ['low', 'middle', 'high'];
    for (let k = 0; k < 3; k++) {
      const down = age < 0.35 && fx.note === ids[k], x = 20 + k * 4;
      a.text(x, down ? 6 : 5, names[k].padEnd(3), C.BLACK, down ? C.BWHITE : C.WHITE);
      a.text(x, down ? 7 : 6, '▀▀▀', down ? C.WHITE : C.GREY);
    }
    a.text(0, 7, 'SQUARE WAVES ONLY', C.GREEN);
  },
  speaker(a, t, s) {
    const amp = s.f.cable ? 1 : 0.15;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 24; x++) {
      const d = Math.hypot((x - 11.5) / 2, y - 3.5) + Math.sin(t * 9) * 0.25 * amp;
      if (d > 4.6) continue;
      if (d < 1.3) a.put(x, y, '▓', grey(9));
      else { const w = (d * 1.4 - t * (s.f.cable ? 2.5 : 0.2)) % 1; a.put(x, y, (w + 1) % 1 < 0.5 ? '░' : '·', rgb(3, 2, 1)); }
    }
    if (s.f.cable) ink(a, 24, 3, ['═══════●'], C.BYELLOW);
    else ink(a, 24, 3, ['○', '', '  ●━┓', '    ┗━━━'], C.BYELLOW);
    if (s.f.cable) for (let k = 0; k < 3; k++) a.put((t * 6 + k * 3) % 8 + 24, 1 + ((k * 2 + Math.floor(t * 3)) % 3) * 2, k % 2 ? '♪' : '♫', C.BGREEN);
  },
  cassette(a, t, s, fx) {
    const rew = t - (fx.rewAt ?? -9) < 1.6, playing = t - (fx.tapeAt ?? -9) < 7;
    const speed = rew ? -22 : playing ? 5 : 1.2;
    fx.reel = (fx.reel || 0) + speed * fx.dt;
    const f = ((Math.floor(fx.reel) % 4) + 4) % 4;
    ink(a, 0, 0, ['┌──────────────────────────────┐', '│', '│', '│', '│', '│', '└──────────────────────────────┘'], C.WHITE);
    ink(a, 31, 1, ['│', '│', '│', '│', '│'], C.WHITE);
    for (const x of [3, 21]) {
      ink(a, x, 1, [' ▄▀▀▀▀▄', '█      █', ' ▀▄▄▄▄▀'], s.f.tapeIn ? C.BYELLOW : C.GREY);
      const g = SPIN[f], h = SPIN[(f + 2) % 4];
      a.put(x + 3, 2, g, C.BWHITE); a.put(x + 4, 2, h, C.BWHITE); a.put(x + 2, 2, '·', C.WHITE); a.put(x + 5, 2, '·', C.WHITE);
    }
    if (s.f.tapeIn) a.text(11, 3, '──────────', rgb(3, 2, 0)); else a.text(12, 2, 'NO TAPE', C.GREEN);
    a.text(6, 5, ' ◀◀ REW ', rew ? C.BLACK : C.WHITE, rew ? C.BWHITE : grey(4));
    a.text(18, 5, ' ▶ PLAY ', playing ? C.BLACK : C.WHITE, playing ? C.BGREEN : grey(4));
    if (playing) for (let x = 0; x < 30; x++) a.put(1 + x, 7, '▁▂▃▄▅▆▇'[(hash(x + Math.floor(t * 12) * 37) * 7) | 0], C.BGREEN);
  },
  crystal(a, t, s) {
    const beat = (t * 2) % 1;
    const col = beat < 0.18 ? C.BWHITE : beat < 0.4 ? C.BCYAN : C.CYAN;
    ink(a, 11, 0, ['   ▄▄▄▄', ' ▄█▀  ▀█▄', ' █  ▟▙  █', ' █ ▐██▌ █', ' █  ▜▛  █', ' ▀▀▀▀▀▀▀▀', '   ┃  ┃'], col);
    const r = beat * 9;
    for (const d of [-1, 1]) { a.put(15.5 + d * (5.5 + r), 3, d < 0 ? '(' : ')', beat < 0.5 ? C.CYAN : grey(6)); }
    let line = '';
    for (let x = 0; x < 32; x++) line += (x + Math.floor(t * 12)) % 6 < 3 ? '▔' : '▁';
    a.text(0, 7, line, C.GREEN);
    if (s.at.tape === 'crystal') ink(a, 1, 3, ['┌──────┐', '│ ◘  ◘ │', '└──────┘'], C.BYELLOW);
  },
  psu(a, t, s) {
    ink(a, 1, 1, [' ▄▄▄▄▄▄▄▄', '▐▒║║║║║║▒▌', '▐▒║║║║║║▒▌', '▐▒║║║║║║▒▌', ' ▀▀▀▀▀▀▀▀'], rgb(3, 2, 0));
    ink(a, 13, 1, ['╭╮', '││', '╰╯'], C.BYELLOW);
    if (s.at.capacitor === 'psu') { ink(a, 19, 1, ['▗▄▄▄▖', '▐███▌', '▐███▌', '▝▀▀▀▘', ' │ │'], C.BBLUE); a.text(20, 2, '470', C.BWHITE, C.BBLUE); }
    else ink(a, 19, 5, [' ╵ ╵'], C.GREY);
    ink(a, 26, 1, ['  ▲', ' ╱!╲', '╱___╲'], C.BYELLOW);
    const k = Math.floor(t * 11);
    if (hash(k) > 0.45) for (let i = 0; i < 5; i++) a.put(12 + i + (hash(k + i) * 3 | 0), 5 + (hash(k * 3 + i) * 2 | 0), '╲╱*++'[(hash(k + i * 5) * 4) | 0], i % 2 ? C.BWHITE : C.BCYAN);
    a.text(0, 7, '▓▓▓▓ DANGER ▓▓▓▓▓▓▓▓ 230 V ▓▓▓▓', C.RED);
  },
  heatsink(a, t, s) {
    for (let x = 1; x < 31; x += 3) {
      const h = 3 + ((hash(x) * 3) | 0) + (x < 7 || x > 24 ? 1 : 0);
      for (let y = 8 - h; y < 8; y++) a.put(x, y, '█', y === 8 - h ? C.BWHITE : C.GREY);
    }
    for (let k = 0; k < 14; k++) {
      const y = 7 - ((t * (2 + hash(k) * 2) + hash(k + 3) * 8) % 8), x = 2 + ((k * 7) % 27) + Math.sin(t * 3 + k) * 0.8;
      if (x % 3 >= 1) a.put(x, y, y < 3 ? '·' : '~', y < 3 ? rgb(3, 1, 0) : rgb(5, 2, 0));
    }
    if (s.at.sleeve === 'heatsink') ink(a, 15, 2, ['╓╖', '║║', '╙╜'], C.BBLUE);
  },
  reset(a, t, s, fx) {
    ink(a, 1, 1, ['┌────────┐', '│', '│', '│', '│', '└────────┘'], s.f.seated ? C.BGREEN : C.GREY);
    ink(a, 10, 2, ['│', '│', '│', '│'], s.f.seated ? C.BGREEN : C.GREY);
    if (s.f.seated) for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) {
      const u = YOU[j * 4][i] === '#' || YOU[j * 4 + 1][i] === '#', d = YOU[j * 4 + 2][i] === '#' || YOU[j * 4 + 3][i] === '#';
      if (u || d) a.put(2 + i, 2 + j, u && d ? '█' : u ? '▀' : '▄', C.BGREEN);
    } else a.text(5, 3, '?', (t % 1) < 0.5 ? C.BWHITE : C.GREY);
    ink(a, 13, 1, ['╔════════╗', '║        ║', '╚════════╝'], C.GREEN);
    a.text(15, 2, s.vec ? `${s.vec[0]} ${s.vec[1]}` : '-- --', s.f.vector ? C.BGREEN : C.WHITE);
    if ((t % 0.9) < 0.5) a.put(20, 2, '█', C.BGREEN);
    a.text(13, 5, s.f.charged ? '═╡╪╡═╡╪╡═' : ' ╡ ╞  ╡ ╞ ', s.f.charged ? C.BYELLOW : C.GREY);
    if (s.f.charged) a.put(14 + ((t * 14) % 8), 4, '+', C.BWHITE);
    const ready = s.f.seated && s.f.vector && s.f.charged;
    ink(a, 24, 2, ['▗▄▄▄▖', '▐███▌', '▝▀▀▀▘'], ready && (t % 0.6) < 0.3 ? C.BYELLOW : C.BRED);
    a.text(24, 5, 'RESET', C.BWHITE);
    a.text(0, 7, '$FFFC', C.GREEN); a.text(6, 7, '▔'.repeat(26), C.GREEN);
  },
};

// ---------- the app ----------
export default {
  id: 'adventure', title: 'ADVENTURE', keyboard: true,

  enter(sys) {
    this.sys = sys;
    this.log = []; this.lines = []; this.wrapW = 0; this.typed = 0; this.total = 0;
    this.input = ''; this.cur = 0; this.hi = -1; this.scroll = 0; this.textH = 10;
    this.hist = this.hist || [];
    this.menu = null; this.ending = null; this.endAt = null; this.drag = null; this.keyboard = false; this.inputY = -1;
    this.fx = { reel: 0, dt: 0, font8: sys.font8 };
    const saved = readStore().auto;
    const fresh = !valid(saved);
    this.s = fresh ? newGame() : saved;
    this.s.ask = null;
    if (fresh) this.intro(); else this.print('(You are where you left off. RESTART begins again.)', 'meta');
    const out = [];
    look(this.s, out);
    for (const [t, k] of out) this.print(t, k);
    // the start of the story reads from the top
    this.wantTop = 0;
  },
  leave() { this.keyboard = true; },
  intro() {
    this.print('THE INSIDE OF THE PC-1', 'room');
    this.print('There was a flash, a smell of dust, and the screen got very big. No: you got very small. You are inside the old computer, behind the glass. Find a way to boot yourself back out. (HELP lists the words.)');
    this.print('');
  },

  // ---------- text ----------
  print(t, kind = '') {
    this.log.push([t, kind]);
    if (this.log.length > 200) { this.log.splice(0, this.log.length - 200); this.wrapW = 0; }
    else if (this.wrapW) this.wrapOne(t, kind);
  },
  wrapOne(t, kind) {
    for (const l of wrap(t, this.wrapW)) { const chars = [...l]; this.lines.push({ t: l, chars, kind, at: this.total }); this.total += chars.length + 1; }
  },
  rewrap(w) {
    const done = this.typed >= this.total && this.total > 0;
    this.wrapW = w; this.lines = []; this.total = 0;
    for (const [t, k] of this.log) this.wrapOne(t, k);
    if (done) this.typed = this.total;
    this.scroll = 0;
  },
  complete() { this.typed = this.total; },
  get typing() { return this.typed < this.total; },

  // ---------- commands ----------
  submit(line) {
    const sys = this.sys;
    this.complete();
    this.menu = null; this.scroll = 0;
    const from = this.lines.length;
    this.print('');
    this.print('> ' + line, 'echo');
    this.complete();
    const c = run(this.s, line);
    for (const [t, k] of c.out) this.print(t, k);
    // a long answer is read from its first line
    this.wantTop = from + 1;
    for (const e of c.fx) this.effect(sys, e[0], e[1]);
    if (!this.s.over) writeStore({ auto: this.s });
  },
  effect(sys, kind, arg) {
    const a = sys.audio, fx = this.fx, t = sys.t;
    switch (kind) {
      case 'buzz': a.beep(82, 0.2, 0.12, 0, 'sawtooth'); break;
      case 'take': a.beep(660, 0.05, 0.1); a.beep(990, 0.07, 0.1, 0.06); break;
      case 'score': a.tune([[0, 0.12], [523, 0.08], [659, 0.08], [784, 0.08], [1047, 0.2]], 0.09); break;
      case 'note': fx.noteAt = t; fx.note = this.s.seq[this.s.seq.length - 1]; a.beep(arg, 0.35, 0.14); break;
      case 'blink': fx.blinkAt = t; fx.blinks = arg; for (let i = 0; i < arg; i++) a.beep(1200, 0.07, 0.06, i * 0.6); break;
      case 'degauss': sys.degauss(); break;
      case 'zap': sys.glitch(0.8, 0.5); a.tune([[1400, 0.03], [120, 0.04], [900, 0.03], [70, 0.2]], 0.14); break;
      case 'dip': fx.dipAt = t; sys.glitch(0.3, 0.4); a.tune([[220, 0.08], [110, 0.18]], 0.08); break;
      case 'boing': a.tune([[200, 0.04], [320, 0.04], [260, 0.04], [480, 0.04], [390, 0.08]], 0.09); break;
      case 'stamp': fx.stampAt = t; a.beep(60, 0.3, 0.25); a.beep(1400, 0.04, 0.1, 0.02); break;
      case 'spin': a.tune([[131, 0.07], [196, 0.07], [262, 0.07], [392, 0.07], [523, 0.07], [784, 0.14]], 0.08); break;
      case 'ferry': a.tune([[0, 0.5], [98, 0.4], [0, 0.1], [98, 0.6]], 0.14); break;
      case 'rewind': fx.rewAt = t; for (let i = 0; i < 14; i++) a.beep(500 + i * 120, 0.05, 0.05, i * 0.09); break;
      case 'tape': fx.tapeAt = t; for (let i = 0; i < 44; i++) a.beep(220 + hash(i) * 500, 0.07, 0.05, 0.2 + i * 0.13, 'triangle'); break;
      case 'save': this.print(writeStore({ slot: this.s }) ? 'Saved. RESTORE brings you back here.' : 'This browser will not keep a saved game.', 'meta'); break;
      case 'restore': {
        const slot = readStore().slot;
        if (!valid(slot)) { this.print('There is no saved game.', 'meta'); break; }
        this.s = structuredClone(slot); this.s.ask = null;
        this.print('Restored.', 'meta');
        const out = []; look(this.s, out); for (const [tx, k] of out) this.print(tx, k);
        break;
      }
      case 'restart': {
        this.s = newGame(); this.log = []; this.wrapW = 0; this.lines = []; this.total = 0; this.typed = 0;
        this.intro();
        const out = []; look(this.s, out); for (const [tx, k] of out) this.print(tx, k);
        this.wantTop = 0;
        break;
      }
      case 'quit': sys.go('home'); break;
      case 'end': writeStore({ auto: null }); this.endAt = t; break;
      default: break;
    }
  },

  // ---------- input ----------
  key(sys, e) {
    if (this.ending) {
      if (this.ending.t > 6.5 && !e.repeat) sys.go('home');
      else if (e.key === 'Escape') return false;
      else this.ending.t = Math.max(this.ending.t, 5);
      return true;
    }
    if (this.endAt !== null) {
      if (e.key === 'Escape') return false;
      if (this.typing) this.complete(); else this.endAt = -99;
      return true;
    }
    if (e.ctrl) {
      if (e.key === 'u' || e.key === 'c') { this.input = ''; this.cur = 0; }
      return true;
    }
    if (this.typing && e.key !== 'Escape') {
      this.complete();
      // Enter or space on an empty line only hurries the text
      if ((e.key === 'Enter' || e.key === ' ') && !this.input) return true;
    }
    const inp = [...this.input];
    switch (e.key) {
      case 'Enter': {
        const l = this.input.trim();
        this.input = ''; this.cur = 0; this.hi = -1;
        if (!l) { this.scroll = 0; break; }
        if (this.hist[this.hist.length - 1] !== l) this.hist.push(l);
        this.submit(l);
        break;
      }
      case 'Backspace': if (this.cur > 0) { inp.splice(--this.cur, 1); this.input = inp.join(''); } break;
      case 'Delete': inp.splice(this.cur, 1); this.input = inp.join(''); break;
      case 'ArrowLeft': this.cur = Math.max(0, this.cur - 1); break;
      case 'ArrowRight': this.cur = Math.min(inp.length, this.cur + 1); break;
      case 'Home': this.cur = 0; break;
      case 'End': this.cur = inp.length; break;
      case 'ArrowUp': if (this.hist.length) { this.hi = this.hi < 0 ? this.hist.length - 1 : Math.max(0, this.hi - 1); this.input = this.hist[this.hi]; this.cur = [...this.input].length; } break;
      case 'ArrowDown':
        if (this.hi >= 0) { this.hi++; if (this.hi >= this.hist.length) { this.hi = -1; this.input = ''; } else this.input = this.hist[this.hi]; this.cur = [...this.input].length; }
        break;
      case 'PageUp': this.move(this.textH - 1); break;
      case 'PageDown': this.move(-(this.textH - 1)); break;
      case 'F1': this.submit('hint'); break;
      case 'Escape':
        if (this.menu) this.menu = null;
        else if (this.input) { this.input = ''; this.cur = 0; }
        else return false;
        break;
      default:
        if (!e.char) return false;
        if (inp.length < 80) { inp.splice(this.cur++, 0, e.char); this.input = inp.join(''); this.scroll = 0; }
    }
    return true;
  },
  move(d) { this.scroll = Math.max(0, Math.min(Math.max(0, this.lines.length - this.textH), this.scroll + d)); },
  wheel(sys, dir) { this.move(-dir * 3); },
  pointer(sys, e) {
    if (e.type === 'down') {
      // the soft keyboard opens only when the input line is tapped
      this.keyboard = !this.ending && Math.abs(e.y - this.inputY) <= 1;
      if (this.ending) { if (this.ending.t > 6.5) sys.go('home'); else this.ending.t = Math.max(this.ending.t, 5); return; }
      if (this.endAt !== null) { if (this.typing) this.complete(); else this.endAt = -99; return; }
      if (this.typing) this.complete();
      this.drag = { y: e.fy, scroll: this.scroll };
    } else if (e.type === 'move' && this.drag && sys.ptr.down) {
      this.scroll = this.drag.scroll;
      this.move(Math.round(e.fy - this.drag.y));
    } else if (e.type === 'up') this.drag = null;
  },
  openKeyboard() {
    this.keyboard = true;
    document.getElementById('kbd')?.focus({ preventScroll: true });
  },

  // ---------- tappable words ----------
  words() {
    const s = this.s, out = [];
    const b = (label, fn, style) => out.push({ label, fn, style });
    const say = (label, cmd, style) => b(label, () => this.submit(cmd), style);
    const sub = (label, menu, style) => b(label, () => { this.menu = menu; }, style);
    const br = () => out.push(null);
    const dark = !lit(s);
    const here = dark ? [] : present(s).filter((k) => !(k === 'captain' && !s.f.ferry) && !(k === 'keycap' && s.f.cap));
    if (s.at.tile === 'press' && s.room === 'chargen') here.push('tile');
    const all = [...here, ...carried(s)];
    const label = (id) => nameOf(s, id).toUpperCase();
    if (s.ask) {
      if (s.ask.restart) { say('YES', 'yes'); say('NO', 'no'); }
      else for (const id of s.ask.options) say(label(id), nameOf(s, id).replace(' of ', ' '));
      return out;
    }
    let m = this.menu;
    if (m && m.id && !all.includes(m.id)) m = this.menu = null;
    if (!m) {
      for (const d of Object.keys(exits(s))) say(` ${d.toUpperCase()} `, d, 'dir');
      br();
      say('LOOK', 'look'); say('INV', 'i');
      if (here.some((k) => !THINGS[k].fixed && !THINGS[k].who)) sub('TAKE', { kind: 'take' });
      if (dark && s.at.phosphor === s.room) say('TAKE PHOSPHOR', 'take phosphor');
      if (all.length) sub('THINGS', { kind: 'things' });
      say('HINT', 'hint', 'soft');
      sub('MORE', { kind: 'more' }, 'soft');
      return out;
    }
    sub('< BACK', null, 'soft');
    if (m.kind === 'more') {
      say('WAIT', 'wait'); say('SCORE', 'score'); say('SAVE', 'save'); say('RESTORE', 'restore'); say('HELP', 'help'); say('RESTART', 'restart');
      b('KEYBOARD', () => { this.menu = null; this.openKeyboard(); });
    } else if (m.kind === 'take') {
      for (const k of here) if (!THINGS[k].fixed && !THINGS[k].who) say(label(k), 'take ' + nameOf(s, k).replace(' of ', ' '));
    } else if (m.kind === 'things') {
      for (const k of all) sub((s.at[k] === 'inv' ? '+' : '') + label(k), { kind: 'obj', id: k });
    } else if (m.kind === 'obj') {
      const id = m.id, o = THINGS[id], n = nameOf(s, id).replace(' of ', ' '), held = s.at[id] === 'inv';
      say('EXAMINE', 'x ' + n);
      for (const v of o.acts || []) {
        if (v === 'type') sub('TYPE', { kind: 'type', id });
        else if (v === 'use') continue;
        else say(v.toUpperCase(), v + ' ' + n);
      }
      if (id === 'cursor') sub('ASK ABOUT', { kind: 'ask', id });
      if (!held && !o.fixed && !o.who) say('TAKE', 'take ' + n);
      if (held) { say('DROP', 'drop ' + n); sub('USE ON', { kind: 'target', id }); if (here.some((k) => THINGS[k].who)) sub('GIVE TO', { kind: 'give', id }); }
      if (!held && id === 'tile') say('TAKE', 'take ' + n);
    } else if (m.kind === 'target' || m.kind === 'give') {
      const n = nameOf(s, m.id).replace(' of ', ' ');
      for (const k of all) if (k !== m.id && (m.kind === 'target' || THINGS[k].who)) {
        say(label(k), m.kind === 'give' ? `give ${n} to ${nameOf(s, k)}` : `use ${n} on ${nameOf(s, k).replace(' of ', ' ')}`);
      }
    } else if (m.kind === 'type') {
      if (s.f.low && s.f.high) { say('CE FA', 'type "CE FA"'); say('FA CE', 'type "FA CE"'); }
      b('KEYBOARD', () => { this.menu = null; this.input = 'type '; this.cur = 5; this.openKeyboard(); });
    } else if (m.kind === 'ask') {
      say('GETTING OUT', 'ask cursor about out');
      for (const k of carried(s)) say(label(k), 'ask cursor about ' + nameOf(s, k).replace(' of ', ' '));
      for (const k of ['moth', 'hatch', 'mayor', 'wheel']) say(k.toUpperCase(), 'ask cursor about ' + k);
    }
    return out;
  },
  // place the words in rows; null starts a new row
  pack(items, width) {
    const rows = [[]];
    let x = 0;
    for (const it of items) {
      if (!it) { if (x) { rows.push([]); x = 0; } continue; }
      const w = [...it.label].length + 2;
      if (x + w > width && x) { rows.push([]); x = 0; }
      rows[rows.length - 1].push({ ...it, x, w });
      x += w + 1;
    }
    return rows.filter((r) => r.length);
  },

  // ---------- drawing ----------
  frame(sys, dt) {
    this.sys = sys;
    const scr = sys.scr;
    scr.clear();
    if (this.endAt !== null && !this.ending && !this.typing && sys.t - this.endAt > 3.5) this.ending = { t: 0 };
    if (this.ending) { scr.cursor.on = false; this.drawEnding(sys, dt); return; }
    const s = this.s, wide = sys.cols >= 76;
    const v = chrome(sys, 'ADVENTURE', sys.coarse ? [] : [['↑', 'HISTORY', () => this.key(sys, { key: 'ArrowUp' })], ['PGUP', 'SCROLL', () => this.move(this.textH - 1)], ['F1', 'HINT', () => this.submit('hint')]]);
    this.fx.dt = dt;

    // status line, as in the old days
    v.fill(0, 0, v.cols, 1, ' ', C.BLACK, C.GREEN);
    const right = v.cols >= 60 ? `Score ${s.score}/${MAX_SCORE}   Moves ${s.moves} ` : `${s.score}/${MAX_SCORE} m${s.moves} `;
    // the set writes its own messages over the right end of this line
    const clear = sys.osd ? [...sys.osd.text].length + 2 : sys.audio.unlocked ? 0 : 6;
    const name = ROOMS[s.room].name.slice(0, Math.max(0, v.cols - right.length - clear - 2));
    v.text(1, 0, name, C.BLACK, C.GREEN);
    v.right(0, right, C.BLACK, C.GREEN, clear);

    // picture, when there is height for it
    const artH = v.rows >= 24 ? AH : 0;
    let y = 1;
    if (artH) {
      const ax = wide ? 2 : Math.floor((v.cols - AW) / 2);
      const a = v.view(ax, y, AW, AH);
      if (lit(s)) ART[s.room](a, sys.t, s, this.fx);
      else {
        for (let k = 0; k < 14; k++) if (hash(k + Math.floor(sys.t * 1.5 + k * 0.37) * 31) > 0.6) a.put(hash(k) * AW, hash(k + 50) * AH, '·', grey(5));
        a.center(3, 'it is dark', grey(9));
      }
      if (wide) this.drawSide(sys, v, y);
      y += AH;
      v.hline(0, y, v.cols, '─', rgb(0, 2, 0));
      let x = 2;
      if (s.at.phosphor === 'inv') { const t = s.glow > 0 ? ` LIGHT ${s.glow} ` : ' LIGHT OUT '; v.text(x, y, t, s.glow > 8 ? C.BGREEN : C.BYELLOW); x += t.length + 2; }
      if ((s.room === 'ram' || s.room === 'tower') && !s.f.wheel) v.text(x, y, ` POWER DIP IN ${s.dip} `, s.dip <= 1 && sys.t % 0.6 < 0.3 ? C.BWHITE : C.BRED);
      y++;
    }

    // words to tap: phones and narrow screens
    let rows = [], gap = 1;
    if (sys.coarse || sys.cols < 76) {
      rows = this.pack(this.words(), v.cols - 2);
      gap = v.rows >= 28 && rows.length <= 4 ? 2 : 1;
      const max = Math.max(2, Math.floor((v.rows - y - 7) / gap));
      if (rows.length > max) rows.length = max;
    }
    const barH = rows.length * gap;
    const inputY = v.rows - barH - 1;
    this.inputY = v.oy + inputY;

    // story
    const w = v.cols - 3;
    if (w !== this.wrapW) this.rewrap(w);
    const h = Math.max(1, inputY - y);
    this.textH = h;
    if (this.wantTop !== undefined) {
      this.scroll = 0;
      if (this.lines.length - this.wantTop > h) this.scroll = this.lines.length - h - this.wantTop;
      this.wantTop = undefined;
    }
    this.scroll = Math.max(0, Math.min(Math.max(0, this.lines.length - h), this.scroll));
    const end = this.lines.length - this.scroll, start = Math.max(0, end - h);
    // text above the window is already read
    if (start > 0 && this.lines[start] && this.typed < this.lines[start].at) this.typed = this.lines[start].at;
    this.typed = Math.min(this.total, this.typed + dt * Math.max(420, (this.total - this.typed) * 1.6));
    for (let i = start; i < end; i++) {
      const l = this.lines[i], n = Math.floor(this.typed - l.at), row = y + i - start;
      if (n < 0) break;
      const fg = KIND[l.kind] ?? C.BGREEN;
      if (n >= l.chars.length) v.text(1, row, l.t, fg);
      else { v.text(1, row, l.chars.slice(0, n).join(''), fg); v.put(1 + n, row, '█', C.BGREEN); }
    }
    if (this.scroll) {
      const tag = ` ${this.scroll} more: ${sys.coarse ? 'tap' : 'PGDN'} `;
      const hover = sys.hot(v.ox + v.cols - tag.length - 1, v.oy + inputY - 1, tag.length, 1, () => this.move(-(h - 1)));
      v.text(v.cols - tag.length - 1, inputY - 1, tag, C.BLACK, hover ? C.BWHITE : C.GREEN);
    }

    // the line you type on
    if (this.endAt !== null) {
      scr.cursor.on = false;
      if (!this.typing) v.text(1, inputY, '...', C.BWHITE);
    } else {
      const room = v.cols - 4, chars = [...this.input], from = Math.max(0, this.cur - room + 1);
      v.text(1, inputY, '>', C.BWHITE);
      v.text(3, inputY, chars.slice(from, from + room).join(''), C.BWHITE);
      if (!this.input && sys.coarse) v.text(4, inputY, 'tap to type', grey(8));
      scr.cursor.x = v.ox + 3 + this.cur - from; scr.cursor.y = v.oy + inputY; scr.cursor.on = !this.typing;
    }

    rows.forEach((row, r) => {
      const ry = inputY + 1 + r * gap;
      for (const it of row) {
        const x = 1 + it.x;
        const hover = sys.hot(v.ox + x, v.oy + ry, it.w, gap, () => { if (this.endAt === null) { this.complete(); this.keyboard = false; it.fn(); } });
        const bg = hover ? C.BWHITE : it.style === 'dir' ? C.BGREEN : it.style === 'soft' ? grey(8) : C.GREEN;
        v.text(x, ry, ` ${it.label} `, C.BLACK, bg);
      }
    });
  },
  // wide screens: what you carry, and the compass
  drawSide(sys, v, y) {
    const s = this.s, inv = carried(s);
    v.text(37, y, 'CARRYING', C.GREEN);
    if (!inv.length) v.text(37, y + 1, 'nothing', grey(9));
    inv.slice(0, 7).forEach((k, i) => {
      const name = nameOf(s, k).slice(0, 20);
      const hover = sys.hot(v.ox + 37, v.oy + y + 1 + i, name.length, 1, () => this.submit('x ' + nameOf(s, k).replace(' of ', ' ')));
      v.text(37, y + 1 + i, name, hover ? C.BWHITE : C.BCYAN);
    });
    const cx = Math.min(v.cols - 13, 64), e = exits(s);
    const way = (d, x, yy, label) => {
      const open = !!e[d];
      const hover = open && sys.hot(v.ox + x - 1, v.oy + yy, label.length + 2, 1, () => this.submit(d));
      v.text(x, yy, label, open ? (hover ? C.BLACK : C.BWHITE) : grey(5), hover ? C.BWHITE : 0);
    };
    const line = (d) => (e[d] ? C.BGREEN : grey(4));
    way('n', cx + 4, y + 1, 'N'); v.put(cx + 4, y + 2, '│', line('n'));
    way('w', cx, y + 3, 'W'); v.text(cx + 2, y + 3, '──', line('w'));
    v.put(cx + 4, y + 3, '┼', C.GREEN); v.text(cx + 5, y + 3, '──', line('e')); way('e', cx + 8, y + 3, 'E');
    v.put(cx + 4, y + 4, '│', line('s')); way('s', cx + 4, y + 5, 'S');
    way('u', cx + 11, y + 2, 'U'); way('d', cx + 11, y + 4, 'D');
  },
  drawEnding(sys, dt) {
    const s = sys.scr, W = s.cols, H = s.rows, e = this.ending, sound = sys.audio;
    const was = e.t;
    e.t += dt;
    const t = e.t, cross = (at) => was < at && t >= at;
    if (cross(0.05)) sound.tune([[131, 0.15], [165, 0.15], [196, 0.15], [262, 0.15], [330, 0.15], [392, 0.15], [523, 0.5]], 0.09);
    if (cross(2)) sys.degauss();
    if (cross(4.6)) { sys.glitch(1, 0.6); sound.tune([[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.5]], 0.11); }
    const cx = W >> 1;
    if (t < 2) {
      // the machine reads its vector
      const lines = ['RESET', 'FFFC: CE', 'FFFD: FA', 'JMP $FACE'];
      lines.forEach((l, i) => { if (t > i * 0.4) s.text(cx - 5, (H >> 1) - 3 + i * 2, l, i === 3 ? C.BWHITE : C.BGREEN); });
    } else if (t < 4.6) {
      // you, growing until the tube cannot hold you
      const k = 0.6 + Math.pow((t - 2) / 2.6, 3) * 9;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const d = Math.hypot(x - cx, (y - H / 2) * 2);
        const gx = Math.floor((x - cx) / k + 4), gy = Math.floor((y - H / 2) * 2 / k + 8);
        if (gx >= 0 && gx < 8 && gy >= 0 && gy < 16 && YOU[gy][gx] === '#') s.put(x, y, '█', t > 4.2 ? C.BWHITE : C.BGREEN);
        else if ((d - t * 30) % 9 < -7.5) s.put(x, y, '·', C.GREEN);
      }
    } else {
      for (let i = 0; i < 40; i++) {
        const x = (hash(i) * W) | 0, y = ((hash(i + 40) * H + t * (2 + hash(i + 80) * 6)) % H) | 0;
        s.put(x, y, i % 3 ? '·' : '+', [C.BGREEN, C.BCYAN, C.BYELLOW, C.BMAGENTA][i % 4]);
      }
      const top = Math.max(1, (H >> 1) - 9);
      s.center(top, 'YOU ARE', C.BWHITE);
      bigText(sys.font8, 'OUTSIDE').forEach((l, i) => s.center(top + 2 + i, l, C.BGREEN));
      // the glass, seen from the right side
      ink(s, cx - 9, top + 7, ['╭────────────────╮', '│                │', '│                │', '│                │', '╰──────┬──┬──────╯', '     ▀▀▀▀▀▀▀▀'], C.WHITE);
      if (t % 1 < 0.6) s.put(cx - 6, top + 9, '█', C.BGREEN);
      s.text(cx - 3, top + 9, 'goodbye', C.GREEN);
      s.center(top + 14, `Score ${this.s.score} of ${MAX_SCORE} in ${this.s.moves} moves`, C.BYELLOW);
      if (t > 6.5 && t % 1 < 0.7) s.center(Math.min(H - 2, top + 16), sys.coarse ? ' TAP TO CONTINUE ' : ' PRESS A KEY ', C.BLACK, C.GREEN);
    }
  },
};
