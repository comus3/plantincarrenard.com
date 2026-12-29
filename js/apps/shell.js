// The terminal. A small shell over a made-up file system that holds the site,
// plus the toys of the old site (joke, fortune, flip, rand, weather, magic8).
import { C, wrap, bigText } from '../screen.js';
import { chrome, openURL } from '../ui.js';
import { ME, PROJECTS } from '../content.js';
import { board } from '../board.js';
import { SCENES } from '../scenes/index.js';
import { GAMES } from '../games/index.js';
import { CUES } from '../audio.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const HOME = '/home/guest';

// ---------- file system ----------
function buildFS() {
  const projects = {};
  for (const p of PROJECTS) projects[p.name + '.txt'] = `${p.name}\n${p.lang}, ${p.year}\n\n${p.text}\n\n${p.url}`;
  return {
    home: { guest: {
      'about.txt': `${ME.name}\n${ME.line}\n${ME.where}\n\n${ME.about.join('\n\n')}`,
      'skills.txt': ME.skills.join('\n'),
      'contact.txt': ME.links.map((l) => `${l.label.padEnd(8)}${l.text}`).join('\n'),
      'forum.log': board.tuples().map(([u, t, m]) => `[${t}] <${u}> ${m}`).join('\n'),
      projects,
      blog: { 'first_post.txt': '2025-01-13\n\nHi all, this is my blog! I spent the last 3 hours building it, but I don\'t have anything to say yet.\n\nThat\'s all for now! Stay tuned for more nonsense later. :)' },
      'README': 'Type help. Or ls, then cat something.',
    } },
    bin: {},
    etc: { motd: 'PC-1. One user at a time. Be kind to the tube.', hostname: 'pc-1' },
  };
}
function resolve(cwd, path) {
  if (!path) return cwd;
  if (path.startsWith('~')) path = HOME + path.slice(1);
  const parts = (path.startsWith('/') ? path : cwd + '/' + path).split('/');
  const out = [];
  for (const p of parts) { if (!p || p === '.') continue; if (p === '..') out.pop(); else out.push(p); }
  return '/' + out.join('/');
}
function node(fs, path) {
  let n = fs;
  for (const p of path.split('/').filter(Boolean)) { if (typeof n !== 'object' || !(p in n)) return undefined; n = n[p]; }
  return n;
}
const short = (p) => (p === HOME ? '~' : p.startsWith(HOME + '/') ? '~' + p.slice(HOME.length) : p);

// ---------- old site toys ----------
const FORTUNE_A = ['Your day will start with', 'Prepare yourself for', 'Brace for impact when you encounter', 'Destiny awaits, bringing you', 'You’ll accidentally become famous because of', 'A life-changing moment will involve', 'Tragedy strikes when you meet', 'Unexpected joy comes from', 'You’ll cry hysterically over', 'Your future hinges on'];
const FORTUNE_B = ['a seagull stealing your last slice of pizza while staring into your soul.', 'a toddler who roasts you harder than anyone ever has.', 'an argument with a vending machine... that you lose.', 'a grandma who challenges you to a dance-off and destroys you.', 'a pigeon wearing tiny sunglasses. Don’t ask why.', 'an emotional support ferret that bites everyone except you.', 'a mime who makes you question your entire existence in silence.', 'a burrito so spicy it sends you into another dimension.', 'a clown riding a unicycle through your worst nightmare.', 'a guy named Chad who insists he’s your spirit animal.'];
const UNITS = ['quarks', 'spaghetti noodles', 'gallons of water', 'centipedes', 'pizza slices', 'neutron stars', 'moons of Jupiter', 'sand grains', 'toaster strudels'];
const WEATHER = ['Seriously? You\'re asking me about the weather again? You know I don\'t have a meteorology degree, right?', 'Look, I just checked the weather, and it said... \'Don\'t ask me!\' Is that clear enough for you?', 'Dude, please stop asking. I\'m not a weather app, I’m just a terminal. Go ask a cloud or something.', 'Alright, alright, I get it. It’s probably raining spaghetti out there. Happy now?', 'Can you hear the wind outside? Yeah, that’s about all I can tell you. The weather? Who knows. Who even cares?'];
const EIGHT = ['Yes.', 'No.', 'Maybe.', 'Ask again later.', 'Definitely not.', 'It is certain.'];

