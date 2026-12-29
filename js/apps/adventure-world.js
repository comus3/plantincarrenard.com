// The inside of the PC-1: rooms, things, parser and rules. No DOM here.
// A game is a plain object `s` (saved as JSON); run(s, line) returns what to print and what to play.

export const GLOW = 45;       // moves a charged phosphor grain gives light
const DIP = 4;                // moves between two power dips in the RAM, while it is not refreshed

export const DIRS = ['n', 's', 'e', 'w', 'u', 'd'];
export const DIR_WORD = { n: 'north', s: 'south', e: 'east', w: 'west', u: 'up', d: 'down' };

export const ROOMS = {
  glass: { name: 'Behind the Glass', exits: { n: 'cathedral', d: 'board' },
    text: 'A curved wall of thick glass. Beyond it, very large and out of focus, a room you were in a minute ago. You are the height of a dot of text. A cursor waits here, blinking.' },
  cathedral: { name: 'The Picture Tube', exits: { s: 'glass', u: 'gun' },
    text: 'A cathedral of glass with no air in it, which you have decided not to think about. High above, the beam sweeps left to right, line after line, painting the far wall green.' },
  gun: { name: 'Electron Gun Loft', exits: { d: 'cathedral' },
    text: 'A warm loft in the neck of the tube. The gun throws the beam from here and never misses. A red button on the wall says DEGAUSS. Somebody wanted it pushed.' },
  board: { name: 'The Main Board', exits: { u: 'glass', n: 'keys', e: 'rom', w: 'ram', s: 'harbour', d: 'psu' },
    text: 'A green plain crossed by copper roads. Black chips stand about like warehouses. White lettering printed on the ground names the districts.' },
  keys: { name: 'The Keyboard Matrix', exits: { s: 'board', e: 'spacebar' },
    text: 'A field of giant steel springs, each with a square roof. Now and then one slams down by itself. To the east the roofs merge into one very long one.' },
  spacebar: { name: 'Under the Space Bar', exits: { w: 'keys' }, dark: true,
    text: 'A long low hall under the space bar. Years of dust lie in soft drifts, with fossil hairs and one staple bent beyond repair.' },
  rom: { name: 'The ROM Library', exits: { w: 'board', n: 'stacks', d: 'reset' },
    text: 'Shelves to the ceiling, every book sealed shut at the factory. Nothing here has changed since, and nothing will. A round hatch in the floor is numbered FFFC.' },
  stacks: { name: 'The Deep Stacks', exits: { s: 'rom' }, dark: true,
    text: 'The back of the library, where addresses run high and visitors run out. One book lies open on a lectern. It was printed open.' },
  ram: { name: 'RAM City', exits: { e: 'board', n: 'tower', w: 'chargen' },
    text: 'Identical little houses in perfect rows, lit from inside. The people keep asking each other their names. A clock tower stands to the north.' },
  tower: { name: 'The Refresh Tower', exits: { s: 'ram' },
    text: 'Inside the tower, a great wheel meant to go round the city and remind every house what it holds. It should turn a few thousand times a second.' },
  chargen: { name: 'The Character Generator', exits: { e: 'ram' },
    text: 'Where letters are born. A press stamps dot patterns, eight wide and sixteen tall, and rows of newborn As and Qs dry on racks.' },
  harbour: { name: 'Expansion Harbour', exits: { n: 'board', w: 'sound', e: 'cassette' },
    text: 'A stone quay along the expansion port. Outside is a dark sea of nothing plugged in. One ship is tied up, and a tide board stands by the gangway.' },
  sound: { name: 'The Sound Workshop', exits: { e: 'harbour', d: 'speaker' },
    text: 'Square waves hang on the walls in order of size. In the middle, a brass horn and three fat keys: LOW, MIDDLE and HIGH. Not one curve in the building.' },
  speaker: { name: 'The Speaker Cavern', exits: { u: 'sound' },
    text: 'You stand at the throat of an enormous paper cone. It breathes slightly. A cable and its socket lie at your feet.' },
  cassette: { name: 'The Cassette Interface', exits: { w: 'harbour', s: 'crystal' },
    text: 'A tape deck the size of a mill. Two spoked reels, a REWIND button and a PLAY button you would need your whole weight for.' },
  crystal: { name: 'The Clock Chamber', exits: { n: 'cassette' },
    text: 'A quartz crystal hums in a silver can, counting. Every tick goes through your teeth. It is pleasantly warm here.' },
  psu: { name: 'The Power Supply', exits: { u: 'board', e: 'heatsink' },
    text: 'The engine room. A transformer hums a low and personal hum. Warning triangles everywhere, all of them sincere.' },
  heatsink: { name: 'Heat Sink Pass', exits: { w: 'psu' }, dark: true,
    text: 'A mountain pass between tall aluminium fins. Hot air climbs past you without saying anything.' },
  reset: { name: 'The Reset Vector', exits: { u: 'rom' },
    text: 'A small round chamber where the machine decides where to wake. A square socket, a tiny terminal, two bare contacts, and in the middle one button: RESET.' },
};

