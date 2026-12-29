// Browsers with storage blocked throw on any access to it. Give the page a
// storage that forgets instead, so the television still starts.
for (const name of ['localStorage', 'sessionStorage']) {
  let ok = false;
  try { const s = window[name]; s.setItem('pc1.t', '1'); s.removeItem('pc1.t'); ok = true; } catch { /* blocked */ }
  if (ok) continue;
  const m = new Map();
  const fake = {
    getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); }, clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null,
    get length() { return m.size; },
  };
  try { Object.defineProperty(window, name, { value: fake, configurable: true }); } catch { /* nothing more to do */ }
}
