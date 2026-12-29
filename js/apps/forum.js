// The message board. Anyone can leave a line of plain text.
import { C, wrap } from '../screen.js';
import { chrome, Pager, button } from '../ui.js';
import { board, tidy } from '../board.js';

const SAY = {
  offline: 'BOARD UNREACHABLE', links: 'NO LINKS OR ADDRESSES', numbers: 'NO PHONE NUMBERS', words: 'NOT THAT WORD',
  name: 'THAT NAME IS TAKEN', flood: 'THAT IS NOT A MESSAGE', empty: 'TOO SHORT', again: 'ALREADY SAID',
  quota: 'ENOUGH FOR TODAY', full: 'BOARD FULL FOR TODAY', banned: 'NO', long: 'TOO LONG', origin: 'REFUSED', bad: 'REFUSED',
  token: 'TRY AGAIN', fast: 'TRY AGAIN', refused: 'REFUSED', slow: 'WAIT A MOMENT',
};
const kbd = () => document.getElementById('kbd');

export default {
  title: 'FORUM',
  // the phone keyboard only comes up while writing
  get keyboard() { return this.mode === 'write'; },
  enter(sys) {
    this.mode = 'read'; this.note = null; this.busy = false; this.seen = -1;
    this.name = tidy(localStorage.getItem('pc1.forum.name') || '', board.limits.name);
    this.text = this.text || ''; this.field = this.name ? 1 : 0;
    this.pager = new Pager(1100); this.build(sys);
    if (Date.now() - board.loadedAt > 20000) board.load();
    this.poll = setInterval(() => { if (!document.hidden && this.mode === 'read') board.load(); }, 60000);
  },
  leave() { clearInterval(this.poll); kbd()?.blur(); },
  resize(sys) { this.build(sys, true); },
  build(sys, keep) {
    const w = Math.min(sys.cols - 4, 70), L = [], all = board.tuples();
    let old = false;
    all.forEach(([user, time, text, was, owner]) => {
      if (was && !old) { old = true; L.push({ t: '── 2025 ' + '─'.repeat(Math.max(0, w - 8)), fg: C.GREEN }); L.push(''); }
      const stampW = sys.wide ? time : time.slice(0, 10);
      // the owner's messages are the only ones in yellow: a visitor cannot get that colour
      L.push({ t: `<${user}>`.padEnd(Math.max(1, w - stampW.length)) + stampW, fg: was ? C.GREEN : owner ? C.BYELLOW : C.BWHITE });
      for (const l of wrap(text, w - 2)) L.push({ t: '  ' + l, fg: was ? C.GREEN : C.BGREEN });
      L.push('');
    });
    this.pager.set(L, keep);
    this.seen = board.posts.length + ':' + board.state + ':' + (board.posts[0] ? board.posts[0].id : 0);
  },
  say(sys, text, sec = 4) { this.note = { text, until: sys.t + sec }; },
  write(sys) {
    if (board.state !== 'live') { board.load(); this.say(sys, SAY.offline); return; }
    this.mode = 'write'; this.field = this.name ? 1 : 0;
    kbd()?.focus({ preventScroll: true });
  },
  read() { this.mode = 'read'; kbd()?.blur(); },
  async send(sys) {
    if (this.busy) return;
    const text = this.text.trim();
    if (text.length < 2) { this.say(sys, SAY.empty); return; }
    this.busy = true;
    let r;
    try {
      localStorage.setItem('pc1.forum.name', this.name);
      r = await board.send(this.name.trim(), text);
    } catch { r = { error: 'refused' }; } finally { this.busy = false; }
    if (r.ok) {
      this.text = ''; this.read(); this.build(sys); this.pager.finish();
      this.say(sys, r.held ? 'SENT. IT WILL SHOW ONCE READ' : 'POSTED', 5);
      sys.audio.tune([[660, 0.07], [880, 0.1]], 0.06);
    } else this.say(sys, r.error === 'slow' && r.wait ? `WAIT ${r.wait} S` : (SAY[r.error] || SAY.refused), 5);
  },
  key(sys, e) {
    if (this.mode === 'read') {
      if (e.key === 'w' || e.key === 'W' || e.key === 'Enter') { this.write(sys); return true; }
      return this.pager.key(e);
    }
    if (e.key === 'Escape') { this.read(); return true; }
    if (this.busy) return true;
    const max = this.field ? board.limits.text : board.limits.name;
    const cur = this.field ? 'text' : 'name';
    if (e.key === 'Tab' || e.key === 'ArrowUp' || e.key === 'ArrowDown') this.field = 1 - this.field;
    else if (e.key === 'Enter') { if (this.field === 0) this.field = 1; else this.send(sys); }
    else if (e.key === 'Backspace') this[cur] = [...this[cur]].slice(0, -1).join('');
    else if (e.ctrl && e.key.toLowerCase() === 'u') this[cur] = '';
    else if (e.char && !e.ctrl) this[cur] = tidy(this[cur] + e.char, max);
    else return false;
    return true;
  },
  wheel(sys, d) { this.pager.wheel(d); },
  pointer(sys, e) { this.pager.pointer(e); },
  frame(sys, dt) {
    const s = sys.scr;
    s.clear();
    const now = board.posts.length + ':' + board.state + ':' + (board.posts[0] ? board.posts[0].id : 0);
    if (now !== this.seen) this.build(sys, true);
    const writing = this.mode === 'write';
    const v = chrome(sys, 'FORUM', writing
      ? [['ENTER', 'SEND', () => this.send(sys)], ['TAB', 'FIELD', () => { this.field = 1 - this.field; }]]
      : [['↑↓', 'SCROLL'], ['W', 'WRITE', () => this.write(sys)]]);
    const w = Math.min(v.cols - 2, 72), x = ((v.cols - w) / 2) | 0;
    const count = board.total + 3;
    v.text(x, 1, `${count} MESSAGES`, C.GREEN);
    const status = board.state === 'live' ? 'OPEN' : board.state === 'loading' ? '...' : 'OFFLINE';
    v.right(1, status, board.state === 'offline' ? C.BRED : C.GREEN, 0, x);
    v.hline(x, 2, w, '─', C.GREEN);
    // the form takes the bottom of the screen while writing
    const tw = w - 4, lines = wrap(this.text + '_', tw);
    const formH = writing ? Math.min(Math.max(lines.length, 2), 6) + 5 : 0;
    const listH = v.rows - 4 - formH;
    if (listH > 1) this.pager.draw(sys, v.view(x, 3, w, listH), dt);
    if (writing) {
      const y = v.rows - formH - 1, blink = (sys.t * 2.2) % 1 < 0.55;
      v.box(x, y, w, formH, C.BGREEN);
      v.text(x + 2, y, ' WRITE ', C.BLACK, C.BGREEN);
      const nameOn = this.field === 0;
      sys.hot(v.ox + x + 1, v.oy + y + 1, w - 2, 1, () => { this.field = 0; });
      v.text(x + 2, y + 1, 'NAME', nameOn ? C.BWHITE : C.GREEN);
      v.text(x + 8, y + 1, (this.name || (nameOn ? '' : 'anon')) + (nameOn && blink ? '█' : ''), this.name || nameOn ? C.BWHITE : C.GREEN);
      v.hline(x + 1, y + 2, w - 2, '─', C.GREEN);
      sys.hot(v.ox + x + 1, v.oy + y + 3, w - 2, formH - 5, () => { this.field = 1; });
      const shown = wrap(this.text + (this.field === 1 && blink ? '█' : ' '), tw).slice(-6);
      shown.forEach((l, i) => v.text(x + 2, y + 3 + i, l, C.BGREEN));
      const by = y + formH - 2, n = [...this.text].length, left = `${n}/${board.limits.text}`;
      let bx = button(sys, v.ox + x + 2, v.oy + by, this.busy ? 'SENDING' : 'SEND', () => this.send(sys), C.BLACK, C.BGREEN);
      button(sys, bx + 1, v.oy + by, 'CANCEL', () => this.read(), C.BLACK, C.GREEN);
      v.text(x + w - 2 - left.length, by, left, n >= board.limits.text ? C.BRED : C.GREEN);
    } else if (!sys.wide || sys.coarse) {
      const label = ' WRITE A MESSAGE ';
      button(sys, v.ox + x + ((w - label.length - 2) >> 1), v.oy + v.rows - 2, label.trim(), () => this.write(sys), C.BLACK, C.BGREEN);
    }
    if (this.note) {
      if (sys.t > this.note.until) this.note = null;
      else { const t = ` ${this.note.text} `; v.text(x + ((w - t.length) >> 1), writing ? v.rows - formH - 2 : Math.max(3, v.rows - 4), t, C.BLACK, C.BYELLOW ?? C.BWHITE); }
    }
  },
};
