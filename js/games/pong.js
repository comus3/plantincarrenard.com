// Paddle and ball against the computer, first to 7. Lies down on wide screens,
// stands up (you at the bottom) on tall ones.
import { C, bigText, rgb, grey } from '../screen.js';
import { chrome } from '../ui.js';
import { Pix, Sparks, banner, best, saveBest, clamp, rand, toArcade, escBar, sfx } from './common.js';

const WIN = 7;
const BACK = { ArrowUp: 'neg', ArrowLeft: 'neg', w: 'neg', a: 'neg', z: 'neg', q: 'neg', ArrowDown: 'pos', ArrowRight: 'pos', s: 'pos', d: 'pos' };

export default {
  title: 'PONG', quietKeys: true, hideMouse: true,
  enter(sys) { this.sparks = new Sparks(); this.held = {}; this.layout(sys); this.reset(); },
  leave() { this.held = {}; },
  layout(sys) {
    const W = sys.cols, H = (sys.rows - 3) * 2;
    this.tall = H > W * 1.1;
    this.L = this.tall ? H : W;   // from paddle to paddle
    this.S = this.tall ? W : H;   // side to side
    this.len = Math.max(6, Math.round(this.S * 0.19));
    this.pix = new Pix(W, H);
  },
  resize(sys) {
    const L = this.L, S = this.S;
    this.layout(sys);
    if (!this.ball) return;
    const kl = this.L / L, ks = this.S / S, b = this.ball;
    b.a *= kl; b.va *= kl; b.c *= ks; b.vc *= ks; this.trail.length = 0;
    this.me *= ks; this.ai *= ks; this.target = null;
    if (this.state === 'play') this.state = 'pause';
  },
  reset() {
    this.score = [0, 0]; this.state = 'ready'; this.age = 0;
    this.me = this.S / 2; this.ai = this.S / 2; this.meVel = 0; this.target = null;
    this.flash = [0, 0]; this.shake = 0; this.record = false; this.trail = [];
    this.sparks.clear();
    this.park(1);
  },
  park(dir) {
    this.ball = { a: this.L / 2, c: this.S / 2, va: 0, vc: 0 };
    this.serveDir = dir; this.trail = []; this.hits = 0; this.aiErr = 0; this.aiWait = 0;
  },
  serve(sys) {
    const ang = rand(0.25, 0.65) * (Math.random() < 0.5 ? -1 : 1), sp = this.L * 0.58;
    this.ball.va = Math.cos(ang) * sp * this.serveDir; this.ball.vc = Math.sin(ang) * sp;
    if (this.serveDir > 0) this.think();
    this.state = 'play';
    sfx.blip(sys, 520, 0.08);
  },
  think() {
    const b = this.ball, pressure = Math.hypot(b.va, b.vc) / (this.L * 0.6);
    this.aiErr = (Math.random() - Math.random()) * this.len * 0.72 * pressure;
    this.aiWait = rand(0.08, 0.2);
  },
  restart(sys) { this.reset(); this.start(sys); },
  start(sys) { this.state = 'serve'; this.age = 0; sfx.good(sys); },
  pause(sys) {
    if (this.state === 'play' || this.state === 'serve') { this.was = this.state; this.state = 'pause'; }
    else if (this.state === 'pause') this.state = this.was || 'play';
    sfx.blip(sys);
  },
  go(sys) {
    if (this.state === 'ready') this.start(sys);
    else if (this.state === 'pause') this.pause(sys);
    else if (this.state === 'over' && this.age > 0.7) this.restart(sys);
    else if (this.state === 'serve') this.age = 9;
  },
  key(sys, e) {
    if (e.ctrl || e.alt) return false;
    if (e.key === 'Escape') { toArcade(sys); return true; }
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (BACK[k]) { this.held[BACK[k]] = true; this.target = null; if (this.state === 'ready') this.start(sys); }
    else if (k === 'p') this.pause(sys);
    else if (k === ' ' || k === 'Enter') { if (k === ' ' && (this.state === 'play')) this.pause(sys); else this.go(sys); }
    else if (k === 'r') this.restart(sys);
    else return false;
    return true;
  },
  keyup(sys, e) {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (BACK[k]) this.held[BACK[k]] = false;
  },
  pointer(sys, e) {
    // field pixel under the finger, then across the field
    this.target = this.tall ? e.fx : (e.fy - 2) * 2;
    if (e.type === 'down') this.go(sys);
  },
  point(sys, who) {
    this.score[who]++;
    this.flash[who] = 1; this.shake = sys.calm ? 0 : 0.3;
    const b = this.ball;
    this.sparks.burst(who === 0 ? this.L - 1 : 1, b.c, 36, { speed: this.L * 0.5, life: 0.7, colors: who === 0 ? [C.BGREEN, C.BWHITE] : [C.BRED, C.BYELLOW] });
    if (who === 0) sfx.good(sys); else sfx.bad(sys);
    if (this.score[who] >= WIN) {
      this.state = 'over'; this.age = 0;
      if (who === 0) { this.record = saveBest('pong', WIN - this.score[1]); sfx.win(sys); } else sfx.lose(sys);
      this.park(1);
    } else {
      this.park(who === 0 ? -1 : 1);
      this.state = 'serve'; this.age = 0;
    }
  },
  physics(sys, dt) {
    const b = this.ball, L = this.L, S = this.S, half = this.len / 2;
    // computer
    let goal = S / 2, top = S * 0.3;
    if (b.va > 0) {
      top = S * 0.82;
      if ((this.aiWait -= dt) <= 0) {
        const t = (L - 4 - b.a) / b.va, span = S - 2;
        let c = (b.c - 1 + b.vc * t) % (span * 2);
        if (c < 0) c += span * 2;
        if (c > span) c = span * 2 - c;
        goal = c + 1 + this.aiErr;
      } else goal = this.ai;
    }
    this.ai = clamp(this.ai + clamp(goal - this.ai, -top * dt, top * dt), half, S - half);
    // ball
    const pa = b.a;
    b.a += b.va * dt; b.c += b.vc * dt;
    if (b.c < 1) { b.c = 2 - b.c; b.vc = -b.vc; sfx.blip(sys, 220, 0.03); }
    if (b.c > S - 1) { b.c = 2 * (S - 1) - b.c; b.vc = -b.vc; sfx.blip(sys, 220, 0.03); }
    if (b.va < 0 && pa >= 4 && b.a < 4 && Math.abs(b.c - this.me) <= half + 1) this.bounce(sys, this.me, 1, this.meVel);
    else if (b.va > 0 && pa <= L - 4 && b.a > L - 4 && Math.abs(b.c - this.ai) <= half + 1) this.bounce(sys, this.ai, -1, 0);
    if (b.a < -1) this.point(sys, 1);
    else if (b.a > L + 1) this.point(sys, 0);
  },
  bounce(sys, pad, dir, vel) {
    const b = this.ball;
    const off = clamp((b.c - pad) / (this.len / 2 + 0.5), -1, 1);
    const ang = clamp(off * 0.98 + clamp(vel / this.S, -1.5, 1.5) * 0.18, -1.12, 1.12);
    const sp = Math.min(this.L * 1.45, Math.hypot(b.va, b.vc) * 1.055 + this.L * 0.008);
    b.va = Math.cos(ang) * sp * dir; b.vc = Math.sin(ang) * sp;
    b.a = dir > 0 ? 4 : this.L - 4;
    this.hits++;
    this.sparks.burst(b.a, b.c, 6, { speed: this.L * 0.25, life: 0.25, chars: '.+', colors: [C.BWHITE, C.BCYAN] });
    sfx.blip(sys, dir > 0 ? 660 + Math.abs(off) * 330 : 440, 0.05);
    if (dir > 0) this.think();
  },
  update(sys, dt) {
    this.age += dt;
    this.flash[0] = Math.max(0, this.flash[0] - dt); this.flash[1] = Math.max(0, this.flash[1] - dt);
    this.shake = Math.max(0, this.shake - dt);
    if (this.state === 'pause') return;
    this.sparks.step(dt);
    const half = this.len / 2, old = this.me;
    // on a standing field "negative" is left; lying down it is up
    const dir = (this.held.pos ? 1 : 0) - (this.held.neg ? 1 : 0);
    if (dir) this.me += dir * this.S * 1.25 * dt;
    else if (this.target !== null) { const m = this.S * 4 * dt; this.me += clamp(this.target - this.me, -m, m); }
    this.me = clamp(this.me, half, this.S - half);
    if (dt > 0) this.meVel = (this.me - old) / dt;
    if (this.state === 'serve' && this.age > 0.9) this.serve(sys);
    if (this.state === 'play') {
      const n = Math.max(1, Math.ceil(dt * 240));
      for (let i = 0; i < n && this.state === 'play'; i++) this.physics(sys, dt / n);
      this.trail.unshift({ a: this.ball.a, c: this.ball.c, age: 0 });
      for (const t of this.trail) t.age += dt;
      this.trail = this.trail.filter((t) => t.age < 0.12);
    }
  },
  // field coordinates (along, across) to pixels
  xy(a, c) { return this.tall ? [c, this.L - a] : [a, c]; },
  rect(a, c, da, dc, col) {
    if (this.tall) this.pix.rect(Math.round(c), Math.round(this.L - a - da), Math.round(dc), da, col);
    else this.pix.rect(Math.round(a), Math.round(c), da, Math.round(dc), col);
  },
  frame(sys, dt) {
    this.update(sys, dt);
    const s = sys.scr;
    s.clear();
    const v = chrome(sys, 'PONG', [['P', this.state === 'pause' ? 'PLAY' : 'PAUSE', () => this.pause(sys)], ['R', 'NEW', () => this.restart(sys)]]);
    escBar(sys);
    const b = best('pong');
    v.text(1, 0, 'YOU ' + this.score[0], C.BGREEN);
    v.text(8, 0, 'CPU ' + this.score[1], C.BRED);
    v.text(16, 0, 'TO ' + WIN, C.GREY);
    if (b !== null) v.text(23, 0, 'BEST ' + WIN + '-' + (WIN - b), C.GREEN);
    const p = this.pix, L = this.L, S = this.S;
    p.clear();
    for (let c = 1; c < S; c += 4) this.rect(L / 2 - 0.5, c, 1, 2, grey(6));
    this.trail.forEach((t, i) => { if (i) this.rect(t.a - 1, t.c - 1, 2, 2, t.age < 0.05 ? grey(11) : grey(6)); });
    this.rect(2, this.me - this.len / 2, 2, this.len, C.BGREEN);
    this.rect(L - 4, this.ai - this.len / 2, 2, this.len, C.BRED);
    const ball = this.ball;
    const blink = this.state === 'serve' && sys.t % 0.24 < 0.12;
    if (this.state !== 'over' && !blink) this.rect(ball.a - 1, ball.c - 1, 2, 2, C.BWHITE);
    const jig = this.shake > 0 ? Math.round(rand(-1, 1)) : 0;
    p.flush(v, jig, 1);
    // big score in the middle of the field, under the action
    const mid = 1 + ((p.h / 2) >> 1);
    [0, 1].forEach((who) => {
      const rows = bigText(sys.font8, String(this.score[who]));
      const x = this.tall ? (v.cols >> 1) - 2 : (v.cols >> 1) - 9 + who * 14;
      const y = this.tall ? mid + (who === 0 ? 2 : -6) : 2;
      const col = this.flash[who] > 0 && sys.t % 0.2 < 0.1 ? C.BWHITE : who === 0 ? rgb(0, 3, 0) : rgb(3, 0, 0);
      rows.forEach((line, r) => [...line].forEach((ch, i) => { if (ch !== ' ') v.put(x + i + jig, y + r, ch, col, 0); }));
    });
    this.sparks.draw(v, (q) => { const [x, y] = this.xy(q.x, q.y); return [x, 1 + y / 2]; });
    if (this.state === 'ready') banner(v, [['PONG', C.BWHITE], ['FIRST TO ' + WIN, C.GREEN], [sys.coarse ? 'TAP, THEN DRAG' : this.tall ? 'ENTER / ← →' : 'ENTER / ↑ ↓', C.BGREEN]], Math.floor(v.rows * 0.5));
    else if (this.state === 'pause') banner(v, [['PAUSED', C.BWHITE]]);
    else if (this.state === 'over') {
      const won = this.score[0] >= WIN;
      banner(v, [[won ? 'YOU WIN' : 'CPU WINS', won ? C.BYELLOW : C.BRED], [this.score[0] + ' - ' + this.score[1], C.BWHITE], ...(this.record && won ? [['NEW BEST', C.BYELLOW]] : []), [sys.coarse ? 'TAP: AGAIN' : 'ENTER: AGAIN', this.age > 0.7 ? C.BGREEN : C.GREY]]);
    }
  },
};
