// The live island: Colonist Rush's own rules engine, bots and board drawing, playing a game in the page.
import { newGame, OPENING, PLAYERS } from './opening.js';

const $ = (id) => document.getElementById(id);
const board = $('board');
const say = $('say');
const score = $('score');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const STEP_MS = 1000;
const MAPS = ['classic', 'heartland'];

let engine, game, drawn, seed = OPENING.seed, playing = !still, seen = true, timer = 0;

/** Swaps only the parts of the drawing that changed, so the waves keep moving. */
function draw() {
  const t = document.createElement('template');
  t.innerHTML = engine.renderBoard(game, { kind: 'none' }, engine.LOOK_3D).replace(/<rect[^>]*class="ocean"[^>]*>/, '');
  const next = t.content.firstElementChild;
  if (!drawn || drawn.getAttribute('viewBox') !== next.getAttribute('viewBox')) {
    next.setAttribute('role', 'img');
    next.setAttribute('aria-label', 'A live game of Colonist Rush between four bots.');
    board.replaceChildren(next);
    drawn = next;
  } else {
    [...next.children].forEach((part, i) => {
      if (!part.isEqualNode(drawn.children[i])) drawn.children[i].replaceWith(part);
    });
  }
  score.replaceChildren(...PLAYERS.map((p, i) => {
    const li = document.createElement('li');
    const dot = document.createElement('i');
    const points = document.createElement('b');
    dot.style.background = p.color;
    points.textContent = game.publicVp(i);
    li.append(dot, p.name + ' ', points);
    if (game.current === i) li.className = 'turn';
    return li;
  }));
}

/** The newest line of the game's log that reads well without its icons. */
const TOLD = new Set(['roll', 'roll7', 'outpost', 'road', 'ship', 'stronghold', 'buyCard', 'stormTo', 'steal', 'roadTake', 'warden', 'win', 'play']);
function tell() {
  for (let i = game.log.length - 1; i >= 0 && i > game.log.length - 12; i--) {
    if (TOLD.has(game.log[i].k)) { say.textContent = `Turn ${game.turn}. ${game.log[i].text}`; return; }
  }
}

function begin(nextSeed, map, steps = 0) {
  seed = nextSeed;
  game = newGame(engine.Game, seed, map);
  for (let n = 0; n < steps && game.phase !== 'over' && engine.botStep(game); n++);
  drawn = null;
  draw();
}

function newIsland() {
  begin(1 + Math.floor(Math.random() * 1e6), MAPS[Math.floor(Math.random() * MAPS.length)], 16);
  tell();
}

function step() {
  timer = 0;
  if (!playing || !seen || document.hidden) return;
  if (game.phase === 'over') { newIsland(); schedule(STEP_MS); return; }
  if (!engine.botStep(game)) { newIsland(); schedule(STEP_MS); return; }
  draw();
  tell();
  schedule(game.phase === 'over' ? 6000 : STEP_MS);
}
function schedule(ms) {
  if (!timer && playing && seen && !document.hidden) timer = setTimeout(step, ms);
}

async function start() {
  const [g, ai, view, art] = await Promise.all([
    import('./island/game/game.js'), import('./island/game/ai.js'), import('./island/ui/board-view.js'),
    import('./island/ui/art.js'),
  ]);
  art.ensureArt(); // the little pictures on the harbour signs
  engine = { Game: g.Game, botStep: ai.botStep, renderBoard: view.renderBoard, LOOK_3D: view.LOOK_3D };
  begin(OPENING.seed, OPENING.map, OPENING.steps);

  const pause = $('pause');
  const label = () => { pause.textContent = playing ? 'Pause' : 'Play'; };
  pause.onclick = () => { playing = !playing; label(); schedule(200); };
  $('again').onclick = () => { clearTimeout(timer); timer = 0; newIsland(); schedule(STEP_MS); };
  label();
  $('controls').hidden = false;

  new IntersectionObserver(([e]) => { seen = e.isIntersecting; schedule(300); }).observe(board);
  document.addEventListener('visibilitychange', () => schedule(300));
  schedule(1600);
}

const later = window.requestIdleCallback ?? ((f) => setTimeout(f, 200));
const whenLoaded = () => later(() => start().catch(() => { /* the still picture stays */ }));
if (document.readyState === 'complete') whenLoaded();
else addEventListener('load', whenLoaded, { once: true });