// at: room id, or '' while the thing is not anywhere yet. line: how the room mentions it.
export const THINGS = {
  cursor: { name: 'cursor', at: 'glass', nouns: ['cursor'], adj: ['blinking'], who: true, acts: ['talk to'],
    desc: 'A solid block, one character wide. It blinks once for yes and twice for no, and it has nothing else.' },
  window: { name: 'glass', at: 'glass', nouns: ['glass', 'window', 'wall', 'room', 'screen'], adj: ['curved', 'thick'], fixed: true,
    desc: 'Through it: a chair, a lamp, a cup going cold. All enormous. You would like to be back there.' },
  beam: { name: 'beam', at: 'cathedral', nouns: ['beam', 'light', 'wall'], adj: ['electron'], fixed: true, acts: [],
    desc: 'It crosses the sky, snaps back, drops one line and starts again. Whatever it touches glows for a while.' },
  phosphor: { name: 'grain of phosphor', at: 'cathedral', nouns: ['phosphor', 'grain', 'lamp'], adj: ['glowing', 'green'],
    line: 'A loose grain of phosphor lies here, glowing.',
    desc: (s) => (s.glow > 0 ? `A green grain you can hold in two arms. It glows: about ${s.glow} moves of light left.` : 'A dull green grain. It needs the beam again.') },
  button: { name: 'degauss button', at: 'gun', nouns: ['button', 'degauss'], adj: ['red', 'degauss'], fixed: true, acts: ['push'],
    desc: 'Red, round and very inviting.' },
  gun: { name: 'electron gun', at: 'gun', nouns: ['gun'], adj: ['electron'], fixed: true,
    desc: 'A stack of metal collars, glowing orange at the back. Do not stand in front of it.' },
  sign: { name: 'lettering', at: 'board', nouns: ['lettering', 'letters', 'sign', 'silkscreen', 'ground', 'districts'], adj: ['white', 'printed'], fixed: true, acts: ['read'],
    read: 'NORTH: KEYBOARD. EAST: ROM. WEST: RAM. SOUTH: PORT. BELOW: DANGER, MAINS.', desc: 'White paint on green board. It can be read.' },
  chips: { name: 'chips', at: 'board', nouns: ['chips', 'chip', 'warehouses', 'roads', 'traces', 'copper'], adj: ['black'], fixed: true,
    desc: 'Black boxes with silver legs. Whatever they do, they are doing it quietly.' },
  keycap: { name: 'ESC keycap', at: 'keys', nouns: ['keycap', 'cap', 'roof', 'esc'], adj: ['loose', 'esc', 'square'], fixed: true, acts: ['pull', 'push'],
    line: 'The roof marked ESC sits crooked on its spring, loose.',
    desc: (s) => (s.f.cap ? 'The ESC roof lies upside down where you threw it.' : 'It wobbles. A good pull would take it off.') },
  spring: { name: 'spring', at: '', nouns: ['spring', 'coil'], adj: ['steel', 'small'],
    line: 'A spring lies free where the ESC key was.', desc: 'A steel coil, taller than you, still eager to push against something.' },
  springs: { name: 'springs', at: 'keys', nouns: ['springs', 'field'], adj: ['giant'], fixed: true,
    desc: 'All bolted down and very busy. One roof, ESC, does not sit straight.' },
  crumb: { name: 'biscuit crumb', at: 'spacebar', nouns: ['crumb', 'biscuit', 'food'], adj: ['biscuit', 'old'],
    line: 'A biscuit crumb as big as your torso rests in the dust.', desc: 'Stale beyond history. Somebody would still love it.' },
  dust: { name: 'dust', at: 'spacebar', nouns: ['dust', 'drifts', 'staple', 'hairs', 'hair'], adj: ['soft'], fixed: true, desc: 'You will be finding it in your pockets for weeks.' },
  moth: { name: 'moth', at: 'rom', nouns: ['moth', 'bug', 'insect'], adj: ['dusty', 'old'], who: true, acts: ['talk to'],
    line: 'A dusty moth sits on the returns desk. A genuine bug.',
    desc: (s) => (s.f.moth ? 'Full of biscuit and content. One wing still has a relay mark on it.' : 'She eyes you, then your pockets. She looks hungry. Books here are sealed, so there is nothing to chew.') },
  books: { name: 'books', at: 'rom', nouns: ['books', 'shelves', 'shelf'], adj: ['sealed'], fixed: true, acts: ['read'],
    read: 'Sealed. The spines say BASIC, FONT, and HOW TO START.', desc: 'Read only. Very much so.' },
  hatch: { name: 'hatch', at: 'rom', nouns: ['hatch', 'trapdoor'], adj: ['round', 'fffc'], fixed: true, acts: ['open'],
    desc: (s) => (s.f.moth ? 'Open. A ladder goes down.' : 'Numbered FFFC and stuck fast. The moth appears to be sitting on the release.') },
  book: { name: 'book of vectors', at: 'stacks', nouns: ['book', 'lectern', 'page', 'vectors'], adj: ['open', 'vector'], fixed: true, acts: ['read'],
    line: 'The open book is titled THE BOOK OF VECTORS.',
    read: 'WHEN RESET, THE MACHINE READS TWO BYTES AT FFFC AND WAKES AT THE ADDRESS THEY SPELL. THE LOW BYTE IS WRITTEN FIRST, THE HIGH BYTE SECOND, AS IS OUR CUSTOM. A TRAVELLER WRITES THERE THE ADDRESS OF OUTSIDE, GIVES THE VECTOR HIS SHAPE AND A SPARK, AND PRESSES RESET.',
    desc: 'Printed, not written. The page cannot be turned, only read.' },
  mayor: { name: 'mayor', at: 'ram', nouns: ['mayor', 'man', 'people', 'citizen'], adj: ['forgetful'], who: true, acts: ['talk to'],
    line: 'The mayor, wearing a sash that says MAYOR in case, stands in the square.',
    desc: (s) => (s.f.wheel ? 'He looks like a man who has remembered everything at once.' : 'He has written YOU ARE THE MAYOR on the back of his hand.') },
  houses: { name: 'houses', at: 'ram', nouns: ['houses', 'house', 'city'], adj: ['little', 'identical'], fixed: true, desc: 'Each holds one byte and is very protective of it, while it remembers.' },
  wheel: { name: 'refresh wheel', at: 'tower', nouns: ['wheel', 'hub', 'axle', 'mechanism', 'catch'], adj: ['refresh', 'great'], fixed: true, acts: ['turn', 'push'],
    desc: (s) => (s.f.wheel ? 'Spinning happily, far too fast to see.' : s.f.sprung ? 'The spring is seated under the catch. The wheel only wants a push.' : 'The catch at its hub should be held up by a spring. There is no spring. There is an empty seat for one.') },
  press: { name: 'press', at: 'chargen', nouns: ['press', 'tray', 'bed', 'machine', 'lens'], adj: ['stamping'], fixed: true,
    desc: (s) => `It stamps into a blank tile whatever its lens sees, and it needs light to see: its own lamp died long ago. The tray ${s.at.tile === 'press' ? 'holds a tile' : 'is empty and tile shaped'}.` },
  lever: { name: 'lever', at: 'chargen', nouns: ['lever', 'handle'], adj: [], fixed: true, acts: ['pull'], desc: 'It works the press.' },
  letters: { name: 'letters', at: 'chargen', nouns: ['letters', 'racks', 'rack'], adj: ['newborn'], fixed: true, desc: 'Eight by sixteen, every one. A Q complains about its tail.' },
  ship: { name: 'ship', at: 'harbour', nouns: ['ship', 'ferry', 'boat', 'gangway', 'hatchway'], adj: ['one'], fixed: true,
    desc: (s) => (s.f.ferry ? 'The hold is open. She carries blank tiles, mostly.' : 'The PARALLEL, eight lanes wide. Shut tight, snoring.') },
  captain: { name: 'captain', at: 'harbour', nouns: ['captain', 'sailor'], adj: ['old'], who: true, acts: ['talk to'],
    line: 'The captain is aboard, somewhere.',
    desc: (s) => (s.f.ferry ? 'A small square man with a beard of solder.' : 'You can hear him snore through the hull. He only wakes for a proper hail.') },
  tide: { name: 'tide board', at: 'harbour', nouns: ['board', 'tide', 'notice'], adj: ['tide'], fixed: true, acts: ['read'],
    read: 'TO HAIL THE PARALLEL, SOUND THE WORKSHOP HORN:  ▂▂  ▂▂  ▇▇  (short waves are low, tall waves are high).',
    desc: 'A painted board with three waves on it.' },
  horn: { name: 'horn', at: 'sound', nouns: ['horn', 'waves'], adj: ['brass', 'square'], fixed: true, acts: ['use'], desc: 'It points east, at the harbour. The three keys drive it.' },
  low: { name: 'low key', at: 'sound', nouns: ['key', 'keys', 'low'], adj: ['low', 'fat', 'first'], fixed: true, acts: ['push'], note: 147, desc: 'The fattest of the three.' },
  middle: { name: 'middle key', at: 'sound', nouns: ['key', 'keys', 'middle'], adj: ['middle', 'mid', 'fat', 'second'], fixed: true, acts: ['push'], note: 294, desc: 'Of middling fatness.' },
  high: { name: 'high key', at: 'sound', nouns: ['key', 'keys', 'high'], adj: ['high', 'fat', 'third'], fixed: true, acts: ['push'], note: 587, desc: 'Thin for a fat key.' },
  cone: { name: 'cone', at: 'speaker', nouns: ['cone', 'speaker', 'paper'], adj: ['paper', 'enormous'], fixed: true, desc: 'Brown paper and a big magnet. It can only speak if something is plugged in.' },
  cable: { name: 'speaker cable', at: 'speaker', nouns: ['cable', 'plug', 'wire', 'lead'], adj: ['speaker', 'loose'], fixed: true, acts: ['push'],
    desc: (s) => (s.f.cable ? 'Plugged in. A faint hiss says so.' : 'Unplugged. The label reads TO CASSETTE.') },
  socket: { name: 'speaker socket', at: 'speaker', nouns: ['socket', 'jack', 'hole'], adj: ['speaker', 'empty'], fixed: true, desc: 'Just the shape of the plug.' },
  deck: { name: 'tape deck', at: 'cassette', nouns: ['deck', 'recorder', 'machine'], adj: ['tape'], fixed: true,
    desc: (s) => (s.f.tapeIn ? (s.f.wound ? 'Loaded and wound back to the start.' : 'Loaded. The tape is wound to the very end.') : 'Empty. It takes a cassette.') },
  play: { name: 'play button', at: 'cassette', nouns: ['button', 'play'], adj: ['play'], fixed: true, acts: ['push'], desc: 'A triangle.' },
  rewind: { name: 'rewind button', at: 'cassette', nouns: ['button', 'rewind'], adj: ['rewind'], fixed: true, acts: ['push'], desc: 'Two triangles, going backwards.' },
  reels: { name: 'reels', at: 'cassette', nouns: ['reels', 'reel', 'spokes'], adj: ['spoked'], fixed: true, acts: ['turn'], desc: 'Spoked, and taller than a door would be, if you still had a door.' },
  tape: { name: 'cassette', at: 'crystal', nouns: ['cassette', 'tape'], adj: ['labelled', 'warm'],
    line: 'A cassette leans against the silver can, keeping warm.', desc: 'The label says, in pencil, DIRECTIONS HOME. Wound to the end.' },
  quartz: { name: 'crystal', at: 'crystal', nouns: ['crystal', 'quartz', 'can', 'clock'], adj: ['quartz', 'silver'], fixed: true, desc: 'It has been counting since power on and has not lost its place.' },
  tile: { name: 'blank tile', at: '', nouns: ['tile', 'shape', 'glyph', 'card'], adj: ['blank', 'stamped', 'square'],
    line: 'A blank tile from the ship\'s hold waits on the quay.',
    desc: (s) => (s.f.shaped ? 'Eight by sixteen dots: a small worried figure. It is unmistakably you.' : 'A square of nothing, eight dots wide and sixteen tall, waiting for a shape.') },
  capacitor: { name: 'capacitor', at: 'psu', nouns: ['capacitor', 'spark', 'barrel'], adj: ['big', 'charged', 'fat'],
    line: 'A charged capacitor, a barrel with two bare legs, sits loose in its clip.',
    desc: 'A blue barrel holding one excellent spark. Its legs are bare.' },
  transformer: { name: 'transformer', at: 'psu', nouns: ['transformer', 'engine', 'triangles'], adj: ['humming'], fixed: true, desc: 'Do not lick it.' },
  sleeve: { name: 'rubber sleeve', at: 'heatsink', nouns: ['sleeve', 'rubber', 'glove', 'tube'], adj: ['rubber', 'black'],
    line: 'A rubber sleeve, slipped off some leg long ago, hangs on a fin.', desc: 'A black rubber tube. Wear it on both arms and nothing gets through.' },
  fins: { name: 'fins', at: 'heatsink', nouns: ['fins', 'fin', 'mountain', 'aluminium'], adj: ['tall'], fixed: true, desc: 'Too hot to hug.' },
  slot: { name: 'square socket', at: 'reset', nouns: ['socket', 'slot'], adj: ['square'], fixed: true, desc: (s) => (s.f.seated ? 'Your tile sits in it.' : 'Eight by sixteen. It asks: WHO WAKES?') },
  terminal: { name: 'terminal', at: 'reset', nouns: ['terminal', 'keyboard', 'vector', 'address'], adj: ['tiny'], fixed: true, acts: ['type'],
    desc: (s) => `It shows the two bytes of the vector: ${s.vec ? s.vec.join(' ') : '-- --'}. TYPE something to change them.` },
  contacts: { name: 'contacts', at: 'reset', nouns: ['contacts', 'contact'], adj: ['bare', 'two'], fixed: true, desc: (s) => (s.f.charged ? 'The capacitor sits across them, humming.' : 'Two bare strips. They want a spark.') },
  reset: { name: 'RESET button', at: 'reset', nouns: ['button', 'reset'], adj: ['reset', 'red'], fixed: true, acts: ['push'], desc: 'One button. No label is needed, but it has one.' },
};

