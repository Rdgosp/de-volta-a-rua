import type { MatchResult, PlayerProfile, Reward } from '../contracts';
import { ECONOMY } from '../../config/economy';
import { addXp } from '../progression/progression';
import { emptyProgression } from '../storage/saveSchema';

/** Calcula a recompensa de uma partida. Pura: não altera o perfil. */
export function computeReward(result: MatchResult, humanId: string, opts: { premiumPass?: boolean } = {}): Reward {
  const points = result.scores[humanId] ?? 0;
  const reasons: Reward['reasons'] = [];
  const outcomeLabel = { win: 'Vitória', loss: 'Participação', draw: 'Empate' }[result.outcome];
  const outcomeXp = ECONOMY.xpBase + (result.outcome === 'win' ? ECONOMY.xpWinBonus : result.outcome === 'draw' ? ECONOMY.xpDrawBonus : 0);
  reasons.push({ label: outcomeLabel, coins: ECONOMY.coinsByOutcome[result.outcome], xp: outcomeXp });
  if (points > 0) reasons.push({ label: `${points} bolinha${points > 1 ? 's' : ''} conquistada${points > 1 ? 's' : ''}`, coins: points * ECONOMY.coinsPerPoint, xp: points * ECONOMY.xpPerPoint });
  let coins = reasons.reduce((s, r) => s + r.coins, 0);
  let xp = reasons.reduce((s, r) => s + r.xp, 0);
  if (opts.premiumPass && ECONOMY.streetPass.enabled) {
    const bc = Math.round(coins * ECONOMY.streetPass.premiumCoinBonus);
    const bx = Math.round(xp * ECONOMY.streetPass.premiumXpBonus);
    reasons.push({ label: 'Passe da Rua', coins: bc, xp: bx });
    coins += bc;
    xp += bx;
  }
  return {
    coins,
    xp,
    masteryXp: ECONOMY.masteryXpPerMatch + points * ECONOMY.masteryXpPerPoint,
    reasons,
    levelUps: [],
  };
}

export type ClaimOutcome = { granted: true; reward: Reward } | { granted: false; reason: 'already-claimed' };

/**
 * Concede a recompensa uma única vez por matchId (idempotente).
 * Deve ser chamada dentro de SaveManager.update para gravar atomicamente.
 */
export function claimReward(p: PlayerProfile, result: MatchResult, humanId: string): ClaimOutcome {
  if (p.claimedMatchIds.includes(result.matchId)) return { granted: false, reason: 'already-claimed' };
  const reward = computeReward(result, humanId);
  p.coins += reward.coins;
  reward.levelUps = addXp(p, reward.xp);
  const prog = (p.progression[result.gameId] ??= emptyProgression(result.gameId));
  const points = result.scores[humanId] ?? 0;
  prog.matches += 1;
  prog.masteryXp += reward.masteryXp;
  prog.totalPoints += points;
  prog.bestScore = Math.max(prog.bestScore, points);
  if (result.outcome === 'win') {
    prog.wins += 1;
    prog.currentWinStreak += 1;
    prog.bestWinStreak = Math.max(prog.bestWinStreak, prog.currentWinStreak);
  } else {
    prog.currentWinStreak = 0;
    if (result.outcome === 'loss') prog.losses += 1;
    else prog.draws += 1;
  }
  p.claimedMatchIds.push(result.matchId);
  if (p.claimedMatchIds.length > ECONOMY.maxClaimedIdsKept) p.claimedMatchIds.splice(0, p.claimedMatchIds.length - ECONOMY.maxClaimedIdsKept);
  return { granted: true, reward };
}
