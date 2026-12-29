// Typing test. Every number on screen is measured from the visitor's own keystrokes.
import { C, grey, rgb, bigText } from '../screen.js';
import { chrome, button } from '../ui.js';
import { best, saveBest, Sparks } from '../games/common.js';

const DURATIONS = [15, 30, 60];
const KINDS = [['en', 'EN'], ['fr', 'FR'], ['fra', 'FR ÉÈ'], ['code', 'CODE'], ['name', 'NAME']];

const words = (s) => s.trim().split(/\s+/);
const EN = words(`
the be to of and in that have it for not on with he as you do at this but his by from they we say her she or an
will my one all would there their what so up out if about who get which go me when make can like time no just him
know take people into year your good some could them see other than then now look only come its over think also
back after use two how our work first well way even new want because any these give day most us is was are were
been has had did said made went came more very here where why much before right too mean old same tell boy follow
show around form three small set put end home read hand large spell add land must big high such act ask men change
light kind off need house picture try again animal point mother world near build self earth father head stand own
page should country found answer school grow study still learn plant cover food sun four between state keep eye
never last let thought city tree cross farm hard start might story saw far sea draw left late run while press close
night real life few north open seem together next white children begin got walk example ease paper group always
music those both mark often letter until mile river car feet care second book carry took science eat room friend
`);
const FR = words(`
le la les un une des de du et en dans qui que quoi pour par sur sous avec sans mais ou donc car ni ne pas plus
moins bien mal tout tous rien chose temps jour nuit matin soir heure minute an mois semaine homme femme enfant ami
monde pays ville maison porte table chaise livre page mot phrase main pied yeux bras corps coeur eau feu air terre
ciel soleil lune pluie vent neige mer lac route chemin pont jardin fleur arbre feuille chien chat oiseau poisson
cheval vache pain lait vin sel sucre fruit pomme poire bon beau grand petit long court haut bas neuf vieux jeune
rouge bleu vert noir blanc gris jaune faire dire aller voir savoir pouvoir vouloir venir prendre mettre parler
aimer donner trouver passer devoir croire demander rester tenir porter regarder suivre vivre entendre attendre
sortir entrer monter partir arriver manger boire dormir courir marcher jouer chanter lire compter ouvrir fermer
je tu il elle nous vous ils elles mon ton son notre votre leur ce cette ces aussi encore toujours jamais souvent
parfois ici maintenant demain hier avant depuis pendant comme quand comment pourquoi combien beaucoup peu trop
assez vite lentement ensemble seul autre chaque quelque plusieurs premier dernier nouveau raison moyen travail
argent train voiture avion bateau lettre image musique histoire couleur forme point ligne signe bruit silence
`);
const ACCENTED = words(`
été élève école étoile écran équipe énergie événement étage été étude écrire écouter échelle éclair église
très après près père mère frère rivière lumière première manière matière dernière arrière entière
même être fête tête fenêtre forêt rêve prêt arrêt bête crêpe guêpe pêche
à là déjà voilà où
ça garçon leçon façon reçu français façade glaçon
île dîner maître chaîne boîte fraîche
hôtel côté drôle pôle rôle tôt bientôt plutôt
sûr mûr goût août coûter
noël maïs
préféré répété numéro téléphone café marché idée année journée soirée entrée arrivée réponse météo désolé
`);
const CODE = [
  'int i = 0;', 'for (i = 0; i < n; i++) {', '}', 'return 0;', 'char *p = buf;', 'while (*p) p++;',
  'if (!ptr) return -1;', 'free(list);', 'node->next = head;', 'head = node;', 'size_t len = strlen(s);',
  'x ^= x << 13;', '#include <stdio.h>', '#define MAX 256', 'static int count;', 'int *a = malloc(n * sizeof *a);',
  'memset(buf, 0, sizeof buf);', 'struct node { int key; };', 'printf("%d\\n", sum);', 'switch (c) {',
  'case \'q\': break;', 'mask &= ~(1u << bit);', 'const char *name = argv[1];', 'do { n /= 10; } while (n);',
  'typedef unsigned char u8;', 'fclose(fp);', 'sum += tab[i][j];', '*dst++ = *src++;', 'else { break; }',
  'int main(void) {', 'if (a && (b || c)) d++;', 'p = &grid[y * w + x];',
];
const NAMES = [
  'plantincarrenard.com', 'PlantinCarrenard.com', 'plantin-carrenard', 'PLANTINCARRENARD.COM',
  'www.plantincarrenard.com', 'https://plantincarrenard.com/', 'Plantin Carrenard', 'carrenard.plantin',
  'plantincarrenard.com/#typist', 'P.l.a.n.t.i.n', 'C-a-r-r-e-n-a-r-d', 'plantin_carrenard',
];