export const POINTS = {
  light: [5, 'bringing light to a dark place'], moth: [10, 'feeding the moth'], book: [5, 'reading the Book of Vectors'],
  spring: [5, 'freeing a spring'], wheel: [15, 'making the city remember'], low: [10, 'learning the low byte'],
  ferry: [10, 'hailing the ferry'], high: [15, 'playing the tape'], shaped: [10, 'getting your shape'],
  sleeve: [5, 'finding insulation'], spark: [10, 'taking the spark'], seated: [5, 'giving the vector your shape'],
  vector: [10, 'writing the address of outside'], charged: [5, 'feeding the vector a spark'], out: [20, 'waking up outside'],
};
export const MAX_SCORE = Object.values(POINTS).reduce((a, [n]) => a + n, 0);

export function newGame() {
  const at = {};
  for (const [k, o] of Object.entries(THINGS)) at[k] = o.at;
  return { v: 1, room: 'glass', at, f: {}, done: {}, score: 0, moves: 0, glow: 0, dip: DIP, mayor: 0, seq: [], vec: null, hint: {}, last: null, ask: null, over: false };
}

// ---------- vocabulary ----------
const VERBS = {
  look: 'look l', examine: 'examine x inspect check describe', take: 'take get grab', drop: 'drop discard', inventory: 'inventory i inv',
  go: 'go walk run climb enter', open: 'open', close: 'close shut', use: 'use apply', put: 'put insert place', connect: 'connect plug attach fit install load',
  push: 'push press hit', pull: 'pull yank remove', turn: 'turn rotate spin wind', read: 'read', talk: 'talk speak greet hello hi', ask: 'ask',
  give: 'give offer feed', type: 'type enter write', wait: 'wait z', help: 'help ?', hint: 'hint', score: 'score', save: 'save',
  restore: 'restore', restart: 'restart', quit: 'quit q exit', xyzzy: 'xyzzy', play: 'play', rewind: 'rewind', blow: 'blow sound toot hail',
  eat: 'eat taste lick', smell: 'smell sniff', listen: 'listen hear', jump: 'jump', sleep: 'sleep nap', sing: 'sing shout scream yell',
  kick: 'kick attack kill break smash punch', kiss: 'kiss hug', touch: 'touch feel rub', wake: 'wake', dance: 'dance', swear: 'damn hell',
};
const VERB_OF = {};
for (const [k, list] of Object.entries(VERBS)) for (const w of list.split(' ')) if (!(w in VERB_OF)) VERB_OF[w] = k;
const DIR_OF = { n: 'n', north: 'n', s: 's', south: 's', e: 'e', east: 'e', w: 'w', west: 'w', u: 'u', up: 'u', upward: 'u', d: 'd', down: 'd', downward: 'd' };
const ARTICLES = ['the', 'a', 'an', 'some', 'my', 'please', 'of'];
const PREPS = ['on', 'onto', 'in', 'into', 'to', 'with', 'at', 'about', 'from', 'under', 'inside', 'across', 'against'];
const OTHER = ['it', 'them', 'all', 'everything', 'around', 'yes', 'y', 'no', 'then', 'and', 'me', 'myself', 'self', 'byte', 'bytes', 'here', 'out', 'off', 'back', 'pick', 'off'];
const VOCAB = new Set([...Object.keys(VERB_OF), ...Object.keys(DIR_OF), ...ARTICLES, ...PREPS, ...OTHER]);
for (const o of Object.values(THINGS)) for (const w of [...o.nouns, ...o.adj]) VOCAB.add(w);