const TRAIN = [
  '      ====        ________                ___________ ',
  '  _D _|  |_______/        \\__I_I_____===__|_________| ',
  '   |(_)---  |   H\\________/ |   |        =|___ ___|   ',
  '   /     |  |   H  |  |     |   |         ||_| |_||   ',
  '  |      |  |   H  |__--------------------| [___] |   ',
  '  | ________|___H__/__|_____/[][]~\\_______|       |   ',
  '  |/ |   |-----------I_____I [][] []  D   |=======|__ ',
  '__/ =| o |=-~~\\  /~~\\  /~~\\  /~~\\ ____Y___________|__ ',
  ' |/-=|___|=    ||    ||    ||    |_____/~\\___/        ',
  '  \\_/      \\O=====O=====O=====O_/      \\_/            ',
];

const PROGRAMS = { basic: 'basic', paint: 'paint', typist: 'typist', vcr: 'vcr', adventure: 'adventure', play: 'adventure', teletext: 'teletext', text: 'teletext', programs: 'programs', wall: 'wall' };

const HELP = [
  ['SITE', 'about projects contact forum home open'],
  ['FILES', 'ls cd cat pwd tree'],
  ['TELEVISION', 'tv ch theme vol degauss sounds intro reboot poweroff'],
  ['MACHINE', 'neofetch top ping date uptime uname whoami history clear'],
  ['TOYS', 'joke fortune flip rand weather magic8 cowsay banner sl echo'],
  ['PROGRAMS', 'basic paint typist vcr adventure teletext'],
  ['GAMES', 'arcade ' + GAMES.map((g) => g.id).join(' ')],
];

