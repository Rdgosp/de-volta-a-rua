import type { PlayerProfile } from '../contracts';
import { xpToNextLevel } from '../../config/economy';

/** Soma XP ao perfil e devolve os níveis alcançados. */
export function addXp(p: PlayerProfile, amount: number): number[] {
  const ups: number[] = [];
  p.xp += Math.max(0, Math.floor(amount));
  while (p.xp >= xpToNextLevel(p.level)) {
    p.xp -= xpToNextLevel(p.level);
    p.level += 1;
    ups.push(p.level);
  }
  return ups;
}

export function levelProgress(p: Pick<PlayerProfile, 'xp' | 'level'>): number {
  return Math.min(1, p.xp / xpToNextLevel(p.level));
}
