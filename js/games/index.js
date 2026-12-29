// Arcade games. `score` turns a stored best into the text of the menu.
import snake from './snake.js';
import pong from './pong.js';
import mines from './mines.js';
import life from './life.js';
import lander from './lander.js';

export const GAMES = [
  { id: 'snake', title: 'SNAKE', app: snake, blurb: 'eat, grow, mind the walls', score: (n) => String(n) },
  { id: 'pong', title: 'PONG', app: pong, blurb: 'you against the machine', score: (n) => '7-' + (7 - n) },
  { id: 'mines', title: 'MINES', app: mines, blurb: 'count, flag, do not step', score: (n) => n + 'S' },
  { id: 'life', title: 'LIFE', app: life, blurb: 'draw cells, watch them live', score: null },
  { id: 'lander', title: 'LANDER', app: lander, blurb: 'low fuel, small pads', score: (n) => String(n) },
];
