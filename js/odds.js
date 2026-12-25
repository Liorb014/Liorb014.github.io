// Runs beside the page: takes the game as it stands and lets the bots finish it many times over, each time with other dice.
import { Game } from './island/game/game.js';
import { botStep } from './island/game/ai.js';

onmessage = ({ data: { id, save, ms, most } }) => {
  const wins = save.state.players.map(() => 0);
  const end = performance.now() + ms;
  let played = 0;
  do {
    const game = Game.restore({ ...structuredClone(save), rng: Math.floor(Math.random() * 2 ** 31) });
    for (let n = 0; n < 4000 && game.phase !== 'over' && botStep(game); n++);
    if (game.winner !== null) { wins[game.winner]++; played++; }
  } while (played < most && performance.now() < end);
  postMessage({ id, wins, played });
};
