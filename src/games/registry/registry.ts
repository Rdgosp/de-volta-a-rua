import type { GameDefinition } from '../../core/contracts';
import { marblesGame } from '../marbles';
import { kiteGame } from '../kite';

/**
 * Catálogo de brincadeiras. Novas brincadeiras entram aqui como GameDefinition.
 * As "em breve" não têm createSession e aparecem de forma discreta na tela inicial.
 */
export const GAMES: GameDefinition[] = [
  marblesGame,
  kiteGame,
  { id: 'pula-mula', name: 'Pula-mula', tagline: 'Em breve', status: 'coming-soon', icon: '🤸' },
  { id: 'piao', name: 'Pião', tagline: 'Em breve', status: 'coming-soon', icon: '🌀' },
];

export const getGame = (id: string): GameDefinition | undefined => GAMES.find((g) => g.id === id);

export function getEquipment(gameId: string, itemId: string) {
  return getGame(gameId)?.equipment?.find((e) => e.id === itemId);
}
