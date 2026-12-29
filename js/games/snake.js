// Snake on half-block pixels. Walls kill.
import { C, rgb, grey } from '../screen.js';
import { chrome } from '../ui.js';
import { Pix, Sparks, banner, best, saveBest, clamp, rand, toArcade, escBar, sfx } from './common.js';

const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', z: 'up', q: 'left' };
const BODY = [rgb(2, 5, 2), rgb(0, 5, 1), rgb(0, 4, 1), rgb(0, 3, 1), rgb(0, 2, 1)];

export default {
  title: 'SNAKE', quietKeys: true, hideMouse: true,
  enter(sys) { this.sparks = new Sparks(); this.drag = null; this.layout(sys); this.reset(); },
  leave() { this.drag = null; },
  layout(sys) {
    this.W = sys.cols - 2; this.H = (sys.rows - 5) * 2;
    this.pix = new Pix(this.W, this.H);
  },
  resize(sys) {
    this.layout(sys);
    if (!this.body) return;
    const inside = (p) => p.x >= 0 && p.y >= 0 && p.x < this.W && p.y < this.H;
    if (!this.body.every(inside)) { this.reset(); return; }
    if (!inside(this.food)) this.food = this.free();
    if (this.bonus && !(inside(this.bonus) && inside({ x: this.bonus.x + 1, y: this.bonus.y + 1 }))) this.bonus = null;
    if (this.state === 'play') this.state = 'pause';
  },
  reset() {
    const x = Math.floor(this.W / 3), y = Math.floor(this.H / 2);
    this.body = [];
    for (let i = 0; i < 6; i++) this.body.push({ x: x - i, y });
    this.dir = 'right'; this.queue = [];
    this.state = 'ready'; this.acc = 0; this.score = 0; this.eaten = 0; this.grow = 0;
    this.bonus = null; this.age = 0; this.shake = 0; this.flash = 0; this.record = false;
    this.sparks.clear();
    this.food = { x: Math.min(this.W - 3, x + Math.max(6, this.W >> 2)), y };
  },
  speed() { return Math.min(24, 10 + this.eaten * 0.45); },
  hits(x, y) { return this.body.some((p) => p.x === x && p.y === y); },
  free(size = 1) {
    const h = this.body[0];
    for (let i = 0; i < 300; i++) {
      const x = 1 + Math.floor(Math.random() * (this.W - 1 - size)), y = 1 + Math.floor(Math.random() * (this.H - 1 - size));
      let ok = Math.abs(x - h.x) + Math.abs(y - h.y) > 6;
      for (let j = 0; ok && j < size * size; j++) {
        const px = x + (j % size), py = y + ((j / size) | 0);
        if (this.hits(px, py) || (this.food && this.food.x === px && this.food.y === py)) ok = false;
      }
      if (ok) return { x, y };
    }
    return { x: 1, y: 1 };
  },
  turn(sys, d) {
    const last = this.queue.length ? this.queue[this.queue.length - 1] : this.dir;
    const a = DIRS[d], b = DIRS[last];
    if (this.state === 'ready') {
      if (a[0] === -1) return this.start(sys);
      this.dir = d; return this.start(sys);
    }
    if (this.state !== 'play') return;
    if ((a[0] === -b[0] && a[1] === -b[1]) || d === last) return;
    if (this.queue.length < 3) { this.queue.push(d); sfx.blip(sys, 320, 0.02); }
  },
  start(sys) { this.state = 'play'; sfx.good(sys); },
  restart(sys) { this.reset(); sfx.good(sys); },
  pause(sys) {
    if (this.state === 'play') this.state = 'pause';
    else if (this.state === 'pause') this.state = 'play';
    sfx.blip(sys);
  },
  go(sys) {
    if (this.state === 'ready') this.start(sys);
    else if (this.state === 'pause') this.pause(sys);
    else if (this.state === 'over' && this.age > 0.5) this.restart(sys);
  },
  key(sys, e) {
    if (e.ctrl || e.alt) return false;
    if (e.key === 'Escape') { toArcade(sys); return true; }
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (KEYS[k]) { if (this.state === 'pause') this.pause(sys); this.turn(sys, KEYS[k]); }
    else if (k === 'p') this.pause(sys);
    else if (k === ' ') { if (this.state === 'play') this.pause(sys); else this.go(sys); }
    else if (k === 'Enter') this.go(sys);
    else if (k === 'r') this.restart(sys);
    else return false;
    return true;
  },
  pointer(sys, e) {
    if (e.type === 'down') this.drag = { x: e.fx, y: e.fy, swiped: false };
    else if (e.type === 'move' && this.drag && sys.ptr.down) {
      // swipe: half blocks make a row twice as tall as a column is wide
      const dx = e.fx - this.drag.x, dy = (e.fy - this.drag.y) * 2;
      if (Math.max(Math.abs(dx), Math.abs(dy)) >= 2.5) {
        if (this.state === 'play' || this.state === 'ready') this.turn(sys, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
        this.drag = { x: e.fx, y: e.fy, swiped: true };
      }
    } else if (e.type === 'up' && this.drag) {
      const tap = !this.drag.swiped;
      this.drag = null;
      if (!tap) return;
      if (this.state !== 'play') { this.go(sys); return; }
      // tap: turn toward the finger, seen from the head
      const h = this.body[0], px = e.fx - 1, py = (e.fy - 3) * 2;
      const d = this.queue.length ? this.queue[this.queue.length - 1] : this.dir;
      if (DIRS[d][0]) this.turn(sys, py < h.y + 0.5 ? 'up' : 'down');
      else this.turn(sys, px < h.x + 0.5 ? 'left' : 'right');
    }
  },
  step(sys) {
    if (this.queue.length) this.dir = this.queue.shift();
    const [dx, dy] = DIRS[this.dir], h = this.body[0];
    const x = h.x + dx, y = h.y + dy;
    const tail = this.body[this.body.length - 1];
    const self = this.hits(x, y) && !(this.grow === 0 && tail.x === x && tail.y === y);
    if (x < 0 || y < 0 || x >= this.W || y >= this.H || self) return this.die(sys);
    this.body.unshift({ x, y });
    if (this.food.x === x && this.food.y === y) {
      this.eaten++; this.score += 10; this.grow += 3;
      this.sparks.burst(x, y, 10, { speed: 18, life: 0.35, colors: [C.BRED, C.BYELLOW] });
      this.food = this.free();
      sfx.good(sys);
      if (this.eaten % 5 === 0) this.bonus = { ...this.free(2), left: Math.max(6, (this.W + this.H) / this.speed() * 0.9) };
    }
    const b = this.bonus;
    if (b && x >= b.x && x <= b.x + 1 && y >= b.y && y <= b.y + 1) {
      const pts = 20 + Math.ceil(b.left) * 5;
      this.score += pts; this.grow += 2; this.bonus = null; this.flash = 0.8; this.flashText = '+' + pts;
      this.sparks.burst(x, y, 24, { speed: 26, life: 0.6, colors: [C.BYELLOW, C.BWHITE] });
      sfx.bonus(sys);
    }
    if (this.grow > 0) this.grow--; else this.body.pop();
  },
  die(sys) {
    this.state = 'dying'; this.age = 0; this.shake = sys.calm ? 0 : 0.35; this.crumble = 0;
    this.record = saveBest('snake', this.score) && this.score > 0;
    const h = this.body[0];
    this.sparks.burst(h.x, h.y, 30, { speed: 30, life: 0.8 });
    sfx.bad(sys);
    if (!sys.calm) sys.glitch(0.5, 0.25);
  },
  update(sys, dt) {
    this.age += dt;
    this.flash = Math.max(0, this.flash - dt); this.shake = Math.max(0, this.shake - dt);
    if (this.state !== 'pause') this.sparks.step(dt);
    if (this.state === 'play') {
      if (this.bonus && (this.bonus.left -= dt) <= 0) this.bonus = null;
      this.acc += dt * this.speed();
      while (this.acc >= 1 && this.state === 'play') { this.acc -= 1; this.step(sys); }
    } else if (this.state === 'dying') {
      // the body breaks up from the head to the tail
      const n = Math.min(this.body.length, Math.floor(this.age / 0.9 * this.body.length));
      for (; this.crumble < n; this.crumble++) {
        const p = this.body[this.crumble];
        if (this.crumble % 2 === 0) this.sparks.burst(p.x, p.y, 1, { speed: 12, life: 0.5, colors: [C.BGREEN, C.GREEN] });
      }
      if (this.age > 1.1) { this.state = 'over'; this.age = 0; if (this.record) sfx.win(sys); }
    }
  },
  frame(sys, dt) {
    this.update(sys, dt);
    const s = sys.scr;
    s.clear();
    const v = chrome(sys, 'SNAKE', [['P', this.state === 'pause' ? 'PLAY' : 'PAUSE', () => this.pause(sys)], ['R', 'NEW', () => this.restart(sys)]]);
    escBar(sys);
    v.text(1, 0, 'SCORE ' + this.score, C.BGREEN);
    v.text(14, 0, 'BEST ' + Math.max(this.score, best('snake') || 0), C.GREEN);
    if (this.bonus) v.text(25, 0, '■'.repeat(clamp(Math.ceil(this.bonus.left), 1, 8)), C.BYELLOW);
    else if (this.flash > 0) v.text(25, 0, this.flashText, C.BYELLOW);
    else if (v.cols >= 80) v.text(25, 0, 'LEN ' + this.body.length + '   ' + this.speed().toFixed(1) + '/S', C.GREY);
    const jig = this.shake > 0 ? Math.round(rand(-1, 1)) : 0;
    v.box(0, 1, v.cols, v.rows - 1, this.state === 'dying' ? C.BRED : C.GREEN, 0, 0);
    const p = this.pix;
    p.clear();
    for (let y = 3; y < this.H; y += 6) for (let x = 3; x < this.W; x += 6) p.set(x, y, grey(2));
    const f = this.food;
    p.set(f.x, f.y, sys.t % 0.5 < 0.3 ? C.BRED : rgb(5, 3, 0));
    const b = this.bonus;
    if (b && (b.left > 2.5 || sys.t % 0.24 < 0.14)) p.rect(b.x, b.y, 2, 2, sys.t % 0.3 < 0.15 ? C.BYELLOW : C.YELLOW);
    if (this.state !== 'over') {
      const from = this.state === 'dying' ? this.crumble : 0, n = this.body.length;
      for (let i = n - 1; i >= from; i--) {
        const c = this.body[i];
        let col = BODY[Math.min(4, 1 + Math.floor(i / n * 4))];
        if (i && (i + Math.floor(sys.t * 12)) % 14 === 0) col = BODY[0];
        p.set(c.x, c.y, i === 0 ? C.BWHITE : col);
      }
    }
    p.flush(v, 1 + jig, 2);
    this.sparks.draw(v, (q) => [1 + q.x, 2 + q.y / 2]);
    if (this.state === 'ready') banner(v, [['SNAKE', C.BWHITE], [sys.coarse ? 'TAP OR SWIPE' : 'ARROWS / ENTER', C.GREEN]], Math.floor(v.rows * 0.75));
    else if (this.state === 'pause') banner(v, [['PAUSED', C.BWHITE]]);
    else if (this.state === 'over') banner(v, [['GAME OVER', C.BRED], ['SCORE ' + this.score, C.BWHITE], [this.record ? 'NEW BEST' : 'BEST ' + (best('snake') || 0), this.record ? C.BYELLOW : C.GREEN], [sys.coarse ? 'TAP: AGAIN' : 'ENTER: AGAIN', this.age > 0.5 ? C.BGREEN : C.GREY]]);
  },
};
