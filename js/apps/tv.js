// Channels 2 and up: a scene, full screen. Any scene from js/scenes/.
import { SCENES as CHANNELS } from '../scenes/index.js';
import { button } from '../ui.js';

export default {
  title: 'TELEVISION', hidden: true, quietKeys: true,
  enter(sys, arg) { this.index = (arg.index || 0) % CHANNELS.length; this.one = arg.scene || null; this.saver = !!arg.saver; this.fresh = true; },
  resize() { this.fresh = true; },
  key(sys, e) {
    if (e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === '+') { sys.tune(+1); return true; }
    if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === '-') { sys.tune(-1); return true; }
    if (e.key === 'Escape') { sys.channel = 2; sys.tune(-1); return true; }
    const sc = this.one || CHANNELS[this.index];
    if (sc.key) return sc.key(e, sys);
    return false;
  },
  pointer(sys, e) { const sc = this.one || CHANNELS[this.index]; if (sc.pointer) sc.pointer(e, sys); },
  frame(sys) {
    const sc = this.one || CHANNELS[this.index], s = sys.scr;
    if (this.fresh) { this.fresh = false; s.clear(); try { sc.init && sc.init(s, sys); } catch (e) { console.error(e); } }
    try { sc.frame(s, sys.t, sys.dt, sys.ptr, sys); } catch (e) { console.error(e); }
    // no Escape key on a phone: a way back on the glass
    if (sys.coarse && !this.saver) button(sys, 0, s.rows - 1, '◄ PC-1', () => { sys.channel = 2; sys.tune(-1); });
  },
};