// ---------- helpers ----------
const desc = (s, id) => { const d = THINGS[id].desc; return typeof d === 'function' ? d(s) : d; };
export const nameOf = (s, id) => (id === 'tile' && s.f.shaped ? 'stamped tile' : THINGS[id].name);
export const carried = (s) => Object.keys(THINGS).filter((k) => s.at[k] === 'inv');
export const present = (s) => Object.keys(THINGS).filter((k) => s.at[k] === s.room);
const has = (s, id) => s.at[id] === 'inv';
export const lit = (s) => !ROOMS[s.room].dark || (s.glow > 0 && (has(s, 'phosphor') || s.at.phosphor === s.room));
export function exits(s) {
  const e = { ...ROOMS[s.room].exits };
  if (s.room === 'rom' && !s.f.moth) delete e.d;
  return e;
}
const the = (s, id) => `the ${nameOf(s, id)}`;
const cap = (t) => t[0].toUpperCase() + t.slice(1);
const list = (arr, joint = 'and') => (arr.length < 2 ? arr.join('') : `${arr.slice(0, -1).join(', ')} ${joint} ${arr[arr.length - 1]}`);

// out: lines to print as [text, kind]; fx: what the screen should play
function context(s) {
  const c = { s, out: [], fx: [], turn: true };
  c.say = (t, kind = '') => c.out.push([t, kind]);
  c.no = (t) => { c.say(t); c.fx.push(['buzz']); c.turn = false; };
  c.award = (id) => {
    if (s.done[id]) return;
    s.done[id] = true; s.score += POINTS[id][0];
    c.say(`[ +${POINTS[id][0]} points: ${POINTS[id][1]} ]`, 'score'); c.fx.push(['score']);
  };
  return c;
}

export function look(s, out) {
  const r = ROOMS[s.room];
  if (!lit(s)) { out.push([r.name, 'room'], ['It is perfectly dark. You can find your way back, but you can see nothing. Something that glows would help.', '']); return; }
  out.push([r.name, 'room'], [r.text, '']);
  const lines = present(s).map((k) => THINGS[k]).filter((o) => o.line);
  const extra = [];
  for (const k of present(s)) {
    const o = THINGS[k];
    if (k === 'captain' && !s.f.ferry) continue;
    if (k === 'keycap' && s.f.cap) continue;
    if (k === 'tile' && (s.f.shaped || s.f.tileMoved)) extra.push(`${cap(nameOf(s, k))} lies here.`);
    else if (o.line) extra.push(o.line);
    else if (!o.fixed && !o.who) extra.push(`There is a ${nameOf(s, k)} here.`);
  }
  if (lines.length || extra.length) for (const t of extra) out.push([t, 'obj']);
}

// ---------- hints ----------
const HINTS = [
  { id: 'light', open: (s) => !s.done.light, h: ['Some places inside the machine are unlit.', 'Something in the picture tube glows, and keeps the glow for a while.', 'Go to the Picture Tube (north of the glass) and TAKE PHOSPHOR. Carry it into dark places. Stand under the beam again to recharge it.'] },
  { id: 'moth', open: (s) => !s.f.moth, h: ['The hatch in the library is closed, and somebody is sitting on it.', 'The moth is hungry. Where do crumbs go in a keyboard?', 'Carry light under the space bar (east of the Keyboard), TAKE CRUMB, then GIVE CRUMB TO MOTH.'] },
  { id: 'book', open: (s) => !s.done.book, h: ['A library usually has an instruction or two.', 'The back of the ROM is dark. Bring light.', 'North of the library, with the phosphor: READ BOOK.'] },
  { id: 'wheel', open: (s) => !s.f.wheel, h: ['The city forgets because nothing reminds it.', 'The refresh wheel is missing a spring. Where are there far too many springs?', 'In the Keyboard Matrix: PULL KEYCAP, TAKE SPRING. In the Refresh Tower: USE SPRING ON WHEEL, then TURN WHEEL.'] },
  { id: 'low', open: (s) => !s.f.low, h: ['Somebody in the city knows half of an address.', 'Now that he can remember, let him finish his sentence.', 'In RAM City: TALK TO MAYOR.'] },
  { id: 'ferry', open: (s) => !s.f.ferry, h: ['The ship in the harbour is asleep.', 'The tide board shows three waves. The horn and its three keys are next door.', 'In the Sound Workshop: PUSH LOW KEY, PUSH LOW KEY, PUSH HIGH KEY.'] },
  { id: 'high', open: (s) => !s.f.high, h: ['The other half of the address was recorded.', 'Find the cassette (by the crystal), load it, wind it back, and make sure something can be heard.', 'TAKE TAPE. Plug the cable in the Speaker Cavern. At the deck: PUT TAPE IN DECK, PUSH REWIND, PUSH PLAY.'] },
  { id: 'shaped', open: (s) => !s.f.shaped, h: ['The vector wants to know who is waking. You need your shape.', 'Take the ferry\'s blank tile to where letters are born. The press needs to see you.', 'West of RAM City, with a glowing phosphor: PUT TILE IN PRESS, PULL LEVER, TAKE TILE.'] },
  { id: 'spark', open: (s) => !s.done.spark, h: ['You will need a spark. The engine room has plenty.', 'Its legs are bare. Something made of rubber would help; look east of the engine room, with light.', 'TAKE SLEEVE in Heat Sink Pass, then TAKE CAPACITOR in the Power Supply.'] },
  { id: 'seated', open: (s) => !s.f.seated, h: ['Everything you need goes to the Reset Vector, under the library.', 'The square socket is exactly the size of a tile.', 'PUT TILE IN SOCKET.'] },
  { id: 'vector', open: (s) => !s.f.vector, h: ['The terminal holds the two bytes of the vector.', 'The mayor gave you the low byte, the tape the high byte. The book said which goes first.', 'TYPE "CE FA".'] },
  { id: 'charged', open: (s) => !s.f.charged, h: ['The contacts are bare and dead.', 'You are carrying a spark.', 'USE CAPACITOR ON CONTACTS.'] },
  { id: 'out', open: () => true, h: ['Nothing is missing.', 'There is one button.', 'PUSH RESET.'] },
];
function hint(c) {
  const { s } = c;
  c.turn = false;
  const g = HINTS.find((x) => x.open(s));
  const n = s.hint[g.id] || 0;
  c.say(`(Hint ${Math.min(n + 1, 3)} of 3) ${g.h[Math.min(n, 2)]}`, 'meta');
  s.hint[g.id] = n + 1;
}

