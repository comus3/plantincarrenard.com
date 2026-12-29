// Text-mode screen: a grid of cells (glyph, fg, bg) rasterized into an RGBA
// framebuffer with the Unscii bitmap font. Everything the site shows is drawn here.

export const CW = 8, CH = 16;

// colour indices: 0-7 normal, 8-15 bright, 16-231 6x6x6 cube, 232-255 grey ramp
export const C = {
  BLACK: 0, RED: 1, GREEN: 2, YELLOW: 3, BLUE: 4, MAGENTA: 5, CYAN: 6, WHITE: 7,
  GREY: 8, BRED: 9, BGREEN: 10, BYELLOW: 11, BBLUE: 12, BMAGENTA: 13, BCYAN: 14, BWHITE: 15,
};

const BASE16 = [
  [0, 0, 0], [196, 48, 40], [51, 199, 72], [214, 160, 40], [48, 84, 200], [176, 70, 190], [48, 180, 190], [190, 196, 186],
  [86, 92, 88], [255, 96, 80], [110, 255, 130], [255, 226, 96], [104, 140, 255], [240, 120, 255], [110, 240, 250], [255, 255, 246],
];

function buildPalette() {
  const p = new Uint8Array(256 * 3);
  for (let i = 0; i < 16; i++) p.set(BASE16[i], i * 3);
  const lv = [0, 95, 135, 175, 215, 255];
  for (let i = 0; i < 216; i++) p.set([lv[(i / 36) | 0], lv[((i / 6) | 0) % 6], lv[i % 6]], (16 + i) * 3);
  for (let i = 0; i < 24; i++) { const v = 8 + i * 10; p.set([v, v, v], (232 + i) * 3); }
  return p;
}
export const PALETTE = buildPalette();

// 6x6x6 cube colour from r,g,b in 0..5, and grey from 0..23
export const rgb = (r, g, b) => 16 + 36 * r + 6 * g + b;
export const grey = (v) => 232 + Math.max(0, Math.min(23, v | 0));

export class Font {
  constructor(buf) {
    const dv = new DataView(buf);
    const n = dv.getUint32(0, true);
    this.rows = dv.getUint32(4, true);
    this.count = n;
    this.bits = new Uint8Array(n * this.rows);
    this.map = new Map();
    const rec = 4 + this.rows;
    const src = new Uint8Array(buf);
    for (let i = 0; i < n; i++) {
      const o = 8 + i * rec;
      this.map.set(dv.getUint32(o, true), i);
      this.bits.set(src.subarray(o + 4, o + rec), i * this.rows);
    }
    this.fallback = this.map.get(0x3f) ?? 0;
    this.space = this.map.get(0x20) ?? 0;
    this.ascii = new Uint16Array(256);
    for (let i = 0; i < 256; i++) this.ascii[i] = this.map.get(i) ?? this.fallback;
  }
  static async load(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error('font ' + url + ' ' + r.status);
    return new Font(await r.arrayBuffer());
  }
  index(cp) {
    if (cp < 256) return this.ascii[cp];
    const g = this.map.get(cp);
    return g === undefined ? this.fallback : g;
  }
  has(cp) { return this.map.has(cp); }
  // pixel test inside a glyph, used by the big-letter renderer
  pixel(cp, x, y) {
    const g = this.map.get(cp);
    if (g === undefined || x < 0 || x > 7 || y < 0 || y >= this.rows) return 0;
    return (this.bits[g * this.rows + y] >> (7 - x)) & 1;
  }
}

