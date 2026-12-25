# Lior Biran, portfolio

The source of [liorb014.github.io](https://liorb014.github.io/): plain HTML, CSS and JavaScript modules, with no build step and no dependencies.

The island at the top is a live game. Four bots play Colonist Rush on the game's own rules engine, in the visitor's browser. The engine, the bots and the board drawing in `js/island/` come from [Colonist Rush](https://github.com/Liorb014/Colonist-Rush), turned from TypeScript to JavaScript. `js/island.js` runs them, redraws only what changed, and stops when the board is off screen. Without JavaScript, or for visitors who ask for less motion, a still picture stays in its place.

To run it on your computer, serve this folder with any static server, for example:

```bash
python3 -m http.server 8000
```

The page's structure is in `style.css`, its colours, fonts and decoration are in `look.css`, the full-screen projects and the closing are in `mix.css`, the dock is in `bar.css`, and dark mode is in `dark.css`. Dark mode follows the visitor's own setting until they press the button at the top. The fonts are Plus Jakarta Sans and Geist Mono, under the SIL Open Font License (`fonts/OFL.txt`). The icons in `img/icons.svg` come from Simple Icons (CC0) and Bootstrap Icons (MIT).