const SHIFTED = { '!': '1', '@': '2', '#': '3', $: '4', '%': '5', '^': '6', '&': '7', '*': '8', '(': '9', ')': '0', _: '-', '+': '=', '{': '[', '}': ']', '|': '\\', ':': ';', '"': "'", '<': ',', '>': '.', '?': '/', '~': '`' };
const KEYROWS = ['`1234567890-=', 'qwertyuiop[]\\', "asdfghjkl;'", 'zxcvbnm,./'];
const BARS = ' ▁▂▃▄▅▆▇█';
const physical = (ch) => { if (!ch) return ''; const b = SHIFTED[ch] || ch.normalize('NFD')[0]; return b.toLowerCase(); };
const load = (k, list, d) => { try { const v = localStorage.getItem(k); const f = list.find((x) => String(x) === v); return f ?? d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, String(v)); } catch { /* private mode */ } };
const focusKbd = (sys, on) => { const k = document.getElementById('kbd'); if (!k) return; if (on && sys.coarse) k.focus({ preventScroll: true }); else if (!on) k.blur(); };

export default {
  title: 'TYPIST', keyboard: true,

  enter(sys) {
    this.duration = load('pc1.typist.time', DURATIONS, 30);
    this.kind = load('pc1.typist.kind', KINDS.map((k) => k[0]), 'en');
    this.sparks = new Sparks();
    this.flash = new Map();
    this.reset();
    // an empty field reports no backspace on some phone keyboards: keep one invisible character in it
    const k = document.getElementById('kbd');
    this.pad = () => { k.value = '\u200b'; };
    if (k && sys.coarse) { this.pad(); k.addEventListener('input', this.pad); k.addEventListener('focus', this.pad); }
  },
  leave() {
    const k = document.getElementById('kbd');
    if (k) { k.removeEventListener('input', this.pad); k.removeEventListener('focus', this.pad); k.value = ''; }
    this.state = 'ready';
  },
  reset() {
    this.state = 'ready';
    this.text = []; this.breaks = new Set(); this.lines = [0]; this.wrapAt = 0;
    this.typed = []; this.pos = 0; this.correct = 0;
    this.strokes = 0; this.good = 0; this.wrong = 0; this.streak = 0; this.bestStreak = 0; this.missed = new Map();
    this.stamps = []; this.samples = []; this.start = 0; this.elapsed = 0; this.doneAt = 0;
    this.scroll = 0; this.record = false; this.lastWord = 0;
    this.sparks.clear();
    this.extend();
  },
  extend() {
    const add = (s) => { if (this.text.length) this.text.push(' '); for (const c of s) this.text.push(c); };
    const pick = (a) => a[(Math.random() * a.length) | 0];
    let prev = '';
    for (let n = 0; n < 40; n++) {
      let w;
      do {
        if (this.kind === 'code') w = pick(CODE);
        else if (this.kind === 'name') w = Math.random() < 0.35 || !this.text.length ? NAMES[0] : pick(NAMES);
        else if (this.kind === 'fra') w = Math.random() < 0.5 ? pick(ACCENTED) : pick(FR);
        else w = pick(this.kind === 'fr' ? FR : EN);
      } while (w === prev && this.kind !== 'name');
      prev = w;
      add(w);
      if (this.kind === 'code') this.breaks.add(this.text.length); // index of the space that ends this line
    }
  },
  // line start indices; only the part not yet wrapped is computed
  wrap(width) {
    if (width !== this.width) { this.width = width; this.lines = [0]; this.wrapAt = -1; }
    if (this.wrapAt === this.text.length) return;
    const t = this.text;
    this.lines.length = Math.max(1, this.lines.length - 1);
    let start = this.lines[this.lines.length - 1];
    for (let i = start, space = -1; i < t.length; i++) {
      if (t[i] === ' ') {
        space = i;
        if (this.breaks.has(i)) { start = i + 1; this.lines.push(start); space = -1; continue; }
      }
      if (i - start >= width) {
        start = space >= start ? space + 1 : i;
        this.lines.push(start); space = -1; i = start - 1;
      }
    }
    this.wrapAt = t.length;
  },
  lineOf(i) { let l = this.lines.length - 1; while (l > 0 && this.lines[l] > i) l--; return l; },

  now() { return (performance.now() - this.start) / 1000; },
  rolling(T) {
    const win = Math.min(5, T);
    if (win <= 0) return 0;
    let n = 0;
    for (let i = this.stamps.length - 1; i >= 0 && this.stamps[i] > T - 5; i--) if (this.stamps[i] <= T) n++;
    return n / 5 / (win / 60);
  },
  wpm() { return this.elapsed >= 1 ? this.correct / 5 / (this.elapsed / 60) : null; },
  accuracy() { return this.strokes ? (this.good / this.strokes) * 100 : null; },

  type(sys, ch) {
    if (this.state === 'done') return;
    if (this.state === 'ready') { this.state = 'run'; this.start = performance.now(); }
    else if (this.now() >= this.duration) { this.finish(sys); return; }
    let want = this.text[this.pos];
    if (ch === '\n') { if (!this.breaks.has(this.pos)) return; ch = ' '; }
    const ok = ch === want;
    this.typed[this.pos] = { ch, ok };
    this.strokes++;
    this.flash.set(physical(ch), { t: sys.t, ok });
    if (ok) {
      this.good++; this.correct++; this.streak++; this.stamps.push(this.now());
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      if (want === ' ') this.wordDone();
      if (this.streak % 25 === 0) this.burst = 40;
    } else {
      this.wrong++; this.streak = 0;
      this.missed.set(want, (this.missed.get(want) || 0) + 1);
      if (!sys.calm) sys.glitch(0.15, 0.12);
    }
    this.pos++;
    if (this.text.length - this.pos < 200) this.extend();
  },
  wordDone() {
    for (let i = this.lastWord; i < this.pos; i++) if (!this.typed[i]?.ok) { this.lastWord = this.pos + 1; return; }
    this.burst = Math.max(this.burst || 0, 6);
    this.lastWord = this.pos + 1;
  },
  erase() {
    if (this.state !== 'run' || !this.pos) return;
    this.pos--;
    if (this.typed[this.pos]?.ok) { this.correct--; if (this.streak) this.streak--; }
    this.typed.length = this.pos;
  },
  finish(sys) {
    this.state = 'done'; this.elapsed = this.duration; this.doneAt = sys.t;
    const w = Math.round(this.wpm() || 0);
    this.previous = best('typist');
    this.record = w > 0 && saveBest('typist', w);
    focusKbd(sys, false);
    sys.audio.tune(this.record ? [[523, 0.09], [659, 0.09], [784, 0.09], [1047, 0.28]] : [[523, 0.1], [784, 0.1], [659, 0.22]]);
    this.burst = this.record ? 80 : 30;
  },
  restart(sys) { this.reset(); focusKbd(sys, true); },
  setDuration(sys, d) { this.duration = d; store('pc1.typist.time', d); this.restart(sys); },
  setKind(sys, k) { this.kind = k; store('pc1.typist.kind', k); this.restart(sys); },

  key(sys, e) {
    if (e.ctrl || e.alt) return false;
    if (e.key === 'Tab') { this.restart(sys); return true; }
    if (e.key === 'Backspace') { this.erase(); return true; }
    if (this.state !== 'run' && e.key.startsWith('Arrow')) {
      const d = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') this.setDuration(sys, DURATIONS[(DURATIONS.indexOf(this.duration) + d + 3) % 3]);
      else { const i = KINDS.findIndex((k) => k[0] === this.kind); this.setKind(sys, KINDS[(i + d + KINDS.length) % KINDS.length][0]); }
      return true;
    }
    if (e.key === 'Enter') {
      if (this.state === 'done') { if (sys.t - this.doneAt > 0.8) this.restart(sys); }
      else if (this.state === 'run') this.type(sys, '\n');
      return true;
    }
    const ch = e.char || (e.key.length === 1 ? e.key : '');
    if (!ch || ch === '\u200b') return false;
    if (ch === ' ' && this.state === 'ready') return true;
    this.type(sys, ch.normalize('NFC'));
    return true;
  },
  pointer() {}, // a tap on the glass opens the phone keyboard

  update(sys, dt, cols) {
    if (this.state === 'run') {
      this.elapsed = Math.min(this.duration, this.now());
      const step = this.duration / cols;
      if (cols !== this.sampleCols) { this.sampleCols = cols; this.samples.length = 0; }
      while ((this.samples.length + 1) * step <= this.elapsed + 1e-6) {
        const T = (this.samples.length + 1) * step;
        this.samples.push(T >= 1 ? this.rolling(T) : null);
      }
      if (this.elapsed >= this.duration) this.finish(sys);
    }
    this.sparks.step(dt);
  },

  frame(sys, dt) {
    const s = sys.scr, W = s.cols, H = s.rows, wide = W >= 80;
    s.clear();
    chrome(sys, 'TYPIST', [['TAB', 'RESTART', () => this.restart(sys)], ...(wide ? [['←→', 'TIME'], ['↑↓', 'TEXT']] : [])]);
    const graphW = wide ? 64 : W - 6, gx = wide ? 9 : 5;
    this.update(sys, dt, graphW);
    this.menu(sys, s, wide);
    if (this.state === 'done') this.result(sys, s, wide, gx, graphW);
    else this.play(sys, s, wide, gx, graphW, dt);
    this.sparks.draw(s, (q) => [q.x, q.y]);
  },
  menu(sys, s, wide) {
    const chip = (x, y, label, on, fn) => button(sys, x, y, label, fn, on ? C.BLACK : C.BGREEN, on ? C.BGREEN : rgb(0, 1, 0)) + 1;
    let x = wide ? 4 : 1;
    for (const d of DURATIONS) x = chip(x, 2, d + 's', d === this.duration, () => this.setDuration(sys, d));
    if (!wide) button(sys, s.cols - 10, 2, 'RESTART', () => this.restart(sys), C.BLACK, C.BYELLOW);
    let y = 2;
    if (wide) x += 4; else { x = 1; y = 4; }
    for (const [id, label] of KINDS) x = chip(x, y, label, id === this.kind, () => this.setKind(sys, id));
    if (wide) button(sys, s.cols - 13, 2, 'RESTART', () => this.restart(sys), C.BLACK, C.BYELLOW);
  },
  play(sys, s, wide, gx, graphW, dt) {
    const W = s.cols, H = s.rows;
    const width = wide ? 64 : W - 4, tx = (W - width) >> 1, top = wide ? 4 : 6;
    this.wrap(width);
    s.box(tx - 2, top, width + 4, 7, this.state === 'run' ? C.GREEN : grey(8), 0, 0);
    const line = this.lineOf(this.pos);
    this.scroll += (line - this.scroll) * Math.min(1, dt * 14);
    if (Math.abs(line - this.scroll) < 0.02) this.scroll = line;
    let caretX = tx, caretY = top + 3;
    for (let l = Math.max(0, line - 2); l < Math.min(this.lines.length, line + 4); l++) {
      const y = top + 3 + Math.round((l - this.scroll) * 2);
      if (y <= top || y >= top + 6) continue;
      const a = this.lines[l], b = l + 1 < this.lines.length ? this.lines[l + 1] : this.text.length;
      for (let i = a; i < b && i - a <= width; i++) {
        const x = tx + i - a, t = this.typed[i];
        let ch = this.text[i], fg = l === line ? C.WHITE : grey(9), bg = 0;
        if (i < this.pos && t) {
          if (t.ok) fg = C.BGREEN;
          else { fg = C.BWHITE; bg = C.RED; if (ch === ' ') ch = '_'; }
        }
        if (i === this.pos) {
          caretX = x; caretY = y;
          if (this.state === 'ready' ? sys.t % 1 < 0.6 : true) { fg = C.BLACK; bg = C.BGREEN; }
        }
        s.put(x, y, ch, fg, bg);
      }
    }
    if (this.burst) {
      this.sparks.burst(caretX, caretY, this.burst, { speed: this.burst > 20 ? 26 : 12, life: this.burst > 20 ? 0.8 : 0.4, sy: 0.4, gravity: 14, chars: '*+·\'`', colors: [C.BYELLOW, C.BGREEN, C.BCYAN] });
      this.burst = 0;
    }

    // live numbers
    const y = top + 8, w = this.wpm(), acc = this.accuracy();
    const cells = [
      ['WPM', w === null ? '--' : String(Math.round(w))],
      ['ACC', acc === null ? '--' : Math.floor(acc) + '%'],
      ['TIME', this.elapsed.toFixed(1) + '/' + this.duration],
      ['ERR', String(this.wrong)],
    ];
    const slot = wide ? 17 : 10;
    cells.forEach(([k, v], i) => {
      const x = tx - (wide ? 0 : 1) + i * slot;
      s.text(x, y, k, C.GREEN);
      s.text(x + (wide ? k.length + 1 : 0), y + (wide ? 0 : 1), v, C.BWHITE);
    });
    const left = 1 - this.elapsed / this.duration;
    s.text(tx - 2, top + 7, '▔'.repeat(Math.ceil((width + 4) * left)), left < 0.2 ? C.BRED : C.GREEN);

    // streak and speed track
    const ry = y + (wide ? 1 : 2);
    if (this.streak >= 5) {
      const hot = this.streak >= 50 ? (sys.t % 0.3 < 0.15 ? C.BYELLOW : C.BRED) : this.streak >= 25 ? C.BYELLOW : C.BGREEN;
      const flame = this.streak >= 25 ? '^*^ '.charAt((sys.t * 12 | 0) % 4) : '';
      s.center(top + 6, ` ${flame} STREAK ${this.streak} ${flame} `, hot);
    }
    const now = this.state === 'run' ? this.rolling(Math.max(1, this.elapsed)) : 0;
    this.speed = (this.speed || 0) + (now - (this.speed || 0)) * Math.min(1, dt * 6);
    const trackW = width - 8, at = Math.min(trackW - 3, Math.round((this.speed / 150) * (trackW - 3)));
    s.text(tx, ry + 1, '0', grey(9));
    for (let i = 0; i < trackW; i++) {
      const speedLine = this.speed > 5 && i < at && ((i + Math.floor(sys.t * this.speed / 4)) % (i > at - 6 ? 2 : 7) === 0);
      s.put(tx + 2 + i, ry + 1, speedLine ? (i > at - 6 ? '≡' : '-') : '·', speedLine ? (i > at - 6 ? (i % 2 ? C.BYELLOW : C.BRED) : C.GREEN) : grey(6));
    }
    s.text(tx + 2 + at, ry + 1, '=▶', this.speed > 80 ? C.BYELLOW : C.BWHITE);
    s.text(tx + 3 + trackW, ry + 1, '150', grey(9));

    // graph and keyboard take what is left
    const gy = ry + 3;
    const keys = wide && H >= 28;
    const bottom = keys ? H - 8 : H - 2;
    const gh = Math.min(wide ? 6 : 7, bottom - gy - 1);
    if (gh >= 2) this.graph(s, gx, gy, graphW, gh);
    if (keys) this.keyboardArt(sys, s, H - 7);
    if (this.state === 'ready' && !(sys.t % 1.6 > 1.1)) s.center(top + 1, sys.coarse ? ' TAP HERE AND TYPE ' : ' TYPE TO START ', C.BYELLOW);
  },
  graph(s, x, y, w, h) {
    let top = 40;
    for (const v of this.samples) if (v > top) top = v;
    top = Math.ceil(top / 20) * 20;
    s.text(x, y - 1, 'WPM, LAST 5 s', C.GREEN);
    s.text(x + w - 4, y + h, (this.duration + 's').padStart(4), grey(10));
    s.text(x, y + h, '0s', grey(10));
    for (let j = 0; j < h; j++) {
      const label = j === 0 ? String(top) : j === h - 1 ? '0' : j === h >> 1 && h % 2 === 0 ? String(top / 2) : '';
      if (label) s.text(x - 1 - label.length, y + j, label, grey(10));
      s.put(x - 1, y + j, label ? '┤' : '│', grey(8));
    }
    s.hline(x, y + h - 1, w, '▁', grey(5));
    for (let i = 0; i < w && i < this.samples.length; i++) {
      const v = this.samples[i];
      if (v === null) continue;
      let e = Math.max(v > 0 ? 1 : 0, Math.round((v / top) * h * 8));
      for (let j = h - 1; j >= 0 && e > 0; j--, e -= 8) s.put(x + i, y + j, BARS[Math.min(8, e)], j < h / 3 ? C.BYELLOW : j < (h * 2) / 3 ? C.BGREEN : C.GREEN);
    }
  },
  keyboardArt(sys, s, y) {
    const next = this.state === 'done' ? '' : this.text[this.pos];
    const nextKey = physical(next);
    const cap = (x, yy, k, label, w) => {
      const f = this.flash.get(k), lit = f && sys.t - f.t < 0.16, isNext = k === nextKey;
      const bg = lit ? (f.ok ? C.BGREEN : C.BRED) : isNext ? rgb(3, 3, 0) : rgb(0, 1, 0);
      s.text(x, yy, label.padStart((w + label.length) >> 1).padEnd(w), lit || isNext ? C.BLACK : C.GREEN, bg);
    };
    const x0 = (s.cols - 52) >> 1;
    KEYROWS.forEach((row, j) => [...row].forEach((k, i) => cap(x0 + i * 4 + [0, 2, 3, 5][j], y + j, k, k.toUpperCase(), 3)));
    cap(x0 + 13, y + 4, ' ', '', 23);
  },
  result(sys, s, wide, gx, graphW) {
    const W = s.cols, H = s.rows, t = sys.t - this.doneAt;
    const w = Math.round(this.wpm() || 0), acc = this.accuracy();
    let y = wide ? 4 : 6;
    const count = Math.round(w * Math.min(1, t / 0.7));
    const big = bigText(sys.font8, String(count));
    const bw = big[0].length;
    big.forEach((r, i) => s.center(y + i, r, this.record ? [C.BYELLOW, C.BYELLOW, C.YELLOW, C.YELLOW][i] : C.BGREEN));
    s.text(((W + bw) >> 1) + 1, y + 3, 'WPM', C.GREEN);
    if (this.record && sys.t % 0.8 < 0.55) s.center(y + 4, 'NEW BEST', C.BYELLOW);
    y += 5;
    const uncorrected = this.pos - this.correct;
    const rows = [
      ['ACCURACY', acc === null ? '--' : acc.toFixed(1) + '%'],
      ['ERRORS', uncorrected ? `${this.wrong} (${uncorrected} left in)` : String(this.wrong)],
      ['KEYS', `${this.good} good / ${this.strokes}`],
      ['STREAK', String(this.bestStreak)],
      ['TIME', `${this.duration}s  ${KINDS.find((k) => k[0] === this.kind)[1]}`],
      ['BEST', `${best('typist') ?? w} WPM`],
    ];
    const lx = wide ? 24 : 5;
    for (const [k, v] of rows) { s.text(lx, y, k, C.GREEN); s.text(lx + 11, y, v, C.BWHITE); y++; }
    y++;
    if (this.missed.size) {
      s.text(wide ? 9 : 1, y, 'MISSED', C.GREEN);
      let x = wide ? 16 : 8, n = 0;
      const max = W - (wide ? 9 : 1);
      for (const [ch, c] of [...this.missed].sort((a, b) => b[1] - a[1])) {
        const label = ch === ' ' ? 'SPC' : ch;
        const len = label.length + 3 + String(c).length;
        if (x + len > max) { if (++n > 1) break; x = wide ? 16 : 8; y++; }
        s.text(x, y, ' ' + label + ' ', C.BWHITE, C.RED);
        s.text(x + label.length + 2, y, String(c), C.BRED);
        x += len + 1;
      }
    } else if (this.strokes) s.text(wide ? 9 : 1, y, 'NO MISSED KEYS', C.BGREEN);
    y += 2;
    const again = y;
    if (sys.t - this.doneAt > 0.8) button(sys, (W - 9) >> 1, again, 'AGAIN', () => this.restart(sys), C.BLACK, C.BGREEN);
    const gh = Math.min(6, H - again - 5);
    if (gh >= 2) this.graph(s, gx, again + 3, graphW, gh);
  },
};
