// Aquarium: fish, bubbles, weed and sand. The pointer scares them, a click feeds them.
import { rgb, grey } from '../screen.js';

// all art faces right; the left-facing copy is mirrored from it
const FLIP = { '<': '>', '>': '<', '(': ')', ')': '(', '/': '\\', '\\': '/', '[': ']', ']': '[', '{': '}', '}': '{', '`': '´', '´': '`' };
const mirror = (art) => {
  const w = Math.max(...art.map((l) => l.length));
  return art.map((l) => [...l.padEnd(w)].reverse().map((c) => FLIP[c] || c).join(''));
};
const fishType = (art, body, trim, speed, size) => {
  const w = Math.max(...art.map((l) => l.length));
  const right = art.map((l) => l.padEnd(w));
  return { w, h: art.length, art: [right, mirror(right)], body, trim, speed, size };
};

const BIG = fishType([
  ' __         /|___',
  ' \\ `.___.--´     `--.__',
  '  >     ))   (      O  >',
  ' / .´¯¯¯`--.__   __.--´',
  ' ¯¯          \\|¯¯',
], rgb(2, 4, 5), rgb(0, 2, 4), 4, 3);
const ANGEL = fishType([
  '      /|',
  '|\\   / |_',
  '| \\_´    `.',
  '|  _  (( o >',
  '| / `.   .´',
  '|/   \\ |¯',
  '      \\|',
], rgb(5, 4, 1), rgb(5, 2, 0), 3, 3);
const GOLD = fishType([
  '\\`.   _|\\_',
  ' \\ `.´    `.',
  '  >   ))  o >',
  ' / .´`.__.´',
  '/.´   ´´',
], rgb(5, 2, 0), rgb(5, 4, 0), 5, 2);
const PUFF = fishType([
  '   .\'|\'|.',
  '>=(  ·  o)',
  '   `.|.|.´',
], rgb(4, 5, 1), rgb(3, 3, 0), 3, 2);
const STRIPE = fishType([
  ' |\\  ___',
  ' | >´|||o`>',
  ' |/  ¯¯¯',
], rgb(5, 1, 3), 15, 7, 1);
const COD = fishType(['><(((º>'], rgb(5, 3, 3), rgb(4, 1, 1), 6, 0);
const TETRA = fishType(['><{{°>'], rgb(1, 5, 3), rgb(0, 3, 2), 7, 0);
const TINY = fishType(['><>'], rgb(5, 5, 2), rgb(4, 3, 0), 9, 0);

const CRAB = [['(\\/) °° (\\/)', '  \\_(__)_/', '  /´    `\\'], ['(|)  °°  (|)', '  \\_(__)_/', '  <´    `>']];
const JELLY = [['.-"""-.', '(  · ·  )', ' ¯¯¯¯¯¯¯'], [' .-"-. ', '( · · )', ' ¯¯¯¯¯ ']];
const rnd = (a, b) => a + Math.random() * (b - a);

