// Mine sweeping. Tiles are 4x2 cells so that a finger can hit them.
import { C, rgb, grey } from '../screen.js';
import { chrome, button } from '../ui.js';
import { Sparks, banner, best, saveBest, clamp, toArcade, escBar, sfx } from './common.js';

const LEVELS = [['EASY', 0.11, 'mines.easy'], ['NORMAL', 0.155, 'mines'], ['HARD', 0.2, 'mines.hard']];
const NUM = [0, C.BBLUE, C.BGREEN, C.BRED, C.BMAGENTA, C.BYELLOW, C.BCYAN, C.BWHITE, C.WHITE];
const TW = 4, TH = 2;

export default {
  title: 'MINES', quietKeys: true,
  enter(sys) {
    this.sparks = new Sparks(); this.level = this.level ?? 1; this.flagMode = false; this.press = null; this.button = 0;
    // the system does not say which mouse button went down
    this.onDown = (e) => { this.button = e.button; };
    window.addEventListener('pointerdown', this.onDown, true);
    this.layout(sys); this.reset();
  },
  leave() { window.removeEventListener('pointerdown', this.onDown, true); this.press = null; },
  layout(sys) {
    this.fitW = clamp(Math.floor(sys.cols / TW), 5, 20);
    this.fitH = clamp(Math.floor((sys.rows - 4) / TH), 5, 16);
  },
  resize(sys) {
    this.layout(sys);
    // a board that still fits is kept
    if (!this.cells || this.state === 'ready' || this.gw > this.fitW || this.gh > this.fitH) this.reset();
  },
  reset() {
    this.gw = this.fitW; this.gh = this.fitH;
    this.cells = Array.from({ length: this.gw * this.gh }, () => ({ mine: false, open: false, flag: false, n: 0, at: 0, popped: false }));
    this.mines = Math.max(3, Math.round(this.gw * this.gh * LEVELS[this.level][1]));
    this.state = 'ready'; this.time = 0; this.age = 0; this.opened = 0; this.flags = 0;
    this.cx = this.gw >> 1; this.cy = this.gh >> 1; this.cursor = false; this.boom = null; this.record = false; this.press = null;
    this.sparks.clear();
  },
  restart(sys) { this.reset(); sfx.good(sys); },
  nextLevel(sys) { this.level = (this.level + 1) % LEVELS.length; this.reset(); sys.showOSD(LEVELS[this.level][0]); sfx.blip(sys); },
  toggleMode(sys) { this.flagMode = !this.flagMode; sfx.blip(sys, this.flagMode ? 880 : 440); },
  around(i) {
    const x = i % this.gw, y = (i / this.gw) | 0, out = [];
    for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      const a = x + k, b = y + j;
      if ((j || k) && a >= 0 && b >= 0 && a < this.gw && b < this.gh) out.push(b * this.gw + a);
    }
    return out;
  },
  place(safe) {
    const keep = new Set([safe, ...this.around(safe)]);
    const pool = this.cells.map((_, i) => i).filter((i) => !keep.has(i));
    this.mines = Math.min(this.mines, pool.length);
    for (let m = 0; m < this.mines; m++) {
      const k = m + Math.floor(Math.random() * (pool.length - m));
      [pool[m], pool[k]] = [pool[k], pool[m]];
      this.cells[pool[m]].mine = true;
    }
    this.cells.forEach((c, i) => { c.n = this.around(i).filter((j) => this.cells[j].mine).length; });
  },
  // open tiles from `from`, spreading through empty ones; the delay draws the ripple
  flood(from, now) {
    const queue = from.map((i) => [i, 0]);
    let count = 0;
    for (let q = 0; q < queue.length; q++) {
      const [i, d] = queue[q], c = this.cells[i];
      if (c.open || c.flag || c.mine) continue;
      c.open = true; c.at = now + d * 0.035; this.opened++; count++;
      if (c.n === 0) for (const j of this.around(i)) queue.push([j, d + 1]);
    }
    return count;
  },
  dig(sys, i) {
    if (this.state !== 'ready' && this.state !== 'play') return;
    const c = this.cells[i];
    if (c.flag) return;
    if (this.state === 'ready') { this.place(i); this.state = 'play'; }
    let list = [i];
    if (c.open) {
      // chord: a number with all its flags opens the rest
      if (!c.n || this.around(i).filter((j) => this.cells[j].flag).length !== c.n) return;
      list = this.around(i).filter((j) => !this.cells[j].flag && !this.cells[j].open);
    }
    const hit = list.find((j) => this.cells[j].mine);
    if (hit !== undefined) return this.lose(sys, hit);
    const n = this.flood(list, sys.t);
    if (n) sys.audio.beep(n > 6 ? 990 : 520 + this.cells[i].n * 60, n > 6 ? 0.1 : 0.035, 0.06);
    if (this.opened === this.cells.length - this.mines) this.win(sys);
  },
  flag(sys, i) {
    if (this.state !== 'ready' && this.state !== 'play') return;
    const c = this.cells[i];
    if (c.open) return;
    c.flag = !c.flag; this.flags += c.flag ? 1 : -1; c.at = sys.t;
    sfx.blip(sys, c.flag ? 880 : 330, 0.04);
  },
  lose(sys, i) {
    this.state = 'lost'; this.age = 0; this.boom = i;
    const x = i % this.gw, y = (i / this.gw) | 0;
    let k = 0;
    this.cells.forEach((c, j) => {
      if (!c.mine || c.flag) return;
      const d = Math.hypot(j % this.gw - x, ((j / this.gw) | 0) - y);
      c.at = sys.t + (j === i ? 0 : 0.25 + d * 0.07); c.popped = false; k++;
    });
    sfx.bad(sys);
    if (!sys.calm) sys.glitch(0.7, 0.35);
  },
  win(sys) {
    this.state = 'won'; this.age = 0;
    for (const c of this.cells) if (c.mine && !c.flag) { c.flag = true; this.flags++; }
    this.record = saveBest(LEVELS[this.level][2], Math.max(1, Math.round(this.time)), true);
    sfx.win(sys);
  },
  over() { return this.state === 'won' || this.state === 'lost'; },
  key(sys, e) {
    if (e.ctrl || e.alt) return false;
    if (e.key === 'Escape') { toArcade(sys); return true; }
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
    if (move) {
      this.cursor = true;
      this.cx = (this.cx + move[0] + this.gw) % this.gw; this.cy = (this.cy + move[1] + this.gh) % this.gh;
      sfx.blip(sys, 260, 0.015);
    } else if (k === 'Enter' || k === ' ') {
      if (this.over()) { if (this.age > 0.8) this.restart(sys); }
      else { this.cursor = true; const i = this.cy * this.gw + this.cx; if (this.flagMode) this.flag(sys, i); else this.dig(sys, i); }
    } else if (k === 'f') { if (!this.over()) { this.cursor = true; this.flag(sys, this.cy * this.gw + this.cx); } }
    else if (k === 'm') this.toggleMode(sys);
    else if (k === 'r') this.restart(sys);
    else if (k === 'l') this.nextLevel(sys);
    else return false;
    return true;
  },
  // board origin in screen cells
  origin(sys) { return [Math.floor((sys.cols - this.gw * TW + 1) / 2), 3 + Math.max(0, Math.floor((sys.rows - 4 - this.gh * TH) / 2))]; },
  tileAt(sys, fx, fy) {
    const [ox, oy] = this.origin(sys);
    const x = Math.floor((fx - ox + 0.5) / TW), y = Math.floor((fy - oy + 0.25) / TH);
    return x >= 0 && y >= 0 && x < this.gw && y < this.gh ? y * this.gw + x : -1;
  },
  pointer(sys, e) {
    const i = this.tileAt(sys, e.fx, e.fy);
    if (e.type === 'move') {
      if (i >= 0 && !sys.ptr.down) { this.cx = i % this.gw; this.cy = (i / this.gw) | 0; this.cursor = true; }
      if (this.press && i !== this.press.i) this.press.i = -1;
    } else if (e.type === 'down') {
      this.press = null;
      if (this.over()) { if (this.age > 0.8) this.restart(sys); return; }
      if (i < 0) return;
      this.cx = i % this.gw; this.cy = (i / this.gw) | 0; this.cursor = !sys.ptr.touch;
      if (!sys.ptr.touch && this.button === 2) this.flag(sys, i);
      else this.press = { i, t: 0 };
    } else if (this.press) {
      const p = this.press;
      this.press = null;
      if (p.i < 0 || p.i !== i) return;
      if (this.flagMode && !this.cells[i].open) this.flag(sys, i); else this.dig(sys, i);
    }
  },
  update(sys, dt) {
    this.age += dt;
    if (this.state === 'play') this.time += dt;
    this.sparks.step(dt);
    if (this.press && this.press.i >= 0 && (this.press.t += dt) > 0.4) {
      this.flag(sys, this.press.i);
      this.press = null;
    }
    const [ox, oy] = this.origin(sys);
    if (this.state === 'lost') this.cells.forEach((c, i) => {
      if (!c.mine || c.flag || c.popped || sys.t < c.at) return;
      c.popped = true;
      this.sparks.burst(ox + (i % this.gw) * TW + 1.5, oy + ((i / this.gw) | 0) * TH + 0.5, 8, { speed: 14, life: 0.5, sy: 0.5, gravity: 18 });
      sys.audio.beep(90 + Math.random() * 80, 0.06, 0.07);
    });
    if (this.state === 'won' && this.age < 2.2 && Math.random() < dt * 8) {
      this.sparks.burst(ox + Math.random() * this.gw * TW, oy + Math.random() * this.gh * TH, 14, { speed: 12, life: 0.7, sy: 0.5, gravity: 9, colors: [C.BYELLOW, C.BCYAN, C.BMAGENTA, C.BGREEN] });
    }
  },
  tile(s, x, y, bg, ch = ' ', fg = C.BWHITE) {
    s.text(x, y, '   ', fg, bg);
    s.put(x + 1, y, ch, fg, bg);
    s.text(x, y + 1, '▀▀▀', bg, 0);
  },
  frame(sys, dt) {
    this.update(sys, dt);
    const s = sys.scr;
    s.clear();
    chrome(sys, 'MINES', [['M', this.flagMode ? 'DIG' : 'FLAG', () => this.toggleMode(sys)], ['R', 'NEW', () => this.restart(sys)], ['L', 'LEVEL', () => this.nextLevel(sys)]]);
    escBar(sys);
    const [name, , id] = LEVELS[this.level], b = best(id);
    s.text(1, 1, '* ' + (this.mines - this.flags), C.BRED);
    s.text(8, 1, 'T ' + String(Math.min(999, Math.floor(this.time))).padStart(3, '0'), C.BWHITE);
    s.text(16, 1, name + (b !== null ? ' ' + b + 'S' : ''), C.GREEN);
    button(sys, sys.cols - 17, 1, this.flagMode ? '▶ FLAG' : '■ DIG ', () => this.toggleMode(sys), C.BLACK, this.flagMode ? C.BYELLOW : C.GREEN);
    const [ox, oy] = this.origin(sys);
    this.cells.forEach((c, i) => {
      const x = ox + (i % this.gw) * TW, y = oy + ((i / this.gw) | 0) * TH;
      const cur = this.cursor && !this.over() && i === this.cy * this.gw + this.cx;
      const held = this.press && this.press.i === i;
      if (c.open && sys.t >= c.at) this.tile(s, x, y, cur ? grey(10) : grey(3), c.n ? String(c.n) : ' ', NUM[c.n]);
      else if (this.state === 'lost' && c.mine && !c.flag && sys.t >= c.at) this.tile(s, x, y, i === this.boom && sys.t % 0.4 < 0.2 ? C.BYELLOW : C.RED, '*', C.BWHITE);
      else if (c.flag) {
        const wrong = this.state === 'lost' && !c.mine;
        this.tile(s, x, y, cur ? C.BGREEN : rgb(0, 2, 0), wrong ? 'X' : '▶', wrong ? C.BRED : sys.t - c.at < 0.15 ? C.BWHITE : C.BYELLOW);
      } else {
        let bg = cur ? C.BGREEN : held ? rgb(2, 5, 2) : rgb(0, 2, 0);
        // a wave of light over the field before the first dig and after a win
        if (this.state === 'ready' && !cur && Math.sin(sys.t * 3 - (i % this.gw + ((i / this.gw) | 0)) * 0.45) > 0.92) bg = rgb(0, 3, 1);
        this.tile(s, x, y, bg);
      }
    });
    this.sparks.draw(s, (q) => [q.x, q.y]);
    const again = [sys.coarse ? 'TAP: AGAIN' : 'ENTER: AGAIN', this.age > 0.8 ? C.BGREEN : C.GREY];
    if (this.state === 'won') banner(s, [['FIELD CLEAR', C.BYELLOW], [Math.round(this.time) + ' SECONDS', C.BWHITE], ...(this.record ? [['NEW BEST', C.BYELLOW]] : []), again]);
    else if (this.state === 'lost' && this.age > 1.4) banner(s, [['BOOM', C.BRED], [Math.round(this.opened / (this.cells.length - this.mines) * 100) + '% CLEARED', C.BWHITE], again]);
  },
};