// Drawing surface shared by the screen and by sub-views of it.
class Surface {
  put(x, y, ch, fg = 7, bg = 0) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return;
    const s = this.root;
    const cp = typeof ch === 'number' ? ch : ch.codePointAt(0);
    s.cells[(y + this.oy) * s.cols + x + this.ox] = s.font.index(cp) | (fg << 16) | (bg << 24);
  }
  // write a string; returns the x after the last char. bg < 0 keeps the cell background.
  text(x, y, str, fg = 7, bg = 0) {
    x |= 0; y |= 0;
    if (y < 0 || y >= this.rows) return x + str.length;
    const s = this.root, row = (y + this.oy) * s.cols + this.ox;
    for (const chr of str) {
      if (x >= 0 && x < this.cols) {
        const b = bg < 0 ? (s.cells[row + x] >>> 24) : bg;
        s.cells[row + x] = s.font.index(chr.codePointAt(0)) | (fg << 16) | (b << 24);
      }
      x++;
    }
    return x;
  }
  center(y, str, fg = 7, bg = 0) { return this.text(((this.cols - [...str].length) / 2) | 0, y, str, fg, bg); }
  right(y, str, fg = 7, bg = 0, pad = 0) { return this.text(this.cols - [...str].length - pad, y, str, fg, bg); }
  fill(x, y, w, h, ch = ' ', fg = 7, bg = 0) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.put(x + i, y + j, ch, fg, bg);
  }
  clear(bg = 0) { this.fill(0, 0, this.cols, this.rows, ' ', 7, bg); }
  // recolour cells without touching glyphs (fg/bg < 0 = keep)
  tint(x, y, w, h, fg = -1, bg = -1) {
    const s = this.root;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const xx = x + i, yy = y + j;
      if (xx < 0 || yy < 0 || xx >= this.cols || yy >= this.rows) continue;
      const k = (yy + this.oy) * s.cols + xx + this.ox;
      let c = s.cells[k];
      if (fg >= 0) c = (c & 0xff00ffff) | (fg << 16);
      if (bg >= 0) c = (c & 0x00ffffff) | (bg << 24);
      s.cells[k] = c;
    }
  }
  invert(x, y, w, h = 1) {
    const s = this.root;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const xx = x + i, yy = y + j;
      if (xx < 0 || yy < 0 || xx >= this.cols || yy >= this.rows) continue;
      const k = (yy + this.oy) * s.cols + xx + this.ox;
      const c = s.cells[k];
      s.cells[k] = (c & 0xffff) | ((c >>> 24) << 16) | (((c >>> 16) & 0xff) << 24);
    }
  }
  box(x, y, w, h, fg = 7, bg = 0, style = 0) {
    const set = ['┌─┐│└┘', '╔═╗║╚╝', '+-+|++', '▛▀▜▌▙▟'][style] || '┌─┐│└┘';
    const g = [...set];
    for (let i = 1; i < w - 1; i++) { this.put(x + i, y, g[1], fg, bg); this.put(x + i, y + h - 1, style === 3 ? '▄' : g[1], fg, bg); }
    for (let j = 1; j < h - 1; j++) { this.put(x, y + j, g[3], fg, bg); this.put(x + w - 1, y + j, style === 3 ? '▐' : g[3], fg, bg); }
    this.put(x, y, g[0], fg, bg); this.put(x + w - 1, y, g[2], fg, bg);
    this.put(x, y + h - 1, g[4], fg, bg); this.put(x + w - 1, y + h - 1, g[5], fg, bg);
  }
  hline(x, y, w, ch = '─', fg = 7, bg = 0) { for (let i = 0; i < w; i++) this.put(x + i, y, ch, fg, bg); }
  view(x, y, w, h) {
    const v = new Surface();
    x = Math.max(0, x | 0); y = Math.max(0, y | 0);
    v.root = this.root; v.ox = this.ox + x; v.oy = this.oy + y;
    v.cols = Math.max(0, Math.min(w | 0, this.cols - x)); v.rows = Math.max(0, Math.min(h | 0, this.rows - y));
    return v;
  }
}