export default {
  id: 'fish', title: 'AQUARIUM',
  init(v) {
    const W = this.W = v.cols, H = this.H = v.rows;
    this.floor = H - (H > 20 ? 3 : 2);
    let types;
    if (H >= 24 && W >= 60) types = [BIG, ANGEL, GOLD, PUFF, STRIPE, GOLD, COD, TETRA, TINY, TINY, TINY, COD];
    else if (H >= 24) types = [ANGEL, GOLD, PUFF, STRIPE, COD, TETRA, TINY, TINY, TINY];
    else if (H >= 13) types = [GOLD, PUFF, STRIPE, COD, TETRA, TINY, TINY];
    else types = [STRIPE, COD, TETRA, TINY, TINY];
    this.fish = types.map((type, i) => {
      const dir = i % 2 ? -1 : 1;
      const lane = ((i * 5) % types.length + 0.5) / types.length;
      return {
        type, x: ((i * 0.381966) % 1) * Math.max(1, W - type.w), y: 1 + lane * Math.max(1, this.floor - type.h - 1),
        vx: dir * type.speed * rnd(0.7, 1.2), vy: 0, dir, home: lane, cruise: rnd(0.7, 1.2), phase: rnd(0, 9), scare: 0, turnIn: rnd(4, 14),
      };
    });
    this.bubbles = [];
    this.food = [];
    const nw = Math.max(3, Math.round(W / 8));
    this.weeds = Array.from({ length: nw }, (_, i) => ({
      x: Math.round((i + rnd(0.1, 0.9)) * W / nw), h: Math.max(2, Math.round(rnd(0.12, i % 3 ? 0.3 : 0.5) * H)),
      phase: rnd(0, 7), col: [rgb(0, 3, 0), rgb(0, 4, 1), rgb(1, 3, 0), rgb(0, 2, 1)][i % 4],
    }));
    this.sand = new Uint8Array(W * 3);
    for (let i = 0; i < this.sand.length; i++) this.sand[i] = (Math.random() * 16) | 0;
    this.crab = { x: W * 0.6, dir: -1 };
    this.was = false; this.pend = null;
  },

  pointer(e) { if (e.type === 'down') this.pend = { x: e.fx, y: e.fy }; },

  frame(v, t, dt, ptr) {
    if (v.cols !== this.W || v.rows !== this.H) this.init(v);
    const { W, H, floor } = this;
    dt = Math.min(dt, 0.05);
    const click = this.pend || (ptr.down && !this.was ? { x: ptr.fx, y: ptr.fy } : null);
    this.was = ptr.down; this.pend = null;
    if (click && this.food.length < 12) this.food.push({ x: click.x, y: Math.max(1, click.y), phase: rnd(0, 7), rest: 0 });

    this.water(v, t);
    for (let i = 0; i < this.weeds.length; i += 2) this.weed(v, t, this.weeds[i]);
    this.ground(v, t, dt);
    if (H >= 18) this.jelly(v, t);

    for (const f of this.food) {
      if (f.y < floor - 0.2) { f.y += dt * Math.max(1.4, H * 0.07); f.x += Math.sin(t * 3 + f.phase) * dt * 1.5; } else f.rest += dt;
    }
    this.food = this.food.filter((f) => f.rest < 6 && !f.eaten);

    for (const f of this.fish) { this.swim(f, t, dt, ptr); this.drawFish(v, f); }
    for (let i = 1; i < this.weeds.length; i += 2) this.weed(v, t, this.weeds[i]);

    for (const f of this.food) v.put(f.x, f.y, '•', rgb(5, 3, 1), this.bgAt(f.y));

    if (Math.random() < dt * 1.2) {
      const w = this.weeds[(Math.random() * this.weeds.length) | 0];
      this.bubbles.push({ x: w.x + 1, y: floor - 1, s: rnd(0.6, 1.4), phase: rnd(0, 7) });
    }
    for (const b of this.bubbles) {
      b.y -= dt * (2 + H * 0.08) * b.s;
      const x = b.x + Math.sin(t * 2.5 + b.phase) * 0.8;
      const age = (floor - b.y) / floor;
      if (b.y >= 1) v.put(x, b.y, age < 0.3 ? '.' : age < 0.6 ? '°' : b.s > 1 ? 'O' : 'o', rgb(3, 5, 5), this.bgAt(b.y));
    }
    this.bubbles = this.bubbles.filter((b) => b.y >= 1);

    if (ptr.inside && H > 10 && W > 30 && !this.food.length && t % 10 < 4) v.right(floor + 1, ' click to feed ', rgb(5, 5, 4), rgb(2, 1, 0), 1);
  },

  bgAt() {
    return rgb(0, 0, 1);
  },

  water(v, t) {
    const { W, H } = this;
    for (let y = 0; y < H; y++) {
      const bg = this.bgAt(y);
      for (let x = 0; x < W; x++) {
        let ch = 32, fg = 0;
        // slanting shafts of light near the top
        if (y > 0 && y < this.floor * 0.7) {
          const s = Math.sin((x + y * 1.2) * 0.23 + t * 0.35) + Math.sin((x + y * 1.2) * 0.09 - t * 0.21);
          if (s > 1.45) { ch = 0x2591; fg = y < H * 0.3 ? rgb(0, 1, 2) : rgb(0, 0, 2); }
        }
        v.put(x, y, ch, fg, bg);
      }
    }
    for (let x = 0; x < W; x++) {
      const s = Math.sin(x * 0.5 + t * 2) + Math.sin(x * 0.21 - t * 1.3);
      v.put(x, 0, s > 0.5 ? '~' : s > -0.6 ? '-' : '_', s > 0.5 ? rgb(2, 4, 5) : rgb(0, 2, 3), this.bgAt(0));
    }
  },

  weed(v, t, w) {
    for (let j = 0; j < w.h; j++) {
      const sway = Math.sin(t * 1.3 + w.phase + j * 0.55) * Math.min(1.6, j * 0.25);
      const next = Math.sin(t * 1.3 + w.phase + (j + 1) * 0.55) * Math.min(1.6, (j + 1) * 0.25);
      const y = this.floor - 1 - j;
      v.put(Math.round(w.x + sway), y, next > sway + 0.15 ? '/' : next < sway - 0.15 ? '\\' : j % 2 ? '(' : ')', w.col, this.bgAt(y));
      if (j % 3 === 1 && j < w.h - 1) v.put(Math.round(w.x + sway) + (j % 2 ? 1 : -1), y, j % 2 ? '´' : '`', w.col, this.bgAt(y));
    }
  },

  ground(v, t, dt) {
    const { W, H, floor, sand } = this;
    for (let y = floor; y < H; y++) {
      const d = y - floor;
      for (let x = 0; x < W; x++) {
        const n = sand[(d % 3) * W + x];
        const dune = Math.sin(x * 0.17) + Math.sin(x * 0.07 + 2);
        if (d === 0) v.put(x, y, dune > 0.7 ? '▄' : n < 2 ? 'o' : n < 6 ? '.' : n < 8 ? ':' : '_', dune > 0.7 ? rgb(3, 2, 0) : n < 2 ? grey(12) : rgb(4, 3, 1), this.bgAt(y));
        else v.put(x, y, n < 5 ? '.' : n < 8 ? ':' : n < 9 ? '°' : n < 10 ? '·' : ' ', n === 8 ? rgb(5, 5, 4) : rgb(4, 3, 1), rgb(2, 1, 0));
      }
    }
    // treasure chest
    if (H >= 14 && W >= 36) {
      const x = Math.round(W * 0.2), open = t % 7 < 1.6;
      const bg = this.bgAt(floor - 2);
      if (open) {
        v.text(x, floor - 3, ' ______', rgb(4, 2, 0), bg);
        v.text(x, floor - 2, '/_____/', rgb(4, 2, 0), bg);
        v.text(x, floor - 1, '|$o$*$|', 11, bg);
        if (Math.random() < dt * 8 && this.bubbles.length < 60) this.bubbles.push({ x: x + rnd(1, 5), y: floor - 3, s: rnd(0.8, 1.5), phase: rnd(0, 7) });
      } else {
        v.text(x, floor - 2, ' _____ ', rgb(4, 2, 0), bg);
        v.text(x, floor - 1, '|__¤__|', rgb(4, 2, 0), bg);
      }
    }
    const c = this.crab, art = CRAB[((t * 4) | 0) % 2], w = 12;
    if (W >= 30) {
      c.x += c.dir * dt * (Math.sin(t * 0.7) > -0.2 ? 3 : 0);
      if (c.x < 1) c.dir = 1;
      if (c.x > W - w - 1) c.dir = -1;
      const rows = H >= 20 ? 3 : 1;
      for (let j = 0; j < rows; j++) this.stamp(v, Math.round(c.x), H - rows + j, art[j], rgb(5, 1, 0), 15, -1);
    }
  },

  // draws a line of art, skipping the blanks around the shape
  stamp(v, x, y, line, col, eye, bg, trim = col) {
    if (y < 0 || y >= this.H) return;
    let a = 0, b = line.length - 1;
    while (a <= b && line[a] === ' ') a++;
    while (b >= a && line[b] === ' ') b--;
    for (let i = a; i <= b; i++) {
      const ch = line[i], X = x + i;
      if (X < 0 || X >= this.W) continue;
      const fg = ch === 'o' || ch === 'O' || ch === '°' || ch === 'º' ? eye : ch === '(' || ch === ')' || ch === '|' ? trim : col;
      v.put(X, y, ch, fg, bg >= 0 ? bg : y >= this.floor ? rgb(2, 1, 0) : this.bgAt(y));
    }
  },

  jelly(v, t) {
    const { W, H } = this;
    const beat = (t * 0.7) % 1;
    const x = Math.round(W * 0.78 + Math.sin(t * 0.17) * W * 0.12);
    const y = Math.round(H * 0.3 + Math.sin(t * 0.29) * H * 0.14 - (beat < 0.4 ? 1 : 0));
    const art = JELLY[beat < 0.4 ? 1 : 0];
    for (let j = 0; j < 3; j++) this.stamp(v, x, y + j, art[j], rgb(5, 2, 5), 15, -1);
    for (let j = 0; j < 4; j++) for (let i = 1; i < 7; i += 2) {
      const s = Math.sin(t * 4 - j * 1.2 + i);
      v.put(x + i + (s > 0.5 ? 1 : 0), y + 3 + j, s > 0 ? ')' : '(', j < 2 ? rgb(4, 1, 4) : rgb(2, 0, 3), this.bgAt(y + 3 + j));
    }
  },

  swim(f, t, dt, ptr) {
    const { W, H, floor } = this, ty = f.type;
    const cx = f.x + ty.w / 2, cy = f.y + ty.h / 2;
    const mouthX = f.x + (f.dir > 0 ? ty.w - 1 : 0);
    let ax = 0, ay = 0, boost = 1;

    let best = null, bd = Math.max(20, W * 0.7);
    for (const p of this.food) {
      if (p.eaten) continue;
      const d = Math.hypot(p.x - cx, (p.y - cy) * 2);
      if (d < bd) { bd = d; best = p; }
    }
    const pdx = cx - ptr.fx, pdy = (cy - ptr.fy) * 2;
    const reach = Math.max(9, Math.min(W * 0.22, 16)) + ty.w * 0.3;
    const pd = ptr.inside ? Math.hypot(pdx, pdy) : 1e9;
    if (pd < reach) f.scare = 1;
    f.scare = Math.max(0, f.scare - dt * 1.3);

    if (pd < reach) {
      const k = (1 - pd / reach) * 130 / (pd + 0.1);
      ax += pdx * k; ay += pdy * k * 0.5;
      boost = 3.5;
    } else if (best) {
      const dx = best.x - mouthX, dy = best.y - cy;
      const want = Math.abs(best.x - cx) < ty.w / 2 ? (best.x > cx ? 1 : -1) * 2 : Math.sign(dx) * ty.speed * 1.8;
      ax += (want - f.vx) * 4;
      ay += (Math.max(-8, Math.min(8, dy * 3)) - f.vy) * 5;
      boost = 2;
      if (Math.abs(dx) < 1.8 && Math.abs(dy) < ty.h / 2 + 0.6) {
        best.eaten = true;
        for (let i = 0; i < 3; i++) this.bubbles.push({ x: mouthX + rnd(-1, 1), y: Math.max(1, cy - i * 0.6), s: rnd(0.8, 1.4), phase: rnd(0, 7) });
      }
    } else {
      f.turnIn -= dt;
      if (f.turnIn < 0) { f.turnIn = rnd(6, 18); f.home = Math.random(); if (Math.random() < 0.35) f.vx = -f.vx * 0.6; }
      const want = (f.vx >= 0 ? 1 : -1) * ty.speed * f.cruise;
      ax += (want - f.vx) * 1.2;
      const hy = 1 + f.home * Math.max(1, floor - ty.h - 1) + Math.sin(t * 0.8 + f.phase) * 1.2;
      ay += (hy - f.y) * 0.6 - f.vy * 1.5;
    }
    f.vx += ax * dt; f.vy += ay * dt;
    const max = ty.speed * boost * 1.3;
    if (Math.abs(f.vx) > max) f.vx += (Math.sign(f.vx) * max - f.vx) * Math.min(1, dt * 4);
    f.vy = Math.max(-9, Math.min(9, f.vy));
    f.x += f.vx * dt; f.y += f.vy * dt;
    // walls
    const over = Math.min(4, ty.w * 0.3);
    if (f.x < -over) { f.x = -over; f.vx = Math.abs(f.vx); }
    if (f.x > W - ty.w + over) { f.x = W - ty.w + over; f.vx = -Math.abs(f.vx); }
    if (f.y < 1) { f.y = 1; f.vy = Math.abs(f.vy) * 0.5; }
    if (f.y > floor - ty.h) { f.y = Math.max(1, floor - ty.h); f.vy = -Math.abs(f.vy) * 0.5; }
    if (f.vx > 0.8) f.dir = 1; else if (f.vx < -0.8) f.dir = -1;
  },

  drawFish(v, f) {
    const ty = f.type, art = ty.art[f.dir > 0 ? 0 : 1];
    const x = Math.round(f.x), y = Math.round(f.y);
    for (let j = 0; j < ty.h; j++) this.stamp(v, x, y + j, art[j], ty.body, 15, -1, ty.trim);
  },
};
