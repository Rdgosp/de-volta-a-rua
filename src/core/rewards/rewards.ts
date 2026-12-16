import type { MatchResult, PlayerProfile, Reward } from '../contracts';
import { ECONOMY, POINT_LABELS, variantEconomy } from '../../config/economy';
import { addXp } from '../progression/progression';
import { emptyProgression } from '../storage/saveSchema';

/** Pontos de desempenho usados no bônus: rewardPoints (0–10) ou o placar do jogador. */
export function performancePoints(result: MatchResult, humanId: string): number {
  const raw = result.rewardPoints ?? result.scores[humanId] ?? 0;
  return Math.max(0, Math.min(ECONOMY.maxRewardPoints, Math.round(raw)));
}

/** Recordes e estrelas que esta partida realmente melhora (sem tocar no perfil). */
export function improvements(p: PlayerProfile | undefined, result: MatchResult): { records: string[]; newStars: number } {
  const records = Object.entries(result.records ?? {})
    .filter(([k, v]) => Number.isFinite(v) && v > (p?.records?.[k] ?? 0))
    .map(([k]) => k);
  const st = result.stars;
  const newStars = st ? Math.max(0, Math.min(3, st.stars) - (p?.challengeStars?.[st.challengeId] ?? 0)) : 0;
  return { records, newStars };
}

/**
 * Calcula a recompensa de uma partida. Pura: não altera o perfil.
 * `profile` (opcional) só é lido para saber se recordes/estrelas são novos.
 */
export function computeReward(result: MatchResult, humanId: string, opts: { premiumPass?: boolean; profile?: PlayerProfile } = {}): Reward {
  const points = performancePoints(result, humanId);
  const ve = variantEconomy(result.gameId, result.variant);
  const reasons: Reward['reasons'] = [];
  const imp = improvements(opts.profile, result);
  // Repetir um desafio já vencido sem ganhar estrela nova paga só uma fração (evita "farm" no desafio mais curto).
  const replay = ve.replayCoinsMul != null && !!result.stars && imp.newStars === 0 && (opts.profile?.challengeStars?.[result.stars.challengeId] ?? 0) > 0;
  const cm = ve.coinsMul * (replay ? ve.replayCoinsMul! : 1);
  const outcomeLabel = { win: 'Vitória', loss: 'Participação', draw: 'Empate' }[result.outcome];
  const outcomeXp = ECONOMY.xpBase + (result.outcome === 'win' ? ECONOMY.xpWinBonus : result.outcome === 'draw' ? ECONOMY.xpDrawBonus : 0);
  const label = result.variant?.startsWith('training') ? 'Treino' : outcomeLabel;
  reasons.push({ label: replay ? `${label} (desafio repetido)` : label, coins: Math.round(ECONOMY.coinsByOutcome[result.outcome] * cm), xp: Math.round(outcomeXp * ve.xpMul) });
  if (points > 0) {
    const text = (POINT_LABELS[result.gameId] ?? POINT_LABELS.marbles)(points);
    reasons.push({ label: text, coins: Math.round(points * ECONOMY.coinsPerPoint * cm), xp: Math.round(points * ECONOMY.xpPerPoint * ve.xpMul) });
  }
  if (ve.recordBonus && imp.records.length) reasons.push({ label: 'Novo recorde', coins: ve.recordBonus, xp: 10 });
  if (ve.coinsPerNewStar && imp.newStars > 0) reasons.push({ label: `${imp.newStars} estrela${imp.newStars > 1 ? 's' : ''} nova${imp.newStars > 1 ? 's' : ''}`, coins: imp.newStars * ve.coinsPerNewStar, xp: imp.newStars * 10 });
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
    masteryXp: Math.round((ECONOMY.masteryXpPerMatch + points * ECONOMY.masteryXpPerPoint) * Math.max(ve.xpMul, 0.25)),
    reasons,
    levelUps: [],
  };
}

export type ClaimOutcome = { granted: true; reward: Reward } | { granted: false; reason: 'already-claimed' };

/**
 * Concede a recompensa uma única vez por matchId (idempotente).
 * Também grava recordes e estrelas (só se forem maiores). Deve ser chamada dentro de SaveManager.update.
 * É o ÚNICO ponto que paga Tostões por partida.
 */
export function claimReward(p: PlayerProfile, result: MatchResult, humanId: string): ClaimOutcome {
  if (p.claimedMatchIds.includes(result.matchId)) return { granted: false, reason: 'already-claimed' };
  const reward = computeReward(result, humanId, { profile: p });
  p.coins += reward.coins;
  reward.levelUps = addXp(p, reward.xp);
  const prog = (p.progression[result.gameId] ??= emptyProgression(result.gameId));
  const points = result.scores[humanId] ?? 0;
  prog.masteryXp += reward.masteryXp;
  const training = result.variant?.startsWith('training');
  if (!training) {
    prog.matches += 1;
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
  }
  p.records ??= {};
  for (const [k, v] of Object.entries(result.records ?? {})) if (Number.isFinite(v) && v > (p.records[k] ?? 0)) p.records[k] = v;
  if (result.stars) {
    p.challengeStars ??= {};
    const id = result.stars.challengeId;
    p.challengeStars[id] = Math.max(p.challengeStars[id] ?? 0, Math.max(0, Math.min(3, result.stars.stars)));
  }
  p.claimedMatchIds.push(result.matchId);
  if (p.claimedMatchIds.length > ECONOMY.maxClaimedIdsKept) p.claimedMatchIds.splice(0, p.claimedMatchIds.length - ECONOMY.maxClaimedIdsKept);
  return { granted: true, reward };
}