// ---------- what things do ----------
function take(c, id) {
  const { s } = c, o = THINGS[id];
  if (s.at[id] === 'inv') return c.no('You already have that.');
  if (o.who) return c.no(`The ${o.name} would rather not be carried.`);
  if (id === 'keycap') return s.f.cap ? c.no('You have no use for a roof.') : pull(c, id);
  if (o.fixed) return c.no(id === 'cable' ? 'It only reaches as far as the socket.' : id === 'book' || id === 'books' ? 'Read only. That includes moving them.' : 'That is not going anywhere.');
  if (id === 'capacitor' && !has(s, 'sleeve')) {
    c.say('You grab the bare legs. There is a white flash and you are sitting across the room with your hair on end. Some insulation, perhaps.');
    c.fx.push(['zap']); return;
  }
  if (s.at[id] === 'press') s.f.tileMoved = true;
  s.at[id] = 'inv';
  c.fx.push(['take']);
  if (id === 'capacitor') { c.say('Arms in the sleeve, you hoist the capacitor onto your back. Behind you the hum grows rougher. Somebody outside will notice.'); c.award('spark'); }
  else if (id === 'phosphor') c.say('You pick up the grain. It is warm, and it lights your hands.');
  else c.say('Taken.');
  if (id === 'spring') c.award('spring');
  if (id === 'sleeve') c.award('sleeve');
}
function drop(c, id) {
  const { s } = c;
  if (!has(s, id)) return c.no('You are not carrying that.');
  c.say(id === 'capacitor' ? 'You put the capacitor down very gently.' : 'Dropped.');
  s.at[id] = s.room;
  if (id === 'tile') s.f.tileMoved = true;
}
function pull(c, id) {
  const { s } = c;
  if (id === 'keycap') {
    if (s.f.cap) return c.no('It is already off.');
    s.f.cap = true; s.at.spring = 'keys'; c.fx.push(['boing']);
    return c.say('You hang off the edge of ESC and kick. The roof flies off with a bang and leaves its spring standing free. Nothing escapes.');
  }
  if (id === 'lever') return lever(c);
  if (id === 'cable') return s.f.cable ? (s.f.cable = false, c.say('You unplug it. Silence.')) : c.no('It is already unplugged.');
  if (id === 'springs') return c.no('Bolted down. The ESC one looks looser than the rest.');
  return c.no('Pulling that achieves nothing.');
}
function lever(c) {
  const { s } = c;
  if (s.at.tile !== 'press') return c.say('The press slams down on an empty tray. A letter-shaped silence.');
  if (s.f.shaped) return c.no('The tile already has your shape. Once is plenty.');
  if (!(has(s, 'phosphor') && s.glow > 0)) return c.no('The lens squints into the gloom and gives up. It needs light on you.');
  s.f.shaped = true; c.fx.push(['stamp']);
  c.say('You hold the phosphor to your face and pull. The lens blinks; the press comes down: KA-CHUNK. In the tray, eight by sixteen dots, is you. A decent likeness.');
  c.award('shaped');
}
function push(c, id) {
  const { s } = c, o = THINGS[id];
  if (o.note) {
    s.seq = [...s.seq, id].slice(-3); c.fx.push(['note', o.note]);
    c.say(`The horn says ${id === 'low' ? 'BWOMP' : id === 'middle' ? 'BAAP' : 'PEEP'}.`);
    if (!s.f.ferry && s.seq.join() === 'low,low,high') {
      s.f.ferry = true; s.at.tile = 'harbour'; c.fx.push(['ferry']);
      c.say('Out on the quay, a hatch bangs. "All right, all right, I heard you!" Something flat slides ashore.');
      c.award('ferry');
    }
    return;
  }
  if (id === 'button') { c.fx.push(['degauss']); return c.say('THOOM. The whole world wobbles, turns briefly purple, and settles. That was worth it.'); }
  if (id === 'keycap') return s.f.cap ? c.no('It is off.') : c.say('It rocks on its spring and springs back crooked. Try the other direction.');
  if (id === 'wheel') return turn(c, id);
  if (id === 'cable' || id === 'socket') return plug(c);
  if (id === 'play') return playTape(c);
  if (id === 'rewind') return rewindTape(c);
  if (id === 'lever') return c.no('The lever only goes the other way: PULL it.');
  if (id === 'reset') return doReset(c);
  if (o.who) return c.no(`The ${o.name} does not care to be pushed.`);
  return c.say('You push. Nothing moves, including your opinion of the plan.');
}
function turn(c, id) {
  const { s } = c;
  if (id === 'wheel') {
    if (s.f.wheel) return c.no('It is spinning. Keep your fingers.');
    if (!s.f.sprung) return c.say('You heave it round a notch. The catch drops and it rolls back. Something should be holding the catch up.');
    s.f.wheel = true; c.fx.push(['spin']);
    c.say('One push. The catch clicks, the spring takes it, and the wheel runs away with itself. All over the city, windows come on and stay on.');
    return c.award('wheel');
  }
  if (id === 'reels') return rewindTape(c);
  return c.no('It does not turn.');
}
function plug(c) {
  const { s } = c;
  if (s.f.cable) return c.no('It is already plugged in.');
  s.f.cable = true; c.fx.push(['take']);
  c.say('You shoulder the plug like a battering ram and run. CLUNK. The cone sighs and begins to hiss.');
}
function rewindTape(c) {
  const { s } = c;
  if (!s.f.tapeIn) return c.say('The empty reels whirl. Very satisfying, no information.');
  if (s.f.wound) return c.no('It is already at the start.');
  s.f.wound = true; c.fx.push(['rewind']);
  c.say('The reels scream backwards and stop with a slap. The tape is at the start.');
}
function playTape(c) {
  const { s } = c;
  if (!s.f.tapeIn) return c.say('PLAY goes down. The empty reels go round. You go nowhere.');
  if (!s.f.wound) return c.say('Clunk. The tape is already at its end. It needs winding back.');
  if (!s.f.cable) return c.say('The reels turn, but nothing is heard. The speaker below seems to be disconnected.');
  s.f.wound = false; s.f.high = true; c.fx.push(['tape']);
  c.say('From below, through the big cone, a tinny voice: "Testing. If you are small and want out, the address of outside has a high byte of F A. That is Foxtrot Alpha. The mayor has the rest. Do not ask him twice in one dip."');
  c.award('high');
}
function doReset(c) {
  const { s } = c;
  const miss = [];
  if (!s.f.seated) miss.push('no shape in the socket');
  if (!s.f.vector) miss.push(s.vec ? 'a vector that points nowhere' : 'no address in the vector');
  if (!s.f.charged) miss.push('no spark on the contacts');
  if (miss.length) { c.fx.push(['buzz']); return c.say(`The button goes down with a dull click and comes back up. The terminal complains: ${list(miss)}.`); }
  s.over = true; c.fx.push(['end']);
  c.say('You stand on the button with both feet.', 'room');
  c.award('out');
}
function typed(c, text) {
  const { s } = c;
  if (!text) return c.no('Type what? For example TYPE "HELLO".');
  if (s.room !== 'reset') return c.say(`Your voice makes a very small "${text}". Nothing here takes dictation.`);
  const hex = text.toUpperCase().replace(/[\s$,]|0X/g, '');
  if (!/^[0-9A-F]{4}$/.test(hex)) return c.no('The terminal beeps. It takes two bytes, as four hex digits.');
  s.vec = [hex.slice(0, 2), hex.slice(2)];
  c.fx.push(['take']);
  c.say(`The terminal reads ${s.vec[0]} ${s.vec[1]}: the machine would wake at $${s.vec[1]}${s.vec[0]}.`);
  s.f.vector = hex === 'CEFA';
  if (s.f.vector) { c.say('$FACE. Where somebody is looking in. That is outside.'); c.award('vector'); }
  else if (hex === 'FACE') c.say('So near. Remember which byte the machine reads first.');
  else c.say('There is nothing at that address but empty memory.');
}
function give(c, id, who) {
  const { s } = c;
  if (!has(s, id)) return c.no('You are not carrying that.');
  if (!THINGS[who].who) return c.no(`${cap(the(s, who))} has no hands, and no interest.`);
  if (who === 'moth' && id === 'crumb') {
    s.at.crumb = ''; s.f.moth = true; c.fx.push(['take']);
    c.say('The moth falls on the crumb. "Biscuit," she says with her mouth full. "Real one. Listen. You want out, you go down. FFFC." She shifts her weight and the hatch in the floor swings open. "Read the book at the back first."');
    return c.award('moth');
  }
  if (who === 'moth') return c.say('"I am a moth," says the moth, "not a coat rack. Bring food."');
  c.say(`The ${THINGS[who].name} looks at it politely and gives it back.`);
}
function talk(c, who) {
  const { s } = c;
  if (who === 'cursor') { c.fx.push(['blink', 1]); return c.say('The cursor blinks once. Yes, it is listening. ASK CURSOR ABOUT something.'); }
  if (who === 'moth') {
    return c.say(s.f.moth ? '"Three things," says the moth. "Your shape, the address of outside, and a spark. Then the button. I would go myself, but I am part of the history now."'
      : '"First computer bug in the building," says the moth. "Retired. I know the way out and I have not eaten since I got here."');
  }
  if (who === 'captain') {
    if (!s.f.ferry) return c.say('A snore answers you from inside the hull.');
    return c.say('"She sails when something is plugged in," says the captain. "So, never. The tile is yours. Letters are made west of the city."');
  }
  if (who === 'mayor') {
    if (s.f.wheel) {
      s.f.low = true; c.fx.push(['take']);
      c.say('"I remember!" says the mayor. "All of it! The low byte of outside is C E. Charlie Echo. I have been sitting on that for years."');
      return c.award('low');
    }
    const parts = ['"Ah, a visitor. You will be wanting..."', '"...the address. Yes. The low part of it..."', '"...which I have here somewhere, it is..."', '"...it begins with a letter..."'];
    c.say(parts[Math.min(s.mayor++, parts.length - 1)]);
    return;
  }
  return c.no('It has nothing to say.');
}
function ask(c, about) {
  const { s } = c;
  const yes = (() => {
    if (/out|escape|home|win|leave/.test(about)) return true;
    const id = Object.keys(THINGS).find((k) => THINGS[k].nouns.some((n) => about.split(' ').includes(n)));
    if (!id) return null;
    return ['phosphor', 'crumb', 'spring', 'wheel', 'mayor', 'moth', 'book', 'tape', 'cable', 'horn', 'tide', 'tile', 'press', 'sleeve', 'capacitor', 'slot', 'terminal', 'contacts', 'reset', 'hatch'].includes(id) && !(id === 'crumb' && s.f.moth);
  })();
  if (yes === null) { c.fx.push(['blink', 3]); return c.say('The cursor flickers uncertainly. It only knows about things, and about getting out.'); }
  c.fx.push(['blink', yes ? 1 : 2]);
  c.say(yes ? 'The cursor blinks once. Yes.' : 'The cursor blinks twice. No.');
}

