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
