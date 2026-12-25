// The game the page opens on. The still picture and the live game both start here, so the swap is not visible.
export const PLAYERS = [
  { name: 'Mira', color: '#ff5a5f' },
  { name: 'Theo', color: '#ffb400' },
  { name: 'Ines', color: '#f4f1ea' },
  { name: 'Omar', color: '#a06bff' },
];
export const OPENING = { seed: 7, map: 'classic', steps: 170 };
export function newGame(Game, seed, map) {
  return new Game({ players: PLAYERS.map((p) => ({ ...p, isBot: true })), seed, map, size: 'large' });
}
