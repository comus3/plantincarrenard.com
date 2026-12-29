// Registry: every screen of the computer, and every television channel.
import intro from './intro.js';
import boot from './boot.js';
import home from './home.js';
import tv from './tv.js';
import { SCENES } from '../scenes/index.js';
import { GAMES } from '../games/index.js';

export const CHANNELS = SCENES;
export const APPS = { intro, boot, home, tv };
for (const g of GAMES) APPS[g.id] = g.app;