export class Screen extends Surface {
  constructor(font) {
    super();
    this.font = font; this.root = this; this.ox = 0; this.oy = 0;
    this.cursor = { x: 0, y: 0, on: false, block: true };
    this.resize(80, 30);
  }
  resize(cols, rows) {
    this.cols = cols; this.rows = rows;
    this.width = cols * CW; this.height = rows * CH;
    this.cells = new Uint32Array(cols * rows).fill(this.font.space | (7 << 16));
    this.prev = new Uint32Array(cols * rows).fill(0xffffffff);
    this.pixels = new Uint8ClampedArray(this.width * this.height * 4);
    this.px32 = new Uint32Array(this.pixels.buffer);
    this.pal32 = new Uint32Array(256);
    for (let i = 0; i < 256; i++) this.pal32[i] = 0xff000000 | (PALETTE[i * 3 + 2] << 16) | (PALETTE[i * 3 + 1] << 8) | PALETTE[i * 3];
    this.px32.fill(0xff000000);
  }
  // rasterize changed cells; returns true when pixels changed
  render(blinkOn) {
    const { cols, rows, cells, prev, px32, pal32, font, width } = this;
    const bits = font.bits;
    let cur = -1;
    if (this.cursor.on && blinkOn && this.cursor.x >= 0 && this.cursor.x < cols && this.cursor.y >= 0 && this.cursor.y < rows) cur = this.cursor.y * cols + this.cursor.x;
    let changed = false;
    for (let i = 0, n = cols * rows; i < n; i++) {
      let c = cells[i];
      if (i === cur) {
        // block cursor = inverse cell; flag bit 15 of glyph is unused so mark via xor of colours
        const fg = (c >>> 16) & 0xff, bg = c >>> 24;
        c = (c & 0xffff) | ((bg === fg ? 0 : bg) << 16) | ((fg === bg ? 7 : fg || 7) << 24);
      }
      if (prev[i] === c) continue;
      prev[i] = c; changed = true;
      const g = (c & 0xffff) * 16, fg = pal32[(c >>> 16) & 0xff], bg = pal32[c >>> 24];
      let o = ((i / cols) | 0) * CH * width + (i % cols) * CW;
      for (let y = 0; y < 16; y++, o += width) {
        const b = bits[g + y];
        px32[o] = b & 128 ? fg : bg; px32[o + 1] = b & 64 ? fg : bg; px32[o + 2] = b & 32 ? fg : bg; px32[o + 3] = b & 16 ? fg : bg;
        px32[o + 4] = b & 8 ? fg : bg; px32[o + 5] = b & 4 ? fg : bg; px32[o + 6] = b & 2 ? fg : bg; px32[o + 7] = b & 1 ? fg : bg;
      }
    }
    return changed;
  }
}

// ---- helpers shared by apps ----

// word wrap to a width; keeps blank lines
export function wrap(str, width) {
  const out = [];
  for (const para of String(str).split('\n')) {
    if (!para.trim()) { out.push(''); continue; }
    const indent = para.match(/^\s*/)[0];
    let line = indent;
    for (const word of para.trim().split(/\s+/)) {
      if ([...line].length + [...word].length + (line.trim() ? 1 : 0) > width && line.trim()) { out.push(line); line = indent; }
      line += (line.trim() ? ' ' : '') + word;
      while ([...line].length > width) { out.push([...line].slice(0, width).join('')); line = indent + [...line].slice(width).join(''); }
    }
    out.push(line);
  }
  return out;
}

// Big letters made of quadrant blocks: each cell shows 2x2 font pixels.
// font8 is the 8x8 Unscii; returns array of strings (4 rows per text line).
const QUAD = [' ', '▘', '▝', '▀', '▖', '▌', '▞', '▛', '▗', '▚', '▐', '▜', '▄', '▙', '▟', '█'];
export function bigText(font8, str) {
  const rows = ['', '', '', ''];
  for (const chr of str) {
    const cp = chr.codePointAt(0);
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const k = font8.pixel(cp, c * 2, r * 2) | (font8.pixel(cp, c * 2 + 1, r * 2) << 1) |
          (font8.pixel(cp, c * 2, r * 2 + 1) << 2) | (font8.pixel(cp, c * 2 + 1, r * 2 + 1) << 3);
        rows[r] += QUAD[k];
      }
    }
  }
  return rows;
}
// Half-block version, twice the size: 8 cols x 4 rows per letter.
export function hugeText(font8, str) {
  const rows = ['', '', '', ''];
  for (const chr of str) {
    const cp = chr.codePointAt(0);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) {
      const a = font8.pixel(cp, c, r * 2), b = font8.pixel(cp, c, r * 2 + 1);
      rows[r] += a && b ? '█' : a ? '▀' : b ? '▄' : ' ';
    }
  }
  return rows;
}

// luminance ramp for shaded ASCII, dark to bright
export const RAMP = ' .:-=+*#%@';
export const RAMP_LONG = " .'`^\",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
export const BLOCKS = ' ░▒▓█';
