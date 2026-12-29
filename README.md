# plantincarrenard.com

My site. It is an old computer plugged into a television: you switch the set on, somebody types my
name, fixes it into the address, presses Enter, and the machine boots.

Everything on the screen is text. A grid of character cells is drawn with a bitmap font and shown
through a shader that plays the picture tube. No framework, no build step, plain files.

## What is in it

- Home, about, projects, contact, and the forum of the previous version of the site.
- A terminal (`t` from the home screen). `help` lists the commands.
- Television: the CH buttons leave the computer for animated channels. Most react to the mouse.
- An arcade with a few games, playable with a keyboard or a finger.
- Programs: a BASIC with a few listings in ROM, a character paint, a typing test, a VCR that plays your own picture or video as text, a text adventure set inside the machine, and a teletext service.
- A wall of every channel at once, and a NO SIGNAL page for addresses that do not exist.
- The set itself: power, volume, colour or single-phosphor picture, a screensaver.

## Run it

    tools/serve.sh        # http://localhost:8137

Add `?dev` to the address to skip the intro. How the code is laid out, and how to add a channel or
a screen: [DEV.md](DEV.md). The texts are all in `js/content.js`.

## Credits

Font: [Unscii](http://viznut.fi/unscii/) by Viznut, public domain.
