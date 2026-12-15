/** Parâmetros físicos (unidades do mundo: ~1 unidade ≈ 1 cm). Ajustáveis no painel de debug. */
export interface PhysicsConfig {
  /** Passo fixo da simulação (s). */
  dt: number;
  /** Desaceleração constante por atrito de rolamento na terra (u/s²). */
  friction: number;
  /** Amortecimento proporcional à velocidade (1/s). */
  linearDamping: number;
  /** Restituição bolinha × bolinha. */
  restitution: number;
  /** Restituição contra o meio-fio. */
  wallRestitution: number;
  /** Restituição contra pedras. */
  rockRestitution: number;
  /** Abaixo desta velocidade a bolinha para (u/s). */
  restSpeed: number;
  /** Tempo máximo de uma jogada antes da frenagem forçada (s). */
  maxShotTime: number;
  /** Velocidade máxima base do lançamento (u/s), escalada pela Potência. */
  baseMaxSpeed: number;
  /** Fração máxima do raio que uma bolinha pode percorrer por sub-passo (anti-atravessamento). */
  maxTravelPerSubstep: number;
}

export const DEFAULT_PHYSICS: PhysicsConfig = {
  dt: 1 / 120,
  friction: 34,
  linearDamping: 0.35,
  restitution: 0.9,
  wallRestitution: 0.45,
  rockRestitution: 0.55,
  restSpeed: 0.6,
  maxShotTime: 9,
  baseMaxSpeed: 92,
  maxTravelPerSubstep: 0.35,
};
