// Registry: every screen of the computer, and every television channel.
import intro from './intro.js';
import boot from './boot.js';
import home from './home.js';
import tv from './tv.js';
import about from './about.js';
import projects from './projects.js';
import contact from './contact.js';
import forum from './forum.js';
import shell from './shell.js';
import arcade from './arcade.js';
import wall from './wall.js';
import nosignal from './nosignal.js';
import programs from './programs.js';
import vcr from './vcr.js';
import basic from './basic.js';
import typist from './typist.js';
import paint from './paint.js';
import adventure from './adventure.js';
import teletext from './teletext.js';
import { SCENES } from '../scenes/index.js';
import { GAMES } from '../games/index.js';

export const CHANNELS = SCENES;
export const APPS = { intro, boot, home, tv, about, projects, contact, forum, shell, arcade, wall, nosignal, programs, vcr, basic, typist, paint, adventure, teletext };
for (const g of GAMES) APPS[g.id] = g.app;
