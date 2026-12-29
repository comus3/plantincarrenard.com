// PC-TEXT, the teletext service of this television.
import { C, grey } from '../screen.js';
import { Page, PW, PH, SEXTANTS, buildPages, notFound } from './teletext-pages.js';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LINK_BG = [C.BRED, C.BGREEN, C.BYELLOW, C.BBLUE];
const LINK_FG = [C.BLACK, C.BLACK, C.BLACK, C.BWHITE];
const COLOUR_KEYS = { r: 0, g: 1, y: 2, b: 3, f1: 0, f2: 1, f3: 2, f4: 3 };
const pad2 = (n) => String(n).padStart(2, '0');

export default {
  title: 'PC-TEXT',

  enter(sys, arg) {
    this.page = new Page();
    this.st = {
      t: 0, since: 0, sub: 0, cursor: -1, revealed: false, picked: -1, date: new Date(),
      pick: (i) => { this.st.picked = i; this.st.revealed = true; this.subAt = 0; },
    };
    this.pages = buildPages(sys, (n) => this.request(sys, n));
    this.order = [...this.pages.keys()].sort((a, b) => a - b);
    this.rowList = new Int8Array(PH);
    this.num = 100; this.typed = ''; this.typedAt = 0; this.search = null; this.hold = false;
    this.subAt = 0; this.arrived = 0; this.scroll = 0; this.press = null;
    this.second = -1; this.stamp = ''; this.hhmmss = '';
    this.request(sys, this.pages.has(arg.page) ? arg.page : 100, 0.7);
  },

  // ---------- navigation ----------
  // look a page up: the header counter runs for a moment before the page shows
  request(sys, n, dur) {
    if (typeof n === 'function') { n(); return; }
    this.typed = '';
    const found = this.pages.has(n);
    const wait = dur ?? (sys.calm ? 0.2 : found ? 0.35 + Math.random() * 0.7 : 1.8);
    this.search = { n, t: 0, dur: wait, from: this.num };
  },
  arrive(sys) {
    this.num = this.search.n; this.search = null;
    const st = this.st;
    st.sub = 0; st.since = 0; st.cursor = -1; st.revealed = false; st.picked = -1;
    this.subAt = 0; this.arrived = 0; this.hold = false; this.scroll = 0;
    sys.audio.beep(this.pages.has(this.num) ? 1320 : 220, 0.035, 0.035);
  },
  step(sys, d) {
    const cur = this.search ? this.search.n : this.num;
    const o = this.order;
    let i = d > 0 ? o.findIndex((n) => n > cur) : o.findLastIndex((n) => n < cur);
    if (i < 0) i = d > 0 ? 0 : o.length - 1;
    this.request(sys, o[i], sys.calm ? 0.1 : 0.25);
  },
  sub(d) {
    const pg = this.pages.get(this.num);
    if (!pg || pg.subs < 2) return;
    const st = this.st;
    st.sub = (st.sub + d + pg.subs) % pg.subs;
    st.revealed = false; st.picked = -1; st.since = 0;
    this.subAt = 0; this.arrived = 0;
  },
  digit(sys, d) {
    if (!this.typed && d === '0') return;
    this.typed += d; this.typedAt = sys.t;
    if (this.typed.length === 3) this.request(sys, Number(this.typed));
  },
  link(sys, i) {
    const pg = this.pages.get(this.num);
    const link = pg ? pg.links[i] : [null, [100, 101, 102, 150][i]];
    if (link) this.request(sys, link[1]);
  },
  toggleHold() { this.hold = !this.hold; this.subAt = 0; },
  toggleReveal() {
    const pg = this.pages.get(this.num);
    if (!pg || !pg.reveals) return;
    this.st.revealed = !this.st.revealed; this.st.picked = -1; this.subAt = 0;
  },

  // ---------- input ----------
  key(sys, e) {
    if (e.ctrl || e.alt) return false;
    const k = e.key.toLowerCase();
    const pg = this.pages.get(this.num);
    const st = this.st;
    const items = pg && pg.items;
    if (/^[0-9]$/.test(k)) this.digit(sys, k);
    else if (k === 'arrowup' || k === '+' || k === '=' || k === 'pageup') this.step(sys, 1);
    else if (k === 'arrowdown' || k === '-' || k === 'pagedown') this.step(sys, -1);
    else if (k === 'arrowright' || k === 'arrowleft') {
      const d = k === 'arrowright' ? 1 : -1;
      if (items) {
        const n = items.length;
        st.cursor = st.cursor < 0 ? (d > 0 ? 0 : n - 1) : (st.cursor + d + n) % n;
        if (pg.num === 400) st.sub = Math.floor(st.cursor / 15);
        this.subAt = 0;
      } else this.sub(d);
    } else if (k === 'enter' || k === 'o') {
      if (items && st.cursor >= 0) items[st.cursor]();
      else if (pg && pg.enter) pg.enter();
      else if (pg && pg.reveals) this.toggleReveal();
      else return false;
    } else if (k in COLOUR_KEYS) this.link(sys, COLOUR_KEYS[k]);
    else if (k === 'h') this.toggleHold();
    else if (k === '?' || k === '/' || k === 'v') this.toggleReveal();
    else if (k === 'i') this.request(sys, 100);
    else if (k === 'backspace') this.typed = this.typed.slice(0, -1);
    else return false;
    return true;
  },
  wheel(sys, d) {
    if (this.maxScroll) this.scroll = Math.max(0, Math.min(this.maxScroll, this.scroll + d));
    else this.step(sys, -d);
  },
  // a sideways swipe turns the page; an upward drag scrolls a page that does not fit
  pointer(sys, e) {
    if (e.type === 'down') this.press = { x: e.fx, y: e.fy, scroll: this.scroll };
    else if (e.type === 'move' && this.press && this.maxScroll) {
      this.scroll = Math.max(0, Math.min(this.maxScroll, Math.round(this.press.scroll + this.press.y - e.fy)));
    } else if (e.type === 'up' && this.press) {
      const dx = e.fx - this.press.x, dy = e.fy - this.press.y;
      this.press = null;
      if (sys.ptr.touch && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 3) this.step(sys, dx < 0 ? 1 : -1);
    }
  },

  // ---------- drawing ----------
  update(sys, dt) {
    const st = this.st;
    st.t = sys.t; st.since += dt; this.arrived += dt; this.subAt += dt;
    const now = Date.now();
    st.date.setTime(now);
    const second = Math.floor(now / 1000);
    if (second !== this.second) {
      this.second = second;
      const d = st.date;
      this.stamp = `${DAYS[d.getDay()]} ${pad2(d.getDate())} ${MONTHS[d.getMonth()]}`;
      this.hhmmss = `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
    }
    if (this.typed && sys.t - this.typedAt > 4) this.typed = '';
    if (this.search && (this.search.t += dt) >= this.search.dur) this.arrive(sys);
    const pg = this.pages.get(this.num);
    if (pg && pg.subs > 1 && !this.hold && !this.search && st.cursor < 0 && this.subAt >= (st.revealed ? 8 : pg.secs)) this.sub(1);
  },
  compose(sys) {
    const p = this.page, st = this.st, pg = this.pages.get(this.num);
    st.short = sys.wide ? sys.rows - (sys.coarse ? 0 : 1) < PH : sys.rows - 8 < PH;
    p.clear();
    if (pg) pg.draw(p, st); else notFound(p, st, this.num);

    // header: the page asked for, the service, the page being read, date and clock
    const asked = this.typed ? this.typed.padEnd(3, '_') : String(this.search ? this.search.n : this.num);
    const rolling = this.search ? String(100 + ((this.search.from - 100 + Math.floor(this.search.t * 140)) % 900)) : String(this.num);
    p.bar(0, C.BLACK);
    p.text(0, 0, 'P' + asked, this.typed || this.search ? C.BGREEN : C.BWHITE);
    p.text(5, 0, ' PC-TEXT ', C.BYELLOW, C.BBLUE);
    p.text(15, 0, rolling, this.search ? C.BGREEN : C.BWHITE);
    p.text(20, 0, this.stamp, C.BWHITE);
    p.text(32, 0, this.hhmmss, C.BYELLOW);

    // status row: sub-page counter and hold
    if (pg && pg.subs > 1) {
      const count = ` ${st.sub + 1}/${pg.subs} `;
      let x = PW - count.length - 8;
      p.bar(22, C.BLACK);
      p.text(x, 22, ' \u25c4 ', C.BLACK, C.BCYAN);
      p.text(x + 4, 22, count, C.BWHITE);
      p.text(x + 4 + count.length + 1, 22, ' \u25ba ', C.BLACK, C.BCYAN);
      p.hot(x - 2, 22, 6, 1, this.prevSub || (this.prevSub = () => this.sub(-1)));
      p.hot(x + 4 + count.length, 22, 6, 1, this.nextSub || (this.nextSub = () => this.sub(1)));
      const hold = this.holdFn || (this.holdFn = () => this.toggleHold());
      if (this.hold) p.text(1, 22, ' HOLD ', C.BWHITE, C.BRED);
      else {
        // time left before the page turns
        const left = Math.min(1, this.subAt / (st.revealed ? 8 : pg.secs));
        for (let i = 0; i < 6; i++) p.put(1 + i, 22, SEXTANTS[12], i < left * 6 ? C.BGREEN : C.BBLUE);
      }
      p.hot(0, 22, 8, 1, hold);
    }

    // fastext
    const links = pg ? pg.links : [['INDEX', 100], ['WHO', 101], ['PROJECTS', 102], ['CONTACT', 150]];
    this.linkFns || (this.linkFns = [0, 1, 2, 3].map((i) => () => this.link(sys, i)));
    for (let i = 0; i < 4; i++) {
      const label = links[i][0].slice(0, 9);
      const w = i < 3 ? 9 : 10;
      for (let x = 0; x < w; x++) p.put(i * 10 + x, 23, 32, LINK_FG[i], LINK_BG[i]);
      p.text(i * 10 + ((w - label.length) >> 1), 23, label, LINK_FG[i], LINK_BG[i]);
      p.hot(i * 10, 23, 10, 1, this.linkFns[i]);
    }
  },

  // copy the page to the screen; on short screens blank rows go first, then it scrolls
  show(sys, ox, top, avail) {
    const s = sys.scr, p = this.page, list = this.rowList;
    let n = 0, spare = PH - avail;
    for (let y = 0; y < PH; y++) {
      if (spare > 0 && y > 0 && y < PH - 2) {
        let blank = true;
        for (let x = y * PW; x < (y + 1) * PW; x++) if (p.cp[x] !== 32 || p.bg[x] !== 0) { blank = false; break; }
        if (blank) { spare--; continue; }
      }
      list[n++] = y;
    }
    const shown = Math.min(n, avail);
    this.maxScroll = n - shown;
    this.scroll = Math.min(this.scroll, this.maxScroll);
    const y0 = top + ((avail - shown) >> 1);
    // the lines of a new page come in one after the other
    const lines = sys.calm ? PH : Math.floor(this.arrived * 90) + 1;
    for (let r = 0; r < shown; r++) {
      // header stays on top, status and links stay at the bottom
      const y = r === 0 ? 0 : r >= shown - 2 ? list[n - (shown - r)] : list[r + this.scroll];
      if (y > 0 && y > lines) continue;
      for (let x = 0, i = y * PW; x < PW; x++, i++) s.put(ox + x, y0 + r, p.cp[i], p.fg[i], p.bg[i]);
    }
    if (this.search) return;
    for (const h of p.hots) {
      let first = -1, count = 0;
      for (let r = 0; r < shown; r++) {
        const y = r === 0 ? 0 : r >= shown - 2 ? list[n - (shown - r)] : list[r + this.scroll];
        if (y >= h.y && y < h.y + h.h) { if (first < 0) first = r; count++; }
      }
      if (first < 0) continue;
      if (sys.hot(ox + h.x, y0 + first, h.w, count, h.fn)) {
        s.put(ox + h.x, y0 + first + ((count - 1) >> 1), '\u25b6', C.BWHITE, C.BRED);
      }
    }
  },

  // one key of the remote control
  cap(sys, x, y, w, h, label, fn, bg = grey(5), fg = C.BWHITE) {
    const s = sys.scr;
    const hover = sys.hot(x, y, w, h, fn);
    const back = hover ? C.BWHITE : bg, ink = hover ? C.BLACK : fg;
    const tx = x + ((w - label.length) >> 1);
    if (h >= 3) {
      s.fill(x, y, w, 1, '\u2584', back, C.BLACK);
      s.fill(x, y + 1, w, 1, ' ', ink, back);
      s.fill(x, y + 2, w, 1, '\u2580', back, C.BLACK);
      s.text(tx, y + 1, label, ink, back);
    } else {
      s.fill(x, y, w, 1, ' ', ink, back);
      s.text(tx, y, label, ink, back);
      if (h === 2) s.fill(x, y + 1, w, 1, '\u2580', back, C.BLACK);
    }
  },

  // phone remote: everything under the page, within reach of a thumb
  keypad(sys, y, h) {
    const digits = this.digitFns || (this.digitFns = [...'1234567890'].map((d) => () => this.digit(sys, d)));
    for (let i = 0; i < 10; i++) this.cap(sys, (i % 5) * 8, y + Math.floor(i / 5) * h, 7 + (i % 5 === 4 ? 1 : 0), h, '1234567890'[i], digits[i]);
    this.linkFns || (this.linkFns = [0, 1, 2, 3].map((i) => () => this.link(sys, i)));
    const names = ['RED', 'GREEN', 'YELLOW', 'BLUE'];
    for (let i = 0; i < 4; i++) this.cap(sys, i * 10, y + h * 2, i < 3 ? 9 : 10, h, names[i], this.linkFns[i], LINK_BG[i], LINK_FG[i]);
    this.tools(sys);
    const t = this.toolFns, pg = this.pages.get(this.num), ty = y + h * 3;
    this.cap(sys, 0, ty, 6, h, 'INDEX', t.index);
    this.cap(sys, 7, ty, 6, h, 'HOLD', t.hold, this.hold ? C.BRED : grey(5));
    this.cap(sys, 14, ty, 8, h, 'REVEAL', t.reveal, grey(5), pg && pg.reveals ? C.BCYAN : C.GREY);
    this.cap(sys, 23, ty, 5, h, 'P-', t.prev);
    this.cap(sys, 29, ty, 5, h, 'P+', t.next);
    this.cap(sys, 35, ty, 5, h, 'EXIT', t.exit);
  },
  tools(sys) {
    this.toolFns || (this.toolFns = {
      index: () => this.request(sys, 100), hold: () => this.toggleHold(), reveal: () => this.toggleReveal(),
      prev: () => this.step(sys, -1), next: () => this.step(sys, 1), exit: () => sys.back(),
    });
  },

  // wide screens: page list on the left, remote control on the right
  sides(sys, ox, avail) {
    const s = sys.scr;
    const lw = ox - 2;
    for (let y = 0; y < avail; y++) { s.put(ox - 1, y, '\u2502', grey(3)); s.put(ox + PW, y, '\u2502', grey(3)); }
    const entries = this.side || (this.side = [...this.pages.values()]
      .filter((pg) => pg.num < 103 || pg.num >= 150)
      .map((pg) => ({ num: pg.num, label: pg.title, fn: () => this.request(sys, pg.num) })));
    const top = Math.max(1, (avail - entries.length - 2) >> 1);
    s.text(1, top - 1, 'PAGES', C.GREEN);
    entries.forEach((e, i) => {
      const y = top + 1 + i;
      if (y >= avail) return;
      const on = this.num === e.num || (e.num === 102 && this.num > 102 && this.num < 150);
      const hover = sys.hot(1, y, lw - 1, 1, e.fn);
      const bg = hover ? C.BGREEN : C.BLACK;
      s.text(1, y, `${e.num} ${e.label}`.slice(0, lw - 1).padEnd(lw - 1), hover ? C.BLACK : on ? C.BWHITE : grey(10), bg);
      if (on) s.put(0, y, '\u25b6', C.BYELLOW);
    });

    const x = ox + PW + 2, w = sys.cols - x;
    const kw = Math.floor((w - 3) / 3), rw = kw * 3 + 2;
    const h = avail >= 19 ? 2 : 1;
    let y = Math.max(0, (avail - (h * 7 + 4)) >> 1);
    const digits = this.digitFns || (this.digitFns = [...'1234567890'].map((d) => () => this.digit(sys, d)));
    for (let i = 0; i < 10; i++) {
      const col = i === 9 ? 1 : i % 3;
      this.cap(sys, x + col * (kw + 1), y + Math.floor(i / 3) * h, kw, h, '1234567890'[i], digits[i]);
    }
    y += h * 4 + 1;
    this.linkFns || (this.linkFns = [0, 1, 2, 3].map((i) => () => this.link(sys, i)));
    const half = (rw - 1) >> 1;
    const names = ['RED', 'GREEN', 'YELLOW', 'BLUE'];
    for (let i = 0; i < 4; i++) this.cap(sys, x + (i % 2) * (half + 1), y + Math.floor(i / 2), i % 2 ? rw - half - 1 : half, 1, names[i], this.linkFns[i], LINK_BG[i], LINK_FG[i]);
    y += 3;
    this.tools(sys);
    const t = this.toolFns, pg = this.pages.get(this.num);
    this.cap(sys, x, y, half, h, 'P-', t.prev);
    this.cap(sys, x + half + 1, y, rw - half - 1, h, 'P+', t.next);
    this.cap(sys, x, y + h, half, h, 'HOLD', t.hold, this.hold ? C.BRED : grey(5));
    this.cap(sys, x + half + 1, y + h, rw - half - 1, h, 'REVEAL', t.reveal, grey(5), pg && pg.reveals ? C.BCYAN : C.GREY);
    if (sys.coarse) {
      // no key bar on a touch screen: the way out is on the remote
      this.cap(sys, x, y + h * 2, half, h, 'INDEX', t.index);
      this.cap(sys, x + half + 1, y + h * 2, rw - half - 1, h, 'EXIT', t.exit);
    } else this.cap(sys, x, y + h * 2, rw, h, 'INDEX', t.index);
  },

  // the only chrome: a key bar on wide screens with a keyboard
  keybar(sys) {
    const s = sys.scr, y = sys.rows - 1;
    this.tools(sys);
    const t = this.toolFns;
    const keys = [['ESC', 'BACK', t.exit], ['0-9', 'GO'], ['\u2191\u2193', 'PAGE', t.next], ['\u25c4\u25ba', 'SELECT'],
      ['RGYB', 'LINKS'], ['H', 'HOLD', t.hold], ['?', 'REVEAL', t.reveal]];
    let x = 1;
    for (const [k, label, fn] of keys) {
      const w = k.length + label.length + 3;
      if (x + w > sys.cols) break;
      const hover = fn ? sys.hot(x, y, w, 1, fn) : false;
      s.text(x, y, ` ${k} `, C.BLACK, hover ? C.BWHITE : C.GREEN);
      s.text(x + k.length + 2, y, label, hover ? C.BWHITE : C.GREEN);
      x += w + 1;
    }
  },

  frame(sys, dt) {
    this.update(sys, dt);
    this.compose(sys);
    const s = sys.scr;
    s.clear();
    const ox = (sys.cols - PW) >> 1;
    if (sys.wide) {
      const bar = sys.coarse ? 0 : 1;
      const avail = sys.rows - bar;
      this.show(sys, ox, Math.max(0, (avail - PH) >> 1), Math.min(PH, avail));
      this.sides(sys, ox, avail);
      if (bar) this.keybar(sys);
    } else {
      const page = Math.max(16, Math.min(PH, sys.rows - 8));
      const h = Math.max(2, Math.min(3, Math.floor((sys.rows - page) / 4)));
      const y = sys.rows - h * 4;
      this.show(sys, ox, Math.max(0, (y - page - 1) >> 1), page);
      this.keypad(sys, y, h);
    }
  },
};
