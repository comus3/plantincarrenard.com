// Put a small ship down on a pad: gravity, thrust, little fuel. Drawn in braille
// dots (2x4 per cell, square), so every unit below is one dot.
import { C, grey } from '../screen.js';
import { chrome } from '../ui.js';
import { Sparks, banner, best, saveBest, clamp, rand, toArcade, escBar, sfx } from './common.js';

const BITS = [[1, 8], [2, 16], [4, 32], [64, 128]];
const HULL = [[-2, -4], [2, -4], [3, -2], [3, 1], [-3, 1], [-3, -2], [-2, -4]];
const LEGS = [[[-3, 1], [-4, 4]], [[3, 1], [4, 4]], [[-5, 4], [-3, 4]], [[3, 4], [5, 4]]];
const KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'thrust', a: 'left', q: 'left', d: 'right', w: 'thrust', z: 'thrust', ' ': 'thrust' };
const CTRL = 3; // rows of touch buttons

class Dots {
  constructor(cols, rows) { this.cols = cols; this.rows = rows; this.bits = new Uint8Array(cols * rows); this.col = new Uint8Array(cols * rows); }
  clear() { this.bits.fill(0); }
  set(x, y, c) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.cols * 2 || y >= this.rows * 4) return;
    const i = (y >> 2) * this.cols + (x >> 1);
    this.bits[i] |= BITS[y & 3][x & 1]; this.col[i] = c;
  }
  line(x0, y0, x1, y1, c) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) this.set(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, c);
  }
  flush(v, oy) {
    for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++) {
      const i = y * this.cols + x;
      if (this.bits[i]) v.put(x, oy + y, 0x2800 + this.bits[i], this.col[i], 0);
    }
  }
}

