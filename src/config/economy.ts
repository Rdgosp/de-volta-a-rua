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
  /** v0.3 — teto de pontos de desempenho usados no bônus (evita bônus desproporcional). */
  maxRewardPoints: 10,
} as const;

/**
 * v0.3 — recompensa por brincadeira e variante. Uma única moeda (Tostões).
 * `coinsMul` escala Tostões da variante; `xpMul` escala XP. Treino livre: 0 Tostões (sem farm).
 */
export interface VariantEconomy {
  coinsMul: number;
  xpMul: number;
  /** Bônus fixo quando o jogador bate um recorde próprio (uma vez por recorde). */
  recordBonus?: number;
  /** Bônus por estrela NOVA conquistada num desafio (estrelas já ganhas não pagam de novo). */
  coinsPerNewStar?: number;
  /** Multiplicador extra de Tostões ao repetir um desafio já vencido sem estrela nova. */
  replayCoinsMul?: number;
}
export const VARIANT_ECONOMY: Record<string, VariantEconomy> = {
  default: { coinsMul: 1, xpMul: 1 },
  'kite:duel': { coinsMul: 1, xpMul: 1 },
  'kite:training': { coinsMul: 0, xpMul: 0.25 },
  'leapfrog:duel': { coinsMul: 1, xpMul: 1 },
  'leapfrog:challenge': { coinsMul: 0.4, xpMul: 0.6, coinsPerNewStar: 20, replayCoinsMul: 0.25 },
  'leapfrog:distance': { coinsMul: 0.2, xpMul: 0.4, recordBonus: 30 },
};
export const variantEconomy = (gameId: string, variant?: string): VariantEconomy => {
  const base = variant?.split(':')[0];
  return VARIANT_ECONOMY[`${gameId}:${base}`] ?? VARIANT_ECONOMY.default;
};

/** Textos do bônus de desempenho por brincadeira. */
export const POINT_LABELS: Record<string, (n: number) => string> = {
  marbles: (n) => `${n} bolinha${n > 1 ? 's' : ''} conquistada${n > 1 ? 's' : ''}`,
  kite: (n) => `Desempenho no céu (${n}/10)`,
  leapfrog: (n) => `Qualidade dos pulos (${n}/10)`,
};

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