const HELP = 'Type short orders: LOOK (L), EXAMINE (X) something, TAKE, DROP, INVENTORY (I), N S E W U D, OPEN, PUSH, PULL, TURN, READ, USE a ON b, GIVE a TO someone, TALK TO someone, TYPE "text", WAIT (Z). Also HINT, SCORE, SAVE, RESTORE, RESTART, QUIT. IT means the last thing you named. PageUp and PageDown scroll back.';

// ---------- the parser ----------
function resolve(c, words, after) {
  // a noun phrase to one thing id; null when it cannot be (a reply has been given)
  const { s } = c;
  let w = words.filter((x) => !ARTICLES.includes(x));
  if (!w.length) return null;
  if (w.length === 1 && (w[0] === 'it' || w[0] === 'them')) {
    if (!s.last) { c.no('I do not know what "it" means yet.'); return null; }
    if (s.at[s.last] !== s.room && s.at[s.last] !== 'inv' && !(s.at[s.last] === 'press' && s.room === 'chargen')) { c.no(`You don't see ${the(s, s.last)} here.`); return null; }
    return s.last;
  }
  const match = (id) => {
    const o = THINGS[id];
    return w.every((x) => o.nouns.includes(x) || o.adj.includes(x));
  };
  const here = Object.keys(THINGS).filter((k) => s.at[k] === s.room || s.at[k] === 'inv' || (s.at[k] === 'press' && s.room === 'chargen'));
  let found = here.filter(match);
  if (found.length > 1) {
    // a word that is a noun of one thing beats the same word as an adjective of another
    const exact = found.filter((id) => THINGS[id].nouns.includes(w[w.length - 1]));
    if (exact.length) found = exact;
  }
  if (!found.length) { c.no(`You don't see any ${w.join(' ')} here.`); return null; }
  if (!lit(s)) {
    found = found.filter((id) => s.at[id] === 'inv' || id === 'phosphor');
    if (!found.length) { c.no('You cannot find anything in the dark.'); return null; }
  }
  if (found.length > 1) {
    s.ask = { ...after, options: found };
    c.say(`Which do you mean, ${list(found.map((id) => the(s, id)), 'or')}?`, 'meta');
    c.turn = false;
    return null;
  }
  s.last = found[0];
  return found[0];
}