export default {
  title: 'TERMINAL', keyboard: true,
  enter(sys) {
    this.sys = sys;
    this.fs = buildFS();
    this.cwd = this.cwd || HOME;
    this.out = this.out || [];
    this.hist = this.hist || [];
    this.hi = -1; this.input = ''; this.cur = 0; this.scroll = 0; this.busy = null; this.weather = this.weather || 0;
    if (!this.out.length) { this.print(this.fs.etc.motd, C.GREEN); this.print(''); }
    if (!this.jokes) fetch('assets/jokes.json').then((r) => r.json()).then((j) => { this.jokes = j; }).catch(() => { this.jokes = null; });
    this.sys = sys;
  },
  leave(sys) { if (this.busy && sys) sys.crt.u.glitch = 0; this.busy = null; this.pinging = false; this.drag = null; },
  width() { return this.sys.cols - 2; },
  print(text = '', fg = C.BGREEN) {
    // lines that fit are kept as typed (columns, drawings); only long ones are wrapped
    const w = this.width();
    for (const raw of String(text).split('\n')) {
      if ([...raw].length <= w) this.out.push({ t: raw, fg });
      else for (const l of wrap(raw, w)) this.out.push({ t: l, fg });
    }
    if (this.out.length > 600) this.out.splice(0, this.out.length - 600);
    this.scroll = 0;
  },
  prompt() { return this.sys.wide ? `guest@pc-1:${short(this.cwd)}$ ` : '$ '; },

  // ---------- commands ----------
  exec(sys, line) {
    this.print(this.prompt() + line, C.GREEN);
    line = line.trim();
    if (!line) return;
    this.hist.push(line); this.hi = -1;
    const [cmd, ...args] = line.split(/\s+/);
    const rest = line.slice(cmd.length).trim();
    const name = cmd.toLowerCase();
    const P = (t, fg) => this.print(t, fg);
    const go = (app, arg) => { sys.go(app, arg); };
    const alias = { matrix: 'rain', torus: 'donut', aquarium: 'fish', lava: 'blobs' }[name] || name;
    const scene = SCENES.findIndex((s) => s.id === alias);
    const game = GAMES.find((g) => g.id === name);
    switch (name) {
      case 'help': case '?':
        for (const [h, c] of HELP) { P(h, C.BWHITE); P('  ' + c); }
        P(''); P('Tab completes. Channel names work too: ' + SCENES.map((s) => s.id).join(' '), C.GREEN);
        break;
      case 'man': P(args[0] ? `No manual entry for ${args[0]}. Nobody wrote one.` : 'What manual page do you want?'); break;
      case 'about': case 'projects': case 'contact': case 'forum': case 'home': case 'arcade': go(name); break;
      case 'exit': case 'quit': case 'logout': go('home'); break;
      case 'ls': case 'dir': case 'll': {
        const path = resolve(this.cwd, args.find((a) => !a.startsWith('-')));
        const n = path === '/bin' ? Object.fromEntries(this.names().map((c) => [c, ''])) : node(this.fs, path);
        if (n === undefined) P(`ls: ${args[0]}: No such file or directory`);
        else if (typeof n === 'string') P(path.split('/').pop());
        else {
          const names = Object.keys(n).sort().map((k) => (typeof n[k] === 'object' ? k + '/' : k));
          const w = Math.max(...names.map((s) => s.length), 1) + 2, per = Math.max(1, Math.floor(this.width() / w));
          for (let i = 0; i < names.length; i += per) P(names.slice(i, i + per).map((s) => s.padEnd(w)).join(''));
        }
        break;
      }
      case 'tree': {
        const walk = (n, pre) => { const keys = Object.keys(n).sort(); keys.forEach((k, i) => { const last = i === keys.length - 1; P(pre + (last ? '└─ ' : '├─ ') + k); if (typeof n[k] === 'object') walk(n[k], pre + (last ? '   ' : '│  ')); }); };
        const n = node(this.fs, this.cwd); P(short(this.cwd), C.BWHITE); if (typeof n === 'object') walk(n, '');
        break;
      }
      case 'cd': {
        const path = resolve(this.cwd, args[0] || HOME), n = path === '/' ? this.fs : node(this.fs, path);
        if (n === undefined) P(`cd: ${args[0]}: No such file or directory`);
        else if (typeof n !== 'object') P(`cd: ${args[0]}: Not a directory`);
        else this.cwd = path;
        break;
      }
      case 'pwd': P(this.cwd); break;
      case 'cat': case 'less': case 'more': case 'type': {
        if (!args.length) { P('cat: which file?'); break; }
        for (const a of args) {
          const n = node(this.fs, resolve(this.cwd, a));
          if (n === undefined) P(`cat: ${a}: No such file or directory`);
          else if (typeof n === 'object') P(`cat: ${a}: Is a directory`);
          else P(n);
        }
        break;
      }
      case 'open': {
        const key = (args[0] || '').toLowerCase().replace(/\.txt$/, '');
        const p = PROJECTS.find((x) => x.name.toLowerCase() === key), l = ME.links.find((x) => x.label.toLowerCase() === key);
        if (p || l) { P('opening ' + (p || l).url); openURL((p || l).url); } else P('open: ' + [...ME.links.map((x) => x.label.toLowerCase()), ...PROJECTS.map((x) => x.name)].join(' '));
        break;
      }
      case 'clear': case 'cls': this.out = []; break;
      case 'echo': P(rest); break;
      case 'date': P(new Date().toString()); break;
      case 'uptime': { const s = Math.floor((performance.now() - sys.startedAt) / 1000); P(`up ${Math.floor(s / 60)} min ${s % 60} s, 1 user`); break; }
      case 'whoami': P('guest'); break;
      case 'who': P('guest    tty1    ' + new Date().toISOString().slice(0, 16).replace('T', ' ')); break;
      case 'hostname': P('pc-1'); break;
      case 'uname': P(args.includes('-a') ? `PC-1 2.6 ${navigator.userAgent}` : 'PC-1'); break;
      case 'history': this.hist.forEach((h, i) => P(`${String(i + 1).padStart(4)}  ${h}`)); break;
      case 'sudo': P('guest is not in the sudoers file. This incident will be reported.'); break;
      case 'su': P('su: Authentication failure'); break;
      case 'rm':
        if (/-\w*r/.test(rest) && /(^|\s)(\/|~|\*|\.)(\s|$)/.test(rest)) this.melt(sys);
        else P('rm: Read-only file system');
        break;
      case 'mkdir': case 'touch': case 'mv': case 'cp': case 'chmod': case 'nano': case 'vi': case 'vim': case 'emacs':
        P(`${name}: Read-only file system`); break;
      case 't': P('You are already here.'); break;
      case 'xyzzy': P('Nothing happens.'); break;
      case 'coffee': P('418 I\'m a teapot'); break;
      case 'hello': case 'hi': case 'salut': case 'bonjour': P(pick(['hello.', 'salut.', 'hi. type help.'])); break;
      // old site
      case 'joke': {
        const j = this.jokes;
        P(j && j.subjects ? `${pick(j.subjects)} ${pick(j.contexts)} ${pick(j.actions)} and ${pick(j.reactions)} ${pick(j.conclusions)}` : 'The joke file did not load.');
        break;
      }
      case 'fortune': P(`${pick(FORTUNE_A)} ${pick(FORTUNE_B)}`); break;
      case 'flip': P(Math.random() < 0.5 ? 'Heads' : 'Tails'); break;
      case 'rand': P(`${Math.floor(Math.random() * 1000)} ${pick(UNITS)}`); break;
      case 'weather': this.weather++; P(this.weather === 1 ? 'Uh, bro... I don’t know... The weather\'s probably fine. Go outside.' : WEATHER[this.weather % WEATHER.length]); break;
      case 'magic8': P(pick(EIGHT)); break;
      case 'cowsay': {
        const lines = wrap(rest || 'moo', Math.min(36, this.width() - 4)), w = Math.max(...lines.map((l) => l.length));
        P(' ' + '_'.repeat(w + 2));
        lines.forEach((l, i) => P((lines.length === 1 ? '<' : i === 0 ? '/' : i === lines.length - 1 ? '\\' : '|') + ' ' + l.padEnd(w) + ' ' + (lines.length === 1 ? '>' : i === 0 ? '\\' : i === lines.length - 1 ? '/' : '|')));
        P(' ' + '-'.repeat(w + 2));
        for (const l of ['        \\   ^__^', '         \\  (oo)\\_______', '            (__)\\       )\\/\\', '                ||----w |', '                ||     ||']) P(l);
        break;
      }
      case 'banner': {
        const text = (rest || 'PC-1').toUpperCase().slice(0, Math.floor(this.width() / 4));
        for (const l of bigText(sys.font8, text)) this.out.push({ t: l, fg: C.BGREEN });
        break;
      }
      case 'sl': this.train(sys); break;
      // television
      case 'tv': case 'ch': case 'channel': {
        const n = parseInt(args[0], 10);
        if (!args.length) { P(' 1  PC-1'); SCENES.forEach((s, i) => P(`${String(i + 2).padStart(2)}  ${s.title}`)); }
        else if (n >= 1 && n <= SCENES.length + 1) { sys.channel = n - 1 || SCENES.length + 1; sys._home = 'shell'; sys.tune(+1); }
        else P(`ch: 1 to ${SCENES.length + 1}`);
        break;
      }
      case 'theme': case 'color': case 'colour':
        if (!sys.setTheme((args[0] || '').toLowerCase())) P('theme: color green amber white');
        break;
      case 'vol': case 'volume': {
        const n = parseInt(args[0], 10);
        if (n >= 0 && n <= 10) { sys.audio.setVolume(n / 10); sys.vol(0); } else P(`vol: ${Math.round(sys.audio.volume * 10)}  (0 to 10)`);
        break;
      }
      case 'degauss': sys.degauss(); break;
      case 'intro': sessionStorage.removeItem('pc1.booted'); sys.audio.stopAll(); sys.booted = false; sys.run('intro', { then: 'home' }); break;
      case 'reboot': sessionStorage.removeItem('pc1.booted'); sys.audio.stopAll(); sys.run('boot', { then: 'shell' }); break;
      case 'poweroff': case 'shutdown': case 'halt': sys.powerOff(); break;
      case 'sounds': case 'sound': {
        if (!sys.audio.unlocked) { P('sound is muted until a key or a click reaches the page'); break; }
        if (args[0] && CUES[args[0]]) { if (CUES[args[0]].loop) sys.audio.loop(args[0], !sys.audio.loops[args[0]]); else sys.audio.play(args[0]); P('playing ' + args[0]); break; }
        P('sounds <name>', C.BWHITE);
        for (const [k, c] of Object.entries(CUES)) P(`  ${k.padEnd(8)}${c.file}${c.from !== undefined ? `  ${c.from}s +${c.len}s` : ''}${c.loop ? '  loop' : ''}`);
        break;
      }
      case 'neofetch': case 'fetch': case 'sysinfo': {
        const f = sys.facts();
        const art = ['  ┌──────────┐ ', '  │ ▛▀▜  ▗▖  │ ', '  │ ▙▄▟ ▐▌   │ ', '  │ ▌    ▝▘  │ ', '  └──┬────┬──┘ ', '  ▟▀▀▀▀▀▀▀▀▀▀▙ ', '  ▀▀▀▀▀▀▀▀▀▀▀▀ '];
        const info = [['guest', '@pc-1'], ['OS', `PC-1 2.6 on ${f.os}`], ['Browser', f.browser], ['CPU', f.cores ? `${f.cores} threads` : 'not reported'], ['Memory', f.memGB ? `${f.memGB} GB${f.memGB >= 8 ? ' or more' : ''}` : 'not reported'], ['Display', `${f.screen} x${Math.round(f.dpr * 100) / 100}`], ['Text', f.text], ['Tube', f.webgl ? 'WebGL' : 'flat']];
        if (sys.wide) info.forEach(([k, v], i) => this.out.push({ t: (art[i] || ' '.repeat(15)) + `${k}${k === 'guest' ? '' : ': '}${v}`.slice(0, this.width() - 15), fg: C.BGREEN }));
        else info.forEach(([k, v]) => P(`${k}${k === 'guest' ? '' : ': '}${v}`));
        break;
      }
      case 'top': case 'htop': this.top(sys); break;
      case 'ping': this.ping(sys, args[0]); break;
      default:
        if (scene >= 0) { sys.channel = scene + 1; sys._home = 'shell'; sys.tune(+1); }
        else if (game) go(game.id);
        else if (PROGRAMS[name] && sys.has(PROGRAMS[name])) go(PROGRAMS[name]);
        else if (node(this.fs, resolve(this.cwd, cmd)) !== undefined) P(`${cmd}: Permission denied`);
        else P(`${cmd}: command not found`);
    }
  },
  names() {
    return [...new Set([...HELP.flatMap(([, c]) => c.split(' ')), 'help', 'man', 'exit', 'sudo', 'rm', 'matrix', ...SCENES.map((s) => s.id)])].sort();
  },
  complete() {
    const before = this.input.slice(0, this.cur), m = before.match(/(\S*)$/), word = m[1];
    const first = !/\s/.test(before.trimStart());
    let cands;
    if (first) cands = this.names().filter((n) => n.startsWith(word));
    else {
      const slash = word.lastIndexOf('/'), dir = slash >= 0 ? word.slice(0, slash + 1) : '', base = word.slice(slash + 1);
      const n = node(this.fs, resolve(this.cwd, dir || '.')) ?? {};
      cands = typeof n === 'object' ? Object.keys(n).filter((k) => k.startsWith(base)).map((k) => dir + k + (typeof n[k] === 'object' ? '/' : '')) : [];
    }
    if (!cands.length) return;
    let common = cands[0];
    for (const c of cands) while (!c.startsWith(common)) common = common.slice(0, -1);
    if (cands.length > 1 && common === word) { this.print(this.prompt() + this.input, C.GREEN); this.print(cands.join('  ')); return; }
    const add = common.slice(word.length) + (cands.length === 1 && !common.endsWith('/') ? ' ' : '');
    this.input = before + add + this.input.slice(this.cur); this.cur += add.length;
  },

  // ---------- things that take over the screen for a while ----------
  train(sys) {
    const t0 = sys.t, w = TRAIN[0].length;
    this.busy = { frame: (v) => {
      const x = Math.round(v.cols - (sys.t - t0) * 34), y = Math.max(0, v.rows - TRAIN.length - 2);
      const puff = Math.floor((sys.t - t0) * 6) % 3;
      v.text(x + 6, y - 2 - puff, ['(  )', ' ( )', '  ()'][puff], C.WHITE);
      TRAIN.forEach((l, i) => v.text(x, y + i, l, C.BGREEN));
      if (Math.floor((sys.t - t0) * 6) !== Math.floor((sys.t - sys.dt - t0) * 6)) sys.audio.beep(90 + Math.random() * 30, 0.05, 0.05);
      return x + w > 0;
    } };
  },
  melt(sys) {
    const t0 = sys.t, s = sys.scr;
    let drop = null;
    sys.audio.play('static', { vol: 0.5, rate: 0.6 });
    this.busy = { post: true, frame: () => {
      if (!drop || drop.length !== s.cols) drop = Float32Array.from({ length: s.cols }, () => 0.4 + Math.random() * 1.6);
      const age = sys.t - t0, cells = s.cells, W = s.cols, H = s.rows;
      for (let x = 0; x < W; x++) {
        const d = Math.min(H, Math.floor(Math.max(0, age - drop[x] * 0.5) * drop[x] * 14));
        if (!d) continue;
        for (let y = H - 1; y >= 0; y--) cells[y * W + x] = y - d >= 0 ? cells[(y - d) * W + x] : (s.font.space | (7 << 16));
      }
      sys.crt.u.glitch = Math.min(0.5, age * 0.25);
      if (age < 3.4) return true;
      sys.crt.u.glitch = 0; sys.glitch(1, 0.5);
      this.out = [];
      this.print('rm: cannot remove \'/\': Read-only file system');
      this.print('Nice try.', C.BWHITE);
      return false;
    } };
  },
  top(sys) {
    const t0 = sys.t;
    this.busy = { clear: true, keys: true, frame: (v) => {
      const mem = performance.memory, up = Math.floor((performance.now() - sys.startedAt) / 1000);
      const rows = [
        ['FRAME RATE', `${sys.fps.toFixed(1)} fps`], ['FRAME TIME', `${(1000 / Math.max(1, sys.fps)).toFixed(1)} ms`],
        ['JS HEAP', mem ? `${(mem.usedJSHeapSize / 1048576).toFixed(1)} MB of ${(mem.totalJSHeapSize / 1048576).toFixed(1)} MB` : 'not reported by this browser'],
        ['TEXT GRID', `${sys.cols}x${sys.rows} = ${sys.cols * sys.rows} cells`], ['PICTURE', `${sys.crt.canvas.width}x${sys.crt.canvas.height} px`],
        ['SOUND', sys.audio.unlocked ? `on, volume ${Math.round(sys.audio.volume * 10)}/10` : 'muted'], ['UPTIME', `${Math.floor(up / 60)} min ${up % 60} s`],
      ];
      v.text(1, 1, 'top', C.BWHITE); v.text(6, 1, 'q to quit', C.GREEN);
      rows.forEach(([k, val], i) => { v.text(1, 3 + i, k.padEnd(12), C.GREEN); v.text(13, 3 + i, val.slice(0, v.cols - 14), C.BGREEN); });
      // real frame rate history, one sample every few frames
      this.fpsLog = this.fpsLog || [];
      if (sys.frameNo % 6 === 0) { this.fpsLog.push(sys.fps); if (this.fpsLog.length > 200) this.fpsLog.shift(); }
      const gy = 4 + rows.length, gh = Math.max(3, Math.min(8, v.rows - gy - 2)), gw = v.cols - 2, log = this.fpsLog.slice(-gw);
      const max = Math.max(60, ...log);
      v.text(1, gy, `fps, last ${log.length} samples, scale 0 to ${Math.round(max)}`, C.GREEN);
      log.forEach((f, i) => { const h = f / max * gh * 8; for (let r = 0; r < gh; r++) { const part = Math.max(0, Math.min(8, Math.round(h - (gh - 1 - r) * 8))); if (part) v.put(1 + i, gy + 1 + r, ' ▁▂▃▄▅▆▇█'[part], C.BGREEN); } });
      return sys.t - t0 < 3600;
    } };
  },
  async ping(sys, host) {
    if (host && !/^(plantincarrenard\.com|localhost|pc-1|127\.0\.0\.1)$/.test(host)) { this.print(`ping: ${host}: this page may only talk to its own server`); return; }
    const gen = sys.gen, times = [];
    this.busy = { frame: () => sys.gen === gen && this.pinging };
    this.pinging = true;
    this.print(`PING ${location.host} (4 requests for a 0-byte answer)`);
    for (let i = 0; i < 4 && sys.gen === gen && this.pinging; i++) {
      const t = performance.now();
      try { await fetch('assets/icon_16_16.ico?' + Math.random(), { method: 'HEAD', cache: 'no-store' }); const ms = performance.now() - t; times.push(ms); this.print(`reply from ${location.host}: seq=${i + 1} time=${ms.toFixed(1)} ms`); }
      catch { this.print(`seq=${i + 1} no answer`); }
      await new Promise((r) => setTimeout(r, 500));
    }
    if (times.length) this.print(`min ${Math.min(...times).toFixed(1)} ms, avg ${(times.reduce((a, b) => a + b, 0) / times.length).toFixed(1)} ms, max ${Math.max(...times).toFixed(1)} ms`);
    this.pinging = false; this.busy = null;
  },

  // ---------- input ----------
  key(sys, e) {
    if (this.busy) {
      if (e.key === 'q' || e.key === 'Escape' || (e.ctrl && e.key === 'c')) { this.busy = null; this.pinging = false; sys.crt.u.glitch = 0; }
      return true;
    }
    const inp = [...this.input];
    if (e.ctrl) {
      if (e.key === 'l') this.out = [];
      else if (e.key === 'c') { this.print(this.prompt() + this.input + '^C', C.GREEN); this.input = ''; this.cur = 0; }
      else if (e.key === 'u') { this.input = ''; this.cur = 0; }
      else if (e.key === 'd') sys.go('home');
      return true;
    }
    switch (e.key) {
      case 'Enter': { const l = this.input; this.input = ''; this.cur = 0; this.exec(sys, l); break; }
      case 'Backspace': if (this.cur > 0) { inp.splice(--this.cur, 1); this.input = inp.join(''); } break;
      case 'Delete': inp.splice(this.cur, 1); this.input = inp.join(''); break;
      case 'ArrowLeft': this.cur = Math.max(0, this.cur - 1); break;
      case 'ArrowRight': this.cur = Math.min(inp.length, this.cur + 1); break;
      case 'Home': this.cur = 0; break;
      case 'End': this.cur = inp.length; break;
      case 'ArrowUp': if (this.hist.length) { this.hi = this.hi < 0 ? this.hist.length - 1 : Math.max(0, this.hi - 1); this.input = this.hist[this.hi]; this.cur = [...this.input].length; } break;
      case 'ArrowDown': if (this.hi >= 0) { this.hi++; if (this.hi >= this.hist.length) { this.hi = -1; this.input = ''; } else this.input = this.hist[this.hi]; this.cur = [...this.input].length; } break;
      case 'PageUp': this.scroll = Math.min(Math.max(0, this.out.length - 3), this.scroll + 8); break;
      case 'PageDown': this.scroll = Math.max(0, this.scroll - 8); break;
      case 'Tab': this.complete(); break;
      case 'Escape': if (this.input) { this.input = ''; this.cur = 0; } else return false; break;
      default:
        if (e.char) { inp.splice(this.cur++, 0, e.char); this.input = inp.join(''); this.scroll = 0; } else return false;
    }
    return true;
  },
  pointer(sys, e) { // drag to scroll back, for fingers
    const max = Math.max(0, this.out.length - 3);
    if (e.type === 'down') this.drag = { y: e.fy, s: this.scroll };
    else if (e.type === 'move' && this.drag) this.scroll = Math.max(0, Math.min(max, this.drag.s + Math.round(e.fy - this.drag.y)));
    else if (e.type === 'up') this.drag = null;
  },
  wheel(sys, d) { this.scroll = Math.max(0, Math.min(Math.max(0, this.out.length - 3), this.scroll - d * 3)); },
  frame(sys) {
    const s = sys.scr;
    this.sys = sys;
    s.clear();
    const quick = sys.coarse ? ['help', 'ls', 'joke', 'tv', 'arcade'] : [];
    const v = chrome(sys, 'TERMINAL', sys.coarse ? [] : [['TAB', 'COMPLETE'], ['↑', 'HISTORY']]);
    const b = this.busy;
    if (b && b.clear) { s.cursor.on = false; if (!b.frame(v)) this.busy = null; return; }
    const rows = v.rows - (quick.length ? 2 : 0), prompt = this.prompt();
    // output, bottom aligned above the input line
    const inputLines = Math.max(1, Math.ceil((prompt.length + [...this.input].length + 1) / (v.cols - 2)));
    const room = rows - (b ? 0 : inputLines);
    const end = this.out.length - this.scroll, start = Math.max(0, end - room);
    const y0 = Math.min(0, 0);
    let y = y0;
    for (let i = start; i < end; i++) v.text(1, y++, this.out[i].t, this.out[i].fg);
    if (this.scroll) v.right(0, ` -${this.scroll} `, C.BLACK, C.GREEN, 1);
    if (b) { s.cursor.on = false; if (!b.frame(v)) { if (this.busy === b) this.busy = null; } return; }
    // input line, wrapped
    const full = prompt + this.input, w = v.cols - 2;
    for (let i = 0, k = 0; i < inputLines; i++, k += w) {
      const part = [...full].slice(k, k + w).join('');
      v.text(1, y + i, part, C.BGREEN);
      if (i === 0) v.text(1, y, prompt.slice(0, w), C.GREEN);
    }
    const cp = prompt.length + this.cur;
    s.cursor.x = v.ox + 1 + (cp % w); s.cursor.y = v.oy + y + Math.floor(cp / w); s.cursor.on = this.scroll === 0;
    // phones: commands to tap
    if (quick.length) {
      let x = 1;
      for (const q of quick) {
        const wq = q.length + 2;
        const hover = sys.hot(v.ox + x, v.oy + v.rows - 1, wq, 1, () => { this.input = ''; this.cur = 0; this.exec(sys, q); });
        v.text(x, v.rows - 1, ` ${q} `, C.BLACK, hover ? C.BWHITE : C.GREEN);
        x += wq + 1;
      }
    }
  },
};
