import type { Ruleset } from '../../../core/contracts';

/**
 * Parâmetros da Pipa — tudo arcade e ajustável por dados (HIPÓTESES de design, a validar em teste).
 * Unidades: metros, segundos, radianos.
 */
export interface KitePhysicsParams {
  /** Vento médio (m/s) e intensidade das rajadas (fração do vento). */
  wind: number;
  gust: number;
  /** Sustentação base: quanto do vento vira velocidade da pipa. */
  lift: number;
  /** Afundamento por gravidade (rad/s) quando a linha está frouxa. */
  gravity: number;
  /** Arrasto: tempo (s) para a velocidade chegar ao alvo. */
  drag: number;
  /** Curva máxima (rad/s) e resposta do comando (s). */
  turnRate: number;
  response: number;
  /** Tendência de "endireitar" para cima quando o comando é solto (rad/s). */
  selfRighting: number;
  /** Linha: mínimo, máximo, velocidade para recolher e para soltar (m/s). */
  lineMin: number;
  lineMax: number;
  reelSpeed: number;
  outSpeed: number;
  /** Tensão a partir da qual a pipa embica (antes do multiplicador de resistência). */
  overload: number;
  /** Altura do ponto de onde sai a linha (mão na laje). */
  anchorHeight: number;
}

export interface KiteDuelParams {
  seconds: number;
  /** Distância (m) entre pipas para começar um encontro. */
  engageRadius: number;
  /** As linhas contam como cruzadas quando passam a menos disto (m) uma da outra. */
  crossRadius: number;
  /** Intervalo mínimo entre encontros (s). */
  cooldown: number;
  /** Janela (s) da puxada certeira antes do encontro. */
  timingWindow: number;
  /** Firmeza inicial de cada pipa (0–100). */
  firmness: number;
  /** Pontos: encontro vencido, segundo acima do adversário, cada ponto de firmeza que sobra. */
  pointsPerClash: number;
  pointsPerSecondAbove: number;
  pointsPerFirmness: number;
  /** Queda até o telhado: perde firmeza e relança com ajuda. */
  groundPenalty: number;
}

export type KiteRuleParams = {
  physics: KitePhysicsParams;
  duel: KiteDuelParams;
};

export type KiteRuleset = Ruleset<KiteRuleParams>;

export const KITE_PHYSICS: KitePhysicsParams = {
  wind: 7,
  gust: 0.28,
  lift: 1.25,
  gravity: 0.32,
  drag: 0.55,
  turnRate: 2.4,
  response: 0.16,
  selfRighting: 0.9,
  lineMin: 18,
  lineMax: 55,
  reelSpeed: 7,
  outSpeed: 6,
  overload: 0.92,
  anchorHeight: 4.6,
};

export const KITE_DUEL: KiteDuelParams = {
  seconds: 90,
  engageRadius: 3.2,
  crossRadius: 0.9,
  cooldown: 1.3,
  timingWindow: 0.45,
  firmness: 100,
  pointsPerClash: 100,
  pointsPerSecondAbove: 2,
  pointsPerFirmness: 1,
  groundPenalty: 10,
};

export const KITE_RULESETS: KiteRuleset[] = [
  {
    id: 'duelo-aereo-v1',
    gameId: 'kite',
    version: 1,
    category: 'official',
    name: 'Duelo Aéreo',
    description: '90 segundos no céu contra o Nando. Ganhe encontros, fique por cima e mantenha a pipa firme.',
    params: { physics: KITE_PHYSICS, duel: KITE_DUEL },
  },
];
export const DEFAULT_KITE_RULESET = KITE_RULESETS[0].id;
