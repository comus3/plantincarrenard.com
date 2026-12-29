# How the site is built

No build step. `index.html` loads `js/main.js` (ES modules). Everything on the glass is a grid of
text cells drawn with the Unscii bitmap font, then passed through a WebGL shader that makes the tube.

Preview: `tools/serve.sh`, then http://localhost:8137 (`?dev` skips the intro and powers on at once).

## Files

- `js/screen.js`: the cell grid and its drawing calls, word wrap, big letters, colour helpers.
- `js/crt.js`: the tube shader (curvature, scanlines, afterglow, snow, power on/off).
- `js/audio.js`: the sound map (`CUES`) and playback. Change which file plays when there.
- `js/main.js`: the machine: layout, input, power, channels, running app, frame loop.
- `js/ui.js`: title bar, key bar, buttons.
- `js/content.js`: every text of the site.
- `js/apps/`: screens of the computer. `js/scenes/`: television channels. `js/games/`: arcade.

## Screen

Grid is 80 columns on wide screens, 40 on phones; rows vary from 20 to 50. Always lay out from
`cols` / `rows`, never from fixed numbers. Cells are 8x16 pixels, so a cell is twice as tall as wide.

A surface `v` (the screen, or `v.view(x, y, w, h)` of it) has:

    v.cols, v.rows
    v.put(x, y, ch, fg = 7, bg = 0)        one cell; ch is a 1-char string or a code point
    v.text(x, y, str, fg, bg)              a string, clipped; bg < 0 keeps the background
    v.center(y, str, fg, bg)   v.right(y, str, fg, bg)
    v.fill(x, y, w, h, ch, fg, bg)   v.clear(bg)   v.hline(x, y, w, ch, fg, bg)
    v.box(x, y, w, h, fg, bg, style)       style 0 single, 1 double, 2 ascii, 3 blocks
    v.tint(x, y, w, h, fg, bg)             recolour, -1 keeps
    v.invert(x, y, w, h)

Colours are indices: `C.BLACK RED GREEN YELLOW BLUE MAGENTA CYAN WHITE`, `C.GREY`, `C.BRED` ...
`C.BWHITE` (0-15), then `rgb(r, g, b)` with each channel 0..5 (216 colours), and `grey(0..23)`.
Draw the whole surface every frame; only changed cells are rasterized.

The font has ASCII, Latin-1, box drawing (U+2500), blocks and quadrants (U+2580), braille
(U+2800, a 2x4 dot matrix per cell, good for thin lines), sextants (U+1FB00) and many symbols.
A glyph that is missing shows as `?`.

## Scenes (television channels)

    export default {
      id: 'plasma', title: 'PLASMA',
      init(v, sys) {},                 // optional: start, or the view changed size
      frame(v, t, dt, ptr, sys) {},    // draw everything; t seconds, dt seconds since last frame
      key(e, sys) {}, pointer(e, sys) {},   // optional, full screen only
    };

`ptr` is `{x, y, fx, fy, inside, down}` in view cells (fx, fy are fractional). A scene also runs in
a small window on the home screen (about 45x16, or 36x8 on phones), so it must look right at any
size and must not keep state that breaks when `init` is called again. Register in `js/scenes/index.js`.

## Apps

Register an app in `js/apps/index.js`. To list it on the program disk, add a line to `DISK` in `js/apps/programs.js`; to make its name a terminal command, add it to `PROGRAMS` in `js/apps/shell.js`. An app with `keyboard: true` receives its text through the hidden input field (`#kbd`), which is what makes dead keys, AltGr and phone keyboards work: do not attach your own listeners to that field.

    export default {
      title: 'ABOUT',
      enter(sys, arg) {}, leave(sys) {},
      frame(sys, dt) {},               // draw with sys.scr
      key(sys, e) {},                  // e = {key, char, ctrl, alt, shift, repeat}; return false if unused
      keyup(sys, e) {},
      pointer(sys, e) {},              // e = {type: 'down' | 'move' | 'up', x, y, fx, fy} in cells
      wheel(sys, dir) {}, resize(sys) {},
      quietKeys: true,                 // no key click from the system (games)
      keyboard: true,                  // wants the phone keyboard
      hideMouse: true,
    };

`sys` gives: `scr`, `cols`, `rows`, `wide` (80 columns), `t`, `dt`, `ptr`, `audio`, `font8`,
`go(name)`, `back()`, `hot(x, y, w, h, fn)` (clickable cells for this frame, returns true while the
mouse is over them), `wait(seconds)` and `tween(obj, key, to, seconds)` (promises tied to the frame
clock; `wait` never resolves once another app has started), `showOSD(text)`, `glitch()`, `degauss()`,
`coarse` (touch device), `calm` (visitor asked for reduced motion).

Sound: `sys.audio.play(cue)`, `sys.audio.key()`, `sys.audio.beep(freq, seconds, volume)`,
`sys.audio.tune([[freq, seconds], ...])`. All of them are silent until the visitor has clicked.

## Font

`tools/mkfont.py` packs Unscii `.hex` files (public domain, http://viznut.fi/unscii/) into
`assets/font/*.bin`.
