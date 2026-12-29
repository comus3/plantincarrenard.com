// Channels 2 and up: a scene, full screen. Any scene from js/scenes/.
import { CHANNELS } from './index.js';

export default {
  title: 'TELEVISION', hidden: true, quietKeys: true,
  enter(sys, arg) { this.index = (arg.index || 0) % CHANNELS.length; this.fresh = true; },
  resize() { this.fresh = true; },
  key(sys, e) {
    if (e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === '+') { sys.tune(+1); return true; }
    if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === '-') { sys.tune(-1); return true; }
    if (e.key === 'Escape') { sys.channel = 2; sys.tune(-1); return true; }
    const sc = CHANNELS[this.index];
    if (sc.key) return sc.key(e, sys);
    return false;
  },
  pointer(sys, e) { const sc = CHANNELS[this.index]; if (sc.pointer) sc.pointer(e, sys); },
  frame(sys) {
    const sc = CHANNELS[this.index], s = sys.scr;
    if (this.fresh) { this.fresh = false; s.clear(); try { sc.init && sc.init(s, sys); } catch (e) { console.error(e); } }
    try { sc.frame(s, sys.t, sys.dt, sys.ptr, sys); } catch (e) { console.error(e); }
  },
};