// verb + up to two noun phrases, already split
function act(c, cmd) {
  const { s } = c;
  const { verb, a = [], b = [], prep } = cmd;
  let A = cmd.A, B = cmd.B;
  if (!A && a.length) { A = resolve(c, a, { cmd: { ...cmd }, slot: 'A' }); if (!A) return; }
  if (!B && b.length && verb !== 'ask') { B = resolve(c, b, { cmd: { ...cmd, A }, slot: 'B' }); if (!B) return; }
  const need = () => { if (!A) { c.no(`${cap(verb)} what?`); return false; } return true; };

  switch (verb) {
    case 'examine':
      if (!need()) return;
      return c.say(desc(s, A));
    case 'read':
      if (!need()) return;
      if (!THINGS[A].read) return c.say(desc(s, A));
      c.say(THINGS[A].read, 'quote');
      if (A === 'book') c.award('book');
      return;
    case 'take':
      return need() && take(c, A);
    case 'drop': return need() && drop(c, A);
    case 'push': return need() && push(c, A);
    case 'pull': return need() && pull(c, A);
    case 'turn': return need() && turn(c, A);
    case 'open':
      if (!need()) return;
      if (A === 'hatch') return c.say(s.f.moth ? 'It is already open.' : 'Stuck. The moth is sitting on the release.');
      if (A === 'ship') return c.say('The hatches open from inside.');
      return c.no('It does not open.');
    case 'close':
      if (!need()) return;
      return c.no(A === 'hatch' && s.f.moth ? 'The moth tuts. Leave it.' : 'It does not close.');
    case 'play':
      if (s.room === 'cassette') return playTape(c);
      if (A === 'horn' || s.room === 'sound') return c.say('Play it one key at a time: PUSH LOW KEY, and so on.');
      return c.no('There is nothing to play here.');
    case 'rewind':
      if (s.room === 'cassette') return rewindTape(c);
      return c.no('You cannot rewind this part of your life.');
    case 'blow':
      if (s.room === 'sound') return c.say('The horn is worked by its keys: LOW, MIDDLE and HIGH.');
      return c.no('You have nothing to sound here.');
    case 'put': case 'use': case 'connect': {
      if (!need()) return;
      if (!B) {
        if (A === 'cable') return plug(c);
        if (A === 'tape' && s.room === 'cassette') B = 'deck';
        else if (A === 'tile' && s.room === 'chargen') B = 'press';
        else if (A === 'tile' && s.room === 'reset') B = 'slot';
        else if (A === 'capacitor' && s.room === 'reset') B = 'contacts';
        else if (A === 'spring' && s.room === 'tower') B = 'wheel';
        else if (A === 'sleeve' && s.room === 'psu') return take(c, 'capacitor');
        else if (A === 'phosphor') return c.say(s.glow > 0 ? 'You hold it up. It is doing its best.' : 'It is out. Stand it under the beam.');
        else if (A === 'lever') return lever(c);
        else if (A === 'horn') return c.say('PUSH one of the three keys.');
        else if (THINGS[A].acts?.includes('push')) return push(c, A);
        else if (A === 'reels') return rewindTape(c);
        else return c.no(`Use ${the(s, A)} on what?`);
      }
      const pair = A + '>' + B;
      if (pair === 'cable>socket' || pair === 'socket>cable' || pair === 'cable>cone') return plug(c);
      if (pair === 'sleeve>capacitor') return take(c, 'capacitor');
      if (A === 'phosphor' && B === 'press') return c.say('Hold it and pull the lever. It only needs to light you.');
      if (!has(s, A)) return c.no(`You are not holding ${the(s, A)}.`);
      if (pair === 'spring>wheel') {
        s.at.spring = ''; s.f.sprung = true; c.fx.push(['boing']);
        return c.say('You wrestle the spring into its seat under the catch. It fits as if it had always wanted to. Now the wheel needs a push.');
      }
      if (pair === 'tape>deck') { s.at.tape = ''; s.f.tapeIn = true; c.fx.push(['take']); return c.say('The cassette drops into the deck with a clack you feel in your knees.'); }
      if (pair === 'tile>press') { s.at.tile = 'press'; return c.say('You slide the tile into the tray. It fits.'); }
      if (pair === 'tile>slot') {
        if (!s.f.shaped) return c.say('The socket spits the blank tile back. WHO WAKES? Nobody, apparently.');
        s.at.tile = ''; s.f.seated = true; c.fx.push(['take']);
        c.say('Your tile clicks into the socket. The little figure on it lights up.');
        return c.award('seated');
      }
      if (pair === 'capacitor>contacts') {
        s.at.capacitor = ''; s.f.charged = true; c.fx.push(['zap']);
        c.say('You lay the legs across the contacts and jump clear. The chamber fills with a low eager hum.');
        return c.award('charged');
      }
      if (THINGS[B].who) return give(c, A, B);
      return c.no(`Putting ${the(s, A)} on ${the(s, B)} does nothing useful.`);
    }
    case 'give':
      if (!need()) return;
      if (!B) return c.no(`Give ${the(s, A)} to whom?`);
      if (THINGS[A].who && !THINGS[B].who) return give(c, B, A);
      return give(c, A, B);
    case 'talk': {
      const who = A || B || present(s).find((k) => THINGS[k].who && lit(s));
      if (!who) return c.say('You say hello. The hum says it back.');
      if (!THINGS[who].who) return c.no(`${cap(the(s, who))} does not answer.`);
      return talk(c, who);
    }
    case 'ask': {
      const who = A || present(s).find((k) => THINGS[k].who);
      if (!who) return c.no('There is nobody here to ask.');
      if (who === 'cursor') return ask(c, (b.length ? b : []).join(' ') || cmd.text || '');
      return talk(c, who);
    }
    case 'eat':
      if (A === 'crumb') return c.say('You consider it. It is older than some of the software. No.');
      return c.no('That is not food.');
    case 'smell': return c.say(s.room === 'psu' ? 'Hot dust and ozone.' : s.room === 'rom' ? 'Old paper and moth.' : 'Warm dust. The smell of a computer that has been on all afternoon.');
    case 'listen': return c.say(s.room === 'crystal' ? 'Tick tick tick tick, eight million times before you finish this sentence.' : s.room === 'harbour' && !s.f.ferry ? 'Snoring.' : 'A steady hum, and somewhere a fan.');
    case 'jump': return c.say('You jump. You are still inside a computer.');
    case 'sleep': return c.say('You lie down. The beam, the clock and the fan all keep going. You get up again.');
    case 'sing': return c.say('Your voice is very small. The echo is polite about it.');
    case 'kick': return c.no(A && THINGS[A].who ? 'They have done nothing to you.' : 'Violence has never fixed a computer. Well, not often.');
    case 'kiss': return c.no(A ? 'Not now.' : 'There is a time for that.');
    case 'touch': return A === 'capacitor' && !has(s, 'sleeve') ? take(c, A) : c.say(A ? 'It feels like the inside of a computer.' : 'You pat the air.');
    case 'wake':
      if (A === 'captain' || s.room === 'harbour') return c.say(s.f.ferry ? 'He is awake and resents it.' : 'Shouting does nothing. He sleeps in square waves.');
      return c.say('You are not dreaming. You checked.');
    case 'dance': return c.say('A short dance. Nobody saw. The cursor, possibly.');
    case 'swear': return c.say('The parser has heard worse.');
    default: return c.no('You cannot do that here.');
  }
}

function move(c, dir) {
  const { s } = c, to = exits(s)[dir];
  if (!to) {
    if (s.room === 'rom' && dir === 'd') return c.no('The hatch marked FFFC is shut, with a moth on the release.');
    return c.no('You cannot go that way.');
  }
  s.room = to; s.seq = []; s.ask = null; s.mayor = 0;
  c.fx.push(['move']);
  look(s, c.out);
  if (ROOMS[to].dark && lit(s)) c.award('light');
}

// after a move of the clock
function tick(c, before) {
  const { s } = c;
  s.moves++;
  if (s.room === 'cathedral' && (has(s, 'phosphor') || s.at.phosphor === 'cathedral')) {
    if (s.glow < GLOW - 8 && has(s, 'phosphor')) c.say('The beam sweeps over your grain and it flares up bright again.', 'meta');
    s.glow = GLOW;
  } else if (s.glow > 0) {
    s.glow--;
    if (has(s, 'phosphor')) {
      if (s.glow === 8) c.say('Your phosphor grain is getting dim.', 'meta');
      if (s.glow === 0) c.say('Your phosphor grain goes dark. The beam in the picture tube could relight it.', 'meta');
    }
  }
  if ((s.room === 'ram' || s.room === 'tower') && !s.f.wheel) {
    if (before !== 'ram' && before !== 'tower') s.dip = DIP;
    else if (--s.dip <= 0) {
      s.dip = DIP; s.mayor = 0; c.fx.push(['dip']);
      c.say('The lights dip. All over the city people stop, look around, and start again. "Have we met?"', 'meta');
      for (const k of Object.keys(THINGS)) if (!THINGS[k].fixed && !THINGS[k].who && (s.at[k] === 'ram' || s.at[k] === 'tower')) {
        s.at[k] = THINGS[k].at || (k === 'tile' ? 'harbour' : 'keys');
        c.say(`The city forgets the ${nameOf(s, k)} you left there. It turns up again where it came from.`, 'meta');
      }
    }
  }
}

function split(tokens) {
  const i = tokens.findIndex((t, n) => n > 0 && PREPS.includes(t));
  if (i < 0) return { a: tokens, b: [] };
  return { a: tokens.slice(0, i), b: tokens.slice(i + 1).filter((t) => !PREPS.includes(t)), prep: tokens[i] };
}