export default {
  title: 'LANDER', quietKeys: true, hideMouse: true,
  enter(sys) {
    this.sparks = new Sparks(); this.keys = {}; this.touches = new Map();
    this.layout(sys); this.newGame();
    // own listeners: two fingers can hold two buttons, which the system pointer cannot tell
    const cell = (e) => {
      const r = sys.crt.canvas.getBoundingClientRect();
      const [u, v] = sys.crt.toPicture((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
      return [Math.floor(u * sys.cols), Math.floor(v * sys.rows)];
    };
    this.onDown = (e) => { if (e.button > 0) return; const b = this.buttonAt(sys, ...cell(e)); if (b) this.touches.set(e.pointerId, b); };
    this.onMove = (e) => { if (!this.touches.has(e.pointerId)) return; this.touches.set(e.pointerId, this.buttonAt(sys, ...cell(e))); };
    this.onUp = (e) => this.touches.delete(e.pointerId);
    this.onBlur = () => { this.keys = {}; this.touches.clear(); };
    this.tube = sys.crt.canvas.closest('#tube') || sys.crt.canvas.parentElement;
    this.tube.addEventListener('pointerdown', this.onDown);
    this.tube.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp, true);
    window.addEventListener('pointercancel', this.onUp, true);
    window.addEventListener('blur', this.onBlur);
  },
  leave() {
    this.tube.removeEventListener('pointerdown', this.onDown);
    this.tube.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp, true);
    window.removeEventListener('pointercancel', this.onUp, true);
    window.removeEventListener('blur', this.onBlur);
    this.keys = {}; this.touches.clear();
  },
  layout(sys) {
    this.cols = sys.cols; this.rows = sys.rows - 2 - 2 - CTRL;
    this.W = this.cols * 2; this.H = this.rows * 4;
    this.dots = new Dots(this.cols, this.rows);
    const S = Math.max(70, this.H);
    this.g = S / 42;                     // gravity, dots/s2
    this.thrust = this.g * 2.6;
    this.safeVy = this.g * 2.6; this.safeVx = this.g * 1.7;
  },
  resize(sys) {
    const W = this.W, H = this.H;
    this.layout(sys);
    if (!this.ship) return;
    const kx = this.W / W, ky = this.H / H;
    this.ship.x *= kx; this.ship.y *= ky; this.ship.vx *= kx; this.ship.vy *= ky;
    this.terrain();
    this.ship.y = Math.min(this.ship.y, Math.min(...this.ground) - 12);
    if (this.state === 'fly') this.state = 'pause';
  },
  newGame() {
    this.score = 0; this.lives = 3; this.level = 1; this.fuel = 100; this.record = false;
    this.terrain(); this.newShip(); this.state = 'ready';
  },
  // random ridge line with three flat pads cut into it
  terrain() {
    const W = this.W, H = this.H;
    const lo = H - 3, hi = Math.floor(H * (H < 70 ? 0.6 : 0.5));
    const pts = [rand(hi, lo), rand(hi, lo)];
    let rough = (lo - hi) * 0.85;
    let a = pts;
    while (a.length - 1 < W / 5) {
      const n = [a[0]];
      for (let i = 1; i < a.length; i++) n.push(clamp((a[i - 1] + a[i]) / 2 + rand(-rough, rough), hi, lo), a[i]);
      a = n; rough *= 0.62;
    }
    this.ground = new Array(W);
    for (let x = 0; x < W; x++) {
      const t = x / (W - 1) * (a.length - 1), i = Math.min(a.length - 2, Math.floor(t));
      this.ground[x] = a[i] + (a[i + 1] - a[i]) * (t - i);
    }
    const shrink = Math.max(0, 3 - (this.level - 1));
    const sizes = [[20 + shrink, 1], [14 + Math.min(2, shrink), 2], [11, 5]];
    const order = [0, 1, 2].sort(() => Math.random() - 0.5);
    this.pads = order.map((k, zone) => {
      const [w, mult] = sizes[k], zw = Math.floor(W / 3);
      const x = zone * zw + 2 + Math.floor(Math.random() * Math.max(1, zw - w - 4));
      const y = Math.round(clamp(this.ground[x + (w >> 1)], hi, lo));
      for (let i = x - 1; i <= x + w; i++) if (i >= 0 && i < W) this.ground[i] = y;
      return { x, w, y, mult };
    });
  },
  newShip() {
    const left = Math.random() < 0.5;
    this.ship = { x: this.W * (left ? 0.15 : 0.85), y: 9, vx: this.g * rand(1.6, 2.6) * (left ? 1 : -1), vy: 0, a: 0 };
    this.fuel = Math.max(this.fuel, 60);
    this.age = 0; this.landed = null; this.msg = ''; this.thrusting = false; this.flame = 0; this.sparks.clear();
  },
  input() {
    const t = new Set(this.touches.values());
    return { left: this.keys.left || t.has('left'), right: this.keys.right || t.has('right'), thrust: this.keys.thrust || t.has('thrust') };
  },
  // the three buttons under the field, in screen cells
  zones(sys) {
    const y = sys.rows - 1 - CTRL, third = Math.floor(sys.cols / 3);
    return [['left', 0, third, '◄ TURN'], ['thrust', third, sys.cols - third * 2, '▲ THRUST'], ['right', sys.cols - third, third, 'TURN ►']].map(([id, x, w, label]) => ({ id, x, y, w, label }));
  },
  buttonAt(sys, x, y) {
    const z = this.zones(sys).find((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + CTRL);
    return z ? z.id : null;
  },
  start(sys) { this.state = 'fly'; sfx.good(sys); },
  restart(sys) { this.newGame(); this.start(sys); },
  pause(sys) {
    if (this.state === 'fly') this.state = 'pause';
    else if (this.state === 'pause') this.state = 'fly';
    this.keys = {}; sfx.blip(sys);
  },
  next(sys) {
    if (this.age < 0.7) return;
    if (this.state === 'ready') this.start(sys);
    else if (this.state === 'pause') this.pause(sys);
    else if (this.state === 'landed') { this.level++; this.terrain(); this.newShip(); this.state = 'fly'; sfx.blip(sys, 660); }
    else if (this.state === 'crashed') { this.newShip(); this.state = 'fly'; sfx.blip(sys, 660); }
    else if (this.state === 'over') this.restart(sys);
  },
  key(sys, e) {
    if (e.ctrl || e.alt) return false;
    if (e.key === 'Escape') { toArcade(sys); return true; }
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (this.state === 'ready' && (KEYS[k] || k === 'Enter')) { this.start(sys); if (KEYS[k]) this.keys[KEYS[k]] = true; }
    else if (k === 'p') this.pause(sys);
    else if (k === 'r') this.restart(sys);
    else if (this.state === 'fly' && KEYS[k]) this.keys[KEYS[k]] = true;
    else if (k === 'Enter' || (k === ' ' && !e.repeat)) this.next(sys);
    else if (KEYS[k]) return true;
    else return false;
    return true;
  },
  keyup(sys, e) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (KEYS[k]) this.keys[KEYS[k]] = false;
  },
  pointer(sys, e) {
    if (e.type !== 'down') return;
    if (this.state === 'ready') this.start(sys);
    else if (this.state !== 'fly') this.next(sys);
  },
  // ship-local point to world
  world(px, py) {
    const s = this.ship, c = Math.cos(s.a), n = Math.sin(s.a);
    return [s.x + px * c - py * n, s.y + px * n + py * c];
  },
  groundAt(x) { return this.ground[((Math.round(x) % this.W) + this.W) % this.W]; },
  fly(sys, dt) {
    const s = this.ship, inp = this.input();
    const turn = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    if (turn) s.a = clamp(s.a + turn * 1.9 * dt, -Math.PI / 2, Math.PI / 2);
    else if (Math.abs(s.a) < 0.07) s.a = 0;
    this.thrusting = inp.thrust && this.fuel > 0;
    s.vy += this.g * dt;
    if (this.thrusting) {
      s.vx += Math.sin(s.a) * this.thrust * dt;
      s.vy -= Math.cos(s.a) * this.thrust * dt;
      this.fuel = Math.max(0, this.fuel - 5.5 * dt);
      if ((this.flame -= dt) <= 0) {
        this.flame = 0.07;
        sys.audio.beep(55 + Math.random() * 35, 0.08, 0.055);
        const [fx, fy] = this.world(0, 4);
        this.sparks.list.push({ x: fx + rand(-1, 1), y: fy, vx: s.vx - Math.sin(s.a) * 22 + rand(-4, 4), vy: s.vy + Math.cos(s.a) * 22, g: 0, life: rand(0.15, 0.35), ch: '.', color: Math.random() < 0.5 ? C.BYELLOW : C.BRED });
      }
    }
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (s.x < 0) s.x += this.W; else if (s.x >= this.W) s.x -= this.W;
    if (s.y < 4) { s.y = 4; s.vy = Math.max(0, s.vy); }
    if (this.fuel < 20 && this.fuel > 0 && (this.warn = (this.warn || 0) - dt) <= 0) { this.warn = 0.6; sys.audio.beep(1200, 0.06, 0.05); }
    // contact: feet first, then the hull
    const feet = [this.world(-4, 4), this.world(4, 4)];
    const touch = [...feet, this.world(0, 4), this.world(-3, 1), this.world(3, 1), this.world(-2, -4), this.world(2, -4), this.world(0, 1)]
      .some(([x, y]) => y >= this.groundAt(x));
    if (!touch) return;
    const pad = this.pads.find((p) => feet.every(([x]) => x >= p.x - 1.5 && x <= p.x + p.w + 0.5));
    let why = '';
    if (!pad) why = 'ROUGH GROUND';
    else if (s.vy > this.safeVy) why = 'TOO FAST';
    else if (Math.abs(s.vx) > this.safeVx) why = 'DRIFTING';
    else if (Math.abs(s.a) > 0.27) why = 'TILTED';
    if (why) return this.crash(sys, why);
    const soft = s.vy < this.safeVy * 0.45;
    const pts = pad.mult * (50 + Math.round(this.fuel / 2)) + (soft ? 50 : 0);
    this.score += pts; s.a = 0; s.y = pad.y - 4; s.vx = s.vy = 0;
    this.fuel = Math.min(100, this.fuel + 25 + pad.mult * 3);
    this.state = 'landed'; this.age = 0; this.landed = { pts, soft, mult: pad.mult }; this.thrusting = false;
    this.record = saveBest('lander', this.score) || this.record;
    this.sparks.burst(s.x - 5, s.y + 4, 8, { speed: 14, life: 0.5, chars: '.:', colors: [grey(14)], sy: 0.3 });
    this.sparks.burst(s.x + 5, s.y + 4, 8, { speed: 14, life: 0.5, chars: '.:', colors: [grey(14)], sy: 0.3 });
    sfx.win(sys);
  },
  crash(sys, why) {
    const s = this.ship;
    this.lives--; this.msg = why; this.age = 0; this.thrusting = false;
    this.state = this.lives > 0 ? 'crashed' : 'over';
    if (this.state === 'over') this.record = saveBest('lander', this.score) || this.record;
    const k = this.g * 9;
    this.sparks.burst(s.x, s.y, 46, { speed: k, life: 1.8, gravity: this.g * 9, chars: '/\\|-_=<>', colors: [C.BWHITE, C.WHITE, C.BYELLOW, C.BRED] });
    this.sparks.burst(s.x, s.y, 30, { speed: k * 0.6, life: 0.7, chars: '*#%@+', colors: [C.BYELLOW, C.BRED, C.RED] });
    sys.audio.tune([[140, 0.06], [70, 0.06], [180, 0.05], [55, 0.1], [90, 0.07], [45, 0.25]], 0.1);
    if (!sys.calm) sys.glitch(0.8, 0.4);
  },
  update(sys, dt) {
    this.age += dt;
    if (this.state === 'pause') return;
    if (this.state === 'fly') this.fly(sys, dt); else this.thrusting = false;
    this.sparks.step(dt);
    // debris stays on the ground
    for (const p of this.sparks.list) {
      if (p.g && p.y > this.groundAt(p.x) - 1) { p.y = this.groundAt(p.x) - 1; p.vy *= -0.35; p.vx *= 0.7; }
    }
  },
  frame(sys, dt) {
    this.update(sys, dt);
    const s = sys.scr;
    s.clear();
    const v = chrome(sys, 'LANDER', [['P', this.state === 'pause' ? 'PLAY' : 'PAUSE', () => this.pause(sys)], ['R', 'NEW', () => this.restart(sys)]]);
    escBar(sys);
    const d = this.dots, ship = this.ship;
    d.clear();
    // stars
    for (let i = 0; i < (this.W * this.H) / 700; i++) {
      const x = (i * 73 + 11) % this.W, y = (i * 47 + i * i * 13) % Math.floor(this.H * 0.6);
      if ((Math.sin(sys.t * 1.7 + i * 2.3) > -0.85)) d.set(x, y, i % 4 ? grey(8) : grey(16));
    }
    for (let x = 0; x < this.W; x++) {
      const top = Math.round(this.ground[x]);
      const prev = Math.round(this.ground[Math.max(0, x - 1)]);
      for (let y = top + 3; y < this.H; y++) if ((x + y * 3) % 7 === 0) d.set(x, y, grey(7));
      d.line(x, top, x, prev, C.GREEN);
    }
    for (const p of this.pads) for (let x = p.x; x < p.x + p.w; x++) { d.set(x, p.y, C.BYELLOW); d.set(x, p.y + 1, C.BYELLOW); }
    const alive = this.state !== 'crashed' && this.state !== 'over';
    if (alive) {
      const col = this.state === 'landed' ? C.BGREEN : C.BWHITE;
      for (let i = 1; i < HULL.length; i++) d.line(...this.world(...HULL[i - 1]), ...this.world(...HULL[i]), col);
      for (const [a, b] of LEGS) d.line(...this.world(...a), ...this.world(...b), col);
      d.line(...this.world(-1, -2), ...this.world(1, -2), C.BCYAN);
      if (this.thrusting) {
        const len = rand(4, 8);
        d.line(...this.world(-2, 2), ...this.world(rand(-1, 1), 2 + len), C.BYELLOW);
        d.line(...this.world(2, 2), ...this.world(rand(-1, 1), 2 + len), C.BRED);
      }
    }
    d.flush(v, 2);
    for (const p of this.pads) {
      const blink = this.state === 'fly' && sys.t % 1 < 0.15;
      let row = 2 + Math.floor((p.y + 4) / 4);
      if (row >= 2 + this.rows) row = 1 + Math.floor(p.y / 4); // no room under the pad
      v.text(Math.floor((p.x + p.w / 2) / 2) - 1, row, 'x' + p.mult, blink ? C.BWHITE : C.BYELLOW);
    }
    this.sparks.draw(v, (q) => [q.x / 2, 2 + q.y / 4]);

    // instruments
    const bar = sys.wide ? 20 : 10, n = Math.ceil(this.fuel / 100 * bar);
    v.text(1, 0, 'FUEL', C.GREEN);
    v.text(6, 0, '█'.repeat(n) + '░'.repeat(bar - n), this.fuel < 20 ? (sys.t % 0.5 < 0.25 ? C.BRED : C.RED) : C.BGREEN);
    v.text(8 + bar, 0, 'SCORE ' + this.score, C.BWHITE);
    if (sys.wide) v.text(20 + bar + 6, 0, 'BEST ' + Math.max(this.score, best('lander') || 0), C.GREEN);
    v.text(sys.wide ? 62 : 33, sys.wide ? 0 : 1, 'SHIP ' + this.lives, this.lives > 1 ? C.GREEN : C.BRED);
    const vx = Math.round(ship.vx / this.safeVx * 10), vy = Math.round(ship.vy / this.safeVy * 10);
    const alt = Math.max(0, Math.round(this.groundAt(ship.x) - ship.y - 4));
    // 10 is the landing limit
    v.text(1, 1, 'H ' + (vx < 0 ? '←' : '→') + String(Math.abs(vx)).padStart(2), Math.abs(vx) <= 10 ? C.BGREEN : C.BRED);
    v.text(8, 1, 'V ' + (vy < 0 ? '↑' : '↓') + String(Math.abs(vy)).padStart(2), vy <= 10 ? C.BGREEN : C.BRED);
    v.text(15, 1, 'TILT ' + String(Math.round(Math.abs(ship.a) * 180 / Math.PI)).padStart(2), Math.abs(ship.a) <= 0.27 ? C.BGREEN : C.BRED);
    v.text(24, 1, 'ALT ' + alt, C.GREY);

    const inp = this.input();
    for (const z of this.zones(sys)) {
      const on = inp[z.id];
      s.fill(z.x, z.y, z.w - 1, CTRL, ' ', C.BLACK, on ? C.BGREEN : grey(3));
      s.text(z.x + Math.floor((z.w - 1 - z.label.length) / 2), z.y + 1, z.label, on ? C.BLACK : C.BGREEN, -1);
    }

    const field = s.view(0, 3, sys.cols, this.rows);
    const hint = (c) => [c, this.age > 0.7 ? C.BGREEN : C.GREY];
    const go = sys.coarse ? 'TAP' : 'ENTER';
    if (this.state === 'ready') banner(field, [['LANDER', C.BWHITE], ['H V UNDER 10, TILT UNDER 16', C.GREEN], [sys.coarse ? 'HOLD THE BUTTONS' : '← → TURN   ↑ THRUST', C.BGREEN], hint(go + ': START')], Math.floor(this.rows * 0.4));
    else if (this.state === 'pause') banner(field, [['PAUSED', C.BWHITE]]);
    else if (this.state === 'landed') banner(field, [[this.landed.soft ? 'SOFT LANDING' : 'LANDED', C.BYELLOW], ['x' + this.landed.mult + '   +' + this.landed.pts, C.BWHITE], hint(go + ': NEXT')], Math.floor(this.rows * 0.3));
    else if (this.state === 'crashed' && this.age > 1) banner(field, [['CRASH', C.BRED], [this.msg, C.BWHITE], hint(go + ': AGAIN')], Math.floor(this.rows * 0.3));
    else if (this.state === 'over' && this.age > 1) banner(field, [['GAME OVER', C.BRED], [this.msg, C.WHITE], ['SCORE ' + this.score, C.BWHITE], [this.record ? 'NEW BEST' : 'BEST ' + (best('lander') || 0), C.BYELLOW], hint(go + ': NEW GAME')], Math.floor(this.rows * 0.35));
  },
};
