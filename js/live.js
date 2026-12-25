// The live island: Colonist Rush's own rules engine, bots and board drawing, playing a game in the page.
// Visitors call the winner. The odds come from odds.js, which plays the rest of the game again and again.
import { newGame, OPENING, PLAYERS } from './opening.js';

const $ = (id) => document.getElementById(id);
const board = $('board');
const say = $('say');
const score = $('score');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MAPS = ['classic', 'heartland'];
const GLOW = ['#ff5a5f', '#ffb400', '#c9a45c', '#a06bff']; // the players' colours, as light behind the page

let engine, game, drawn, seed = OPENING.seed, playing = !still, seen = true, timer = 0, pace = 1000;
let told = 0, choice = null, ended = false, calls = 0, right = 0;

/* The players: a button each, with their points and their chance to win. */
const ask = Object.assign(document.createElement('p'), { className: 'ask' });
const sims = Object.assign(document.createElement('p'), { className: 'sims' });
const seats = PLAYERS.map((p, i) => {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'seat';
  el.style.setProperty('--p', p.color);
  el.innerHTML = '<span class="who"><i></i><span></span><b></b></span><span class="chance"><i></i></span><span class="pc"></span>';
  el.querySelector('.who span').textContent = p.name;
  el.onclick = () => call(i);
  return { el, points: el.querySelector('b'), bar: el.querySelector('.chance i'), pc: el.querySelector('.pc') };
});
function call(i) {
  if (ended) return;
  choice = choice === i ? null : i;
  seats.forEach((s, n) => s.el.setAttribute('aria-pressed', String(n === choice)));
  asking();
  if (choice !== null) light(GLOW[i], 1);
}
function asking() {
  const tally = calls ? ` ${right} of ${calls} right so far.` : '';
  ask.innerHTML = '<b></b> <span></span>';
  const [head, rest] = ask.children;
  if (ended) {
    const who = PLAYERS[game.winner]?.name;
    head.textContent = `${who} wins!`;
    rest.textContent = choice === null ? 'A new island is next.' : choice === game.winner ? `You called it.${tally}` : `You picked ${PLAYERS[choice].name}.${tally}`;
  } else if (choice === null) {
    head.textContent = 'Who wins?';
    rest.textContent = `Tap a player to call it.${tally}`;
  } else {
    head.textContent = `You picked ${PLAYERS[choice].name}.`;
    rest.textContent = 'Watch the odds move.';
  }
}
const light = (color, power) => document.dispatchEvent(new CustomEvent('island', { detail: { color, power } }));

/* Odds: one question at a time, and always about the newest position. */
let worker = null, busy = false, asked = '', games = 0, odds = null, round = 0;
function guess() {
  if (!worker || busy || ended) return;
  const key = `${round}.${game.turn}.${game.players.map((_, i) => game.publicVp(i)).join()}`;
  if (key === asked) return;
  asked = key;
  busy = true;
  worker.postMessage({ id: round, save: game.save(), ms: 320, most: 60 });
}
function hear({ data: { id, wins, played } }) {
  busy = false;
  if (id !== round || !played) { guess(); return; }
  games += played;
  const now = wins.map((w) => w / played);
  odds = odds ? odds.map((o, i) => o * 0.4 + now[i] * 0.6) : now;
  show();
}
function show() {
  if (!odds) return;
  const shown = ended ? PLAYERS.map((_, i) => Number(i === game.winner)) : odds;
  seats.forEach((s, i) => {
    s.bar.style.transform = `scaleX(${Math.max(0.02, shown[i]).toFixed(3)})`;
    s.pc.textContent = `${Math.round(shown[i] * 100)}%`;
    s.pc.setAttribute('aria-label', `${Math.round(shown[i] * 100)} percent to win`);
  });
  sims.innerHTML = 'The odds are real: your browser keeps playing the game to its end, <b></b> times so far.';
  sims.firstElementChild.textContent = games.toLocaleString('en-US');
  sims.hidden = false;
}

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
  seats.forEach((s, i) => {
    const points = String(game.publicVp(i));
    if (s.points.textContent && s.points.textContent !== points && !still) s.points.animate([{ transform: 'scale(1.9)', color: PLAYERS[i].color }, {}], { duration: 700, easing: 'ease-out' });
    s.points.textContent = points;
    s.el.classList.toggle('turn', !ended && game.current === i);
    s.el.classList.toggle('won', ended && game.winner === i);
  });
}