function one(c, line) {
  const { s } = c;
  let text = null;
  const q = line.match(/["“]([^"”]*)["”]?/);
  if (q) { text = q[1].trim(); line = line.replace(q[0], ' '); }
  const raw = line.toLowerCase().replace(/[^a-z0-9?' $-]/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!raw.length && text === null) { c.turn = false; return c.say('Pardon?'); }

  // yes or no to a question
  if (s.ask && s.ask.restart) {
    s.ask = null; c.turn = false;
    if (raw[0] === 'y' || raw[0] === 'yes') return c.fx.push(['restart']);
    if (raw[0] === 'n' || raw[0] === 'no') return c.say('Carrying on.', 'meta');
  }
  // answer to "which do you mean?"
  if (s.ask && s.ask.options) {
    const q2 = s.ask; s.ask = null;
    const w = raw.filter((x) => !ARTICLES.includes(x));
    const hit = q2.options.filter((id) => w.length && w.every((x) => THINGS[id].nouns.includes(x) || THINGS[id].adj.includes(x)));
    if (hit.length === 1) { s.last = hit[0]; return act(c, { ...q2.cmd, [q2.slot]: hit[0], [q2.slot.toLowerCase()]: [] }); }
  }

  let [first, ...rest] = raw;
  // TYPE takes anything at all after it
  if (first === 'type' || first === 'write' || (first === 'enter' && (text !== null || /^[0-9a-f$]{2}/.test(rest[0] || '')))) return typed(c, text ?? rest.join(' '));
  let verb = VERB_OF[first];
  const dir = DIR_OF[first];
  // multiword verbs
  if (first === 'pick' && rest[0] === 'up') { verb = 'take'; rest.shift(); }
  else if (first === 'pick' && rest[rest.length - 1] === 'up') { verb = 'take'; rest.pop(); }
  else if (first === 'put' && (rest[0] === 'down' || rest[rest.length - 1] === 'down')) { verb = 'drop'; rest = rest.filter((x) => x !== 'down'); }
  else if (first === 'look' && (rest[0] === 'at' || rest[0] === 'in' || rest[0] === 'into' || rest[0] === 'under' || rest[0] === 'through')) { verb = 'examine'; rest.shift(); }
  else if ((verb === 'talk' || verb === 'ask') && (rest[0] === 'to' || rest[0] === 'with')) rest.shift();
  else if (first === 'turn' && (rest[0] === 'on' || rest[0] === 'off')) { verb = 'use'; rest.shift(); }
  else if ((first === 'plug' || first === 'switch') && rest[0] === 'in') { verb = 'connect'; rest.shift(); }
  else if (first === 'plug' && rest[rest.length - 1] === 'in') rest.pop();
  else if (first === 'wake' && rest[0] === 'up') rest.shift();

  // unknown words, reported one at a time; anything may follow ASK ... ABOUT
  const known = (w) => VOCAB.has(w) || w === 'up' || w === 'through';
  const about = verb === 'ask' ? raw.indexOf('about') : -1;
  const bad = raw.slice(0, about < 0 ? raw.length : about).find((w) => !known(w));
  if (bad) { return c.no(`I don't know the word '${bad}'.`); }
  if (raw.includes('and') || raw.includes('then')) return c.no('One order at a time.');
  if (verb && (rest.includes('all') || rest.includes('everything'))) return c.no('One thing at a time. You are very small.');
  if (dir && !rest.length) return move(c, dir);
  if (!verb) {
    if (dir) return c.no('One direction at a time.');
    return c.no('I see no verb in that. Try HELP.');
  }

  if (verb === 'go') {
    const d = DIR_OF[rest.find((x) => DIR_OF[x]) || ''];
    if (d) return move(c, d);
    if (rest.includes('hatch') || (s.room === 'rom' && rest.includes('ladder'))) return move(c, 'd');
    return c.no('Go which way? N, S, E, W, U or D.');
  }
  switch (verb) {
    case 'look': {
      if (rest.length) return act(c, { verb: 'examine', a: rest.filter((x) => x !== 'around') });
      c.turn = false; c.fx.push(['move']); return look(s, c.out);
    }
    case 'inventory': {
      c.turn = false;
      const inv = carried(s);
      return c.say(inv.length ? `You are carrying: ${list(inv.map((k) => `a ${nameOf(s, k)}`))}.` : 'You are empty handed.');
    }
    case 'wait': return c.say('Time passes. The beam goes round a few thousand times.');
    case 'help': c.turn = false; return c.say(HELP, 'meta');
    case 'hint': return hint(c);
    case 'score': c.turn = false; return c.say(`You have ${s.score} of ${MAX_SCORE} points, in ${s.moves} moves.`, 'meta');
    case 'save': c.turn = false; return c.fx.push(['save']);
    case 'restore': c.turn = false; return c.fx.push(['restore']);
    case 'restart': c.turn = false; s.ask = { restart: true }; return c.say('Begin again from the start? (Y or N)', 'meta');
    case 'quit': c.turn = false; return c.fx.push(['quit']);
    case 'xyzzy': {
      c.fx.push(['degauss']);
      if (has(s, 'phosphor')) { s.glow = GLOW; return c.say('Every pixel in the world turns over once. Your grain of phosphor comes back fully charged. An old word, still in the ROM.', 'meta'); }
      return c.say('Every pixel in the world turns over once, and turns back. An old word, still in the ROM.', 'meta');
    }
    default: break;
  }
  const words = rest.filter((x) => !ARTICLES.includes(x) && x !== 'around');
  if (verb === 'ask') {
    const i = words.indexOf('about');
    const whoWords = i < 0 ? words : words.slice(0, i), topic = i < 0 ? [] : words.slice(i + 1);
    return act(c, { verb, a: whoWords, b: topic, text: text || '' });
  }
  if (verb === 'talk') return act(c, { verb, a: words.filter((x) => !PREPS.includes(x)) });
  const sp = split(words);
  if (PREPS.includes(sp.a[0])) sp.a = sp.a.slice(1);
  // GIVE MOTH THE CRUMB
  if (verb === 'give' && !sp.b.length && sp.a.length > 1 && present(s).some((k) => THINGS[k].who && THINGS[k].nouns.includes(sp.a[0]))) {
    return act(c, { verb, a: sp.a.slice(1), b: sp.a.slice(0, 1) });
  }
  return act(c, { verb, ...sp });
}

export function run(s, line) {
  const c = context(s);
  if (s.over) return c;
  const before = s.room;
  one(c, String(line).slice(0, 120));
  if (c.turn) tick(c, before);
  return c;
}

export const WALKTHROUGH = [
  'look', 'talk to cursor', 'n', 'take phosphor', 's', 'd', 'n', 'pull keycap', 'take spring', 'e', 'take crumb', 'w', 's',
  'e', 'give crumb to moth', 'n', 'read book', 's', 'w', 'w', 'n', 'use spring on wheel', 'turn wheel', 's', 'talk to mayor',
  'e', 's', 'read tide board', 'w', 'push low key', 'push low key', 'push high key', 'd', 'plug cable into socket', 'u', 'e',
  'take tile', 'e', 's', 'take tape', 'n', 'put tape in deck', 'push rewind', 'push play', 'w', 'n', 'u', 'n', 'wait', 's', 'd',
  'd', 'e', 'take sleeve', 'w', 'take capacitor', 'u', 'w', 'w', 'put tile in press', 'pull lever', 'take tile', 'e', 'e', 'e',
  'd', 'put tile in socket', 'type "ce fa"', 'use capacitor on contacts', 'push reset',
];
