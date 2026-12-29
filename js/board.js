// The message board: what the server holds, plus the three messages kept from the old site.
// Everything here is plain text. It is only ever drawn as characters on the screen.
import { FORUM } from './content.js';

const URL = 'api/forum';
const pad = (n) => String(n).padStart(2, '0');
const stamp = (ts) => { const d = new Date(ts * 1000); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
// the same reduction the server applies, so the counter on screen tells the truth
const OK = /[\x20-\x3b\x3d\x3f-\x7e\u00a1-\u00ac\u00ae-\u00ffœŒ€]/;
export const tidy = (text, max) => [...String(text)].filter((c) => OK.test(c)).join('').slice(0, max);

export const board = {
  posts: [], total: 0, state: 'loading', // loading | live | offline
  limits: { name: 16, text: 240 }, token: null, loadedAt: 0,
  async load() {
    try {
      const r = await fetch(URL, { cache: 'no-store', headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error(r.status);
      const j = await r.json();
      if (!Array.isArray(j.posts)) throw new Error('shape');
      this.posts = j.posts.filter((p) => p && typeof p.text === 'string' && typeof p.name === 'string')
        .map((p) => ({ id: p.id | 0, ts: +p.ts || 0, name: tidy(p.name, 16), text: tidy(p.text, 240) }));
      this.total = j.total | 0; this.token = typeof j.token === 'string' ? j.token : null;
      if (j.limits) this.limits = { name: Math.min(32, j.limits.name | 0) || 16, text: Math.min(500, j.limits.text | 0) || 240 };
      this.state = 'live'; this.loadedAt = Date.now();
    } catch { this.state = 'offline'; this.token = null; }
    return this.state === 'live';
  },
  // returns { ok, held } or { error, wait }
  async send(name, text, again = true) {
    if (!this.token && !(await this.load())) return { error: 'offline' };
    const token = this.token; this.token = null;
    let r, j = {};
    try {
      r = await fetch(URL, { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, text, token, hp: '' }) });
      j = await r.json().catch(() => ({}));
    } catch { return { error: 'offline' }; }
    if (r.status === 201 && j.post) {
      if (!j.held) { this.posts.unshift({ id: j.post.id | 0, ts: +j.post.ts || 0, name: tidy(j.post.name, 16), text: tidy(j.post.text, 240) }); this.total++; }
      this.load();
      return { ok: true, held: !!j.held };
    }
    // a token that is too young or too old: get another and try once more
    if (again && (j.error === 'token' || j.error === 'fast')) {
      await this.load();
      await new Promise((res) => setTimeout(res, 3200));
      return this.send(name, text, false);
    }
    if (r.status === 429 && !j.error) return { error: 'slow' };
    return { error: typeof j.error === 'string' ? j.error : 'refused', wait: j.wait | 0 };
  },
  // newest first, as [name, time, text, old]
  tuples() { return [...this.posts.map((p) => [p.name, stamp(p.ts), p.text, false]), ...FORUM.map((m) => [...m, true])]; },
};
board.load();
