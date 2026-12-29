// Small immediate-mode UI pieces shared by the screens.
import { C } from './screen.js';

const pad2 = (n) => String(n).padStart(2, '0');
export const clock = () => { const d = new Date(); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };

// a clickable label; returns x after it
export function button(sys, x, y, label, fn, fg = C.BLACK, bg = C.GREEN) {
  const w = [...label].length + 2;
  const hover = sys.hot(x, y, w, 1, fn);
  sys.scr.text(x, y, ' ' + label + ' ', hover ? C.BLACK : fg, hover ? C.BWHITE : bg);
  return x + w;
}

// title bar on top, key bar at the bottom; returns the view between them
export function chrome(sys, title, keys = []) {
  const s = sys.scr, W = s.cols, H = s.rows;
  s.fill(0, 0, W, 1, ' ', C.BLACK, C.GREEN);
  s.text(1, 0, 'PC-1', C.BLACK, C.GREEN);
  s.text(6, 0, '▌', C.GREEN, C.BLACK);
  s.text(7, 0, ' ' + title + ' ', C.BGREEN, C.BLACK);
  s.text(8 + [...title].length + 1, 0, '▐', C.GREEN, C.BLACK);
  s.text(W - 6, 0, clock(), C.BLACK, C.GREEN);
  s.fill(0, H - 1, W, 1, ' ', C.GREEN, C.BLACK);
  let x = 0;
  const all = sys.appName === 'home' ? keys : [['ESC', 'BACK', () => sys.back()], ...keys];
  for (const [k, label, fn] of all) {
    const w = [...k].length + [...label].length + 3;
    if (x + w > W) break;
    const hover = sys.hot(x, H - 1, w, 1, fn || (() => {}));
    s.text(x, H - 1, ' ' + k + ' ', C.BLACK, hover ? C.BWHITE : C.GREEN);
    s.text(x + [...k].length + 2, H - 1, label + ' ', hover ? C.BWHITE : C.GREEN, C.BLACK);
    x += w + 1;
  }
  return s.view(0, 1, W, H - 2);
}

// vertical list with a selection bar; items: [{label, hint?}]; returns nothing, calls pick(i)
export function menu(sys, v, x, y, items, sel, pick, hover) {
  let w = 0;
  for (const it of items) w = Math.max(w, [...it.label].length);
  w += 4;
  items.forEach((it, i) => {
    const on = i === sel;
    const h = sys.hot(v.ox + x, v.oy + y + i, w, 1, () => pick(i));
    if (h && hover) hover(i);
    v.text(x, y + i, (on ? '▶ ' : '  ') + it.label.padEnd(w - 2), on ? C.BLACK : C.BGREEN, on ? C.BGREEN : C.BLACK);
  });
  return w;
}

// scroll position kept inside bounds
export const clampScroll = (pos, total, visible) => Math.max(0, Math.min(Math.max(0, total - visible), pos));

export function scrollbar(v, x, y, h, pos, total) {
  if (total <= h) return;
  const size = Math.max(1, Math.round(h * h / total)), at = Math.round((h - size) * pos / (total - h));
  for (let i = 0; i < h; i++) v.put(x, y + i, i >= at && i < at + size ? '█' : '░', C.GREEN, C.BLACK);
}

// Scrollable text that types itself in. Lines: { t, fg, url } or plain strings.
export class Pager {
  constructor(speed = 900) { this.lines = []; this.scroll = 0; this.shown = 0; this.speed = speed; this.total = 0; this.drag = null; this.h = 1; }
  set(lines, keep = false) {
    this.lines = lines.map((l) => (typeof l === 'string' ? { t: l } : l));
    this.total = this.lines.reduce((n, l) => n + [...l.t].length + 1, 0);
    if (!keep) { this.scroll = 0; this.shown = 0; } else this.shown = Math.min(this.shown, this.total);
  }
  get done() { return this.shown >= this.total; }
  finish() { this.shown = this.total; }
  move(d) { this.scroll = clampScroll(this.scroll + d, this.lines.length, this.h); }
  key(e) {
    if (!this.done && (e.key === ' ' || e.key === 'Enter')) { this.finish(); return true; }
    if (e.key === 'ArrowDown' || e.key === 'j') this.move(1);
    else if (e.key === 'ArrowUp' || e.key === 'k') this.move(-1);
    else if (e.key === 'PageDown' || e.key === ' ') this.move(this.h - 1);
    else if (e.key === 'PageUp') this.move(-(this.h - 1));
    else if (e.key === 'Home') this.scroll = 0;
    else if (e.key === 'End') this.move(1e6);
    else return false;
    return true;
  }
  wheel(dir) { this.move(dir * 2); }
  pointer(e) {
    if (e.type === 'down') this.drag = { y: e.fy, scroll: this.scroll, moved: false };
    else if (e.type === 'move' && this.drag) {
      const d = Math.round(this.drag.y - e.fy);
      if (d) this.drag.moved = true;
      this.scroll = clampScroll(this.drag.scroll + d, this.lines.length, this.h);
    } else if (e.type === 'up') this.drag = null;
  }
  draw(sys, v, dt) {
    this.h = v.rows;
    this.shown = Math.min(this.total, this.shown + this.speed * dt);
    this.scroll = clampScroll(this.scroll, this.lines.length, this.h);
    // characters before the first visible line count as already typed
    let seen = 0;
    for (let i = 0; i < this.scroll && i < this.lines.length; i++) seen += [...this.lines[i].t].length + 1;
    if (this.shown < seen) this.shown = seen;
    const w = v.cols - 1;
    for (let r = 0; r < this.h; r++) {
      const l = this.lines[this.scroll + r];
      if (!l) break;
      const chars = [...l.t], left = Math.floor(this.shown - seen), n = Math.max(0, Math.min(chars.length, left));
      seen += chars.length + 1;
      if (left < 0) break;
      if (!chars.length) continue;
      let fg = l.fg ?? C.GREEN;
      if (l.url) {
        const lead = l.t.length - l.t.trimStart().length, tw = l.t.trim().length;
        if (sys.hot(v.ox + lead, v.oy + r, tw, 1, () => openURL(l.url))) fg = C.BWHITE;
      }
      v.text(0, r, chars.slice(0, n).join(''), fg);
      if (n < chars.length) v.put(n, r, '█', C.BGREEN);
    }
    scrollbar(v, w, 0, this.h, this.scroll, this.lines.length);
  }
}

// Run fn inside a gesture the browser accepts. Screen regions fire on press, and a
// touch press does not count for pop-ups or the clipboard: wait for the click that follows.
export function onGesture(fn) {
  const ua = navigator.userActivation;
  if (ua && !ua.isActive) window.addEventListener('click', fn, { once: true });
  else fn();
}
export function openURL(url) {
  onGesture(() => { if (url.startsWith('mailto:')) location.href = url; else window.open(url, '_blank', 'noopener'); });
}
