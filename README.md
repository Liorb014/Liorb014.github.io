# Lior Biran, portfolio

The source of [liorb014.github.io](https://liorb014.github.io/): plain HTML, CSS and JavaScript modules, with no build step and no dependencies.

The island at the top is a live game. Four bots play Colonist Rush on the game's own rules engine, in the visitor's browser. The engine, the bots and the board drawing in `js/island/` come from [Colonist Rush](https://github.com/Liorb014/Colonist-Rush), turned from TypeScript to JavaScript. `js/live.js` runs them, redraws only what changed, and stops when the board is off screen. Visitors can call the winner. The odds beside each player are real: `js/odds.js`, a web worker, takes the game as it stands and lets the bots finish it dozens of times with other dice. Without JavaScript, or for visitors who ask for less motion, a still picture stays in its place.

To run it on your computer, serve this folder with any static server, for example:

```bash
python3 -m http.server 8000
```

The other moving parts are written by hand too: the honeycomb that lights up behind the page (`js/field.js`), the name and the devices that turn towards the visitor (`js/motion.js`), the AutoOps replay (`js/drill.js`) and the links between skills and projects (`js/map.js`). Their styles are in `motion.css`, and all of them stay still for visitors who ask for less motion.

The page's structure is in `style.css`, its colours, fonts and decoration are in `look.css`, the full-screen projects and the closing are in `mix.css`, the dock is in `bar.css`, and dark mode is in `dark.css`. Dark mode follows the visitor's own setting until they press the button at the top. The fonts are Plus Jakarta Sans and Geist Mono, under the SIL Open Font License (`fonts/OFL.txt`). The icons in `img/icons.svg` come from Simple Icons (CC0) and Bootstrap Icons (MIT).
