/**
 * Parâmetros de economia — PROVISÓRIOS. Alterar aqui não exige mudar lógica.
 * Ver docs/ECONOMY.md.
 */
export const ECONOMY = {
  startingCoins: 250,
  coinsByOutcome: { win: 50, loss: 15, draw: 25 },
  /** Bônus de Tostões por bolinha conquistada (pequeno, para premiar desempenho). */
  coinsPerPoint: 2,
  xpBase: 20,
  xpWinBonus: 30,
  xpDrawBonus: 10,
  xpPerPoint: 3,
  masteryXpPerMatch: 10,
  masteryXpPerPoint: 2,
  /** Custo da melhoria: índice = nível atual (0 → 1 custa upgradeCosts[0]). */
  upgradeCosts: [60, 120, 200, 320, 480],
  /** Multiplicadores de raridade sobre o custo de melhoria. */
  upgradeRarityMul: { comum: 1, incomum: 1.15, raro: 1.35, epico: 1.6, lendario: 2 } as Record<string, number>,
  /** Passe da Rua (futuro). Desativado nesta versão. */
  streetPass: { enabled: false, premiumCoinBonus: 0.5, premiumXpBonus: 0.25 },
  maxClaimedIdsKept: 60,
} as const;

/** XP necessário para sair do nível `level` para o próximo. */
export function xpToNextLevel(level: number): number {
  return 100 + 50 * (Math.max(1, level) - 1);
}

/** Nível de maestria a partir do XP de maestria acumulado. */
export function masteryLevelFromXp(xp: number): { level: number; into: number; next: number } {
  let level = 1;
  let rest = xp;
  let need = 60;
  while (rest >= need && level < 50) {
    rest -= need;
    level++;
    need = 60 + 30 * (level - 1);
  }
  return { level, into: rest, next: need };
}