/** The newest line of the game's log that reads well without its icons. */
const TOLD = new Set(['roll', 'roll7', 'outpost', 'road', 'ship', 'stronghold', 'buyCard', 'stormTo', 'steal', 'roadTake', 'warden', 'win', 'play']);
const BUILT = new Set(['outpost', 'stronghold', 'roadTake', 'warden']);
function tell() {
  for (let i = game.log.length - 1; i >= 0 && i > game.log.length - 12; i--) {
    if (TOLD.has(game.log[i].k)) { say.textContent = `Turn ${game.turn}. ${game.log[i].text}`; break; }
  }
  for (const line of game.log) {
    if (line.id <= told || line.player === undefined) continue;
    if (BUILT.has(line.k)) light(GLOW[line.player], 1);
    else if (line.k === 'road' || line.k === 'ship') light(GLOW[line.player], 0.55);
  }
  told = game.log.at(-1)?.id ?? 0;
}

function begin(nextSeed, map, steps = 0) {
  seed = nextSeed;
  game = newGame(engine.Game, seed, map);
  for (let n = 0; n < steps && game.phase !== 'over' && engine.botStep(game); n++);
  drawn = null;
  ended = false;
  choice = null;
  odds = null;
  round++;
  told = game.log.at(-1)?.id ?? 0;
  seats.forEach((s) => s.el.setAttribute('aria-pressed', 'false'));
  draw();
  asking();
  guess();
}

function newIsland() {
  begin(1 + Math.floor(Math.random() * 1e6), MAPS[Math.floor(Math.random() * MAPS.length)], 16);
  tell();
}

function finish() {
  ended = true;
  if (choice !== null) { calls++; if (choice === game.winner) right++; }
  asking();
  show();
  document.dispatchEvent(new CustomEvent('island-won', { detail: { color: GLOW[game.winner], called: choice === game.winner } }));
}

function step() {
  timer = 0;
  if (!playing || !seen || document.hidden) return;
  if (game.phase === 'over' || !engine.botStep(game)) { newIsland(); schedule(pace); return; }
  if (game.phase === 'over' && game.winner !== null) finish();
  draw();
  tell();
  guess();
  schedule(game.phase === 'over' ? 8000 : pace);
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
  score.classList.add('seats');
  score.removeAttribute('aria-label');
  score.replaceChildren(...seats.map((s) => { const li = document.createElement('li'); li.append(s.el); return li; }));
  sims.hidden = true;
  score.before(ask);
  score.after(sims);
  try {
    worker = new Worker(new URL('./odds.js', import.meta.url), { type: 'module' });
    worker.onmessage = hear;
    worker.onerror = () => { worker = null; score.classList.add('plain'); };
    guess();
  } catch { score.classList.add('plain'); }

  const pause = $('pause');
  const label = () => { pause.textContent = playing ? 'Pause' : 'Play'; };
  pause.onclick = () => { playing = !playing; label(); schedule(200); };
  const fast = Object.assign(document.createElement('button'), { type: 'button', className: 'mini', textContent: 'Faster' });
  fast.setAttribute('aria-pressed', 'false');
  fast.onclick = () => {
    pace = pace === 1000 ? 350 : 1000;
    fast.setAttribute('aria-pressed', String(pace !== 1000));
    if (!ended) { clearTimeout(timer); timer = 0; schedule(pace); }
  };
  pause.after(' ', fast);
  $('again').onclick = () => { clearTimeout(timer); timer = 0; newIsland(); schedule(pace); };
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
