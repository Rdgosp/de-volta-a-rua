import type { Ruleset } from '../../../core/contracts';

/**
 * Parâmetros da Pula-mula — arcade e ajustáveis por dados (HIPÓTESES de design, a validar em teste).
 * Unidades: metros, segundos. O percurso é medido em "s" (metros para a frente a partir da marca de giz).
 */
export type JumpPhysicsParams = {
  gravity: number;
  /** Distância da corrida até a marca (m) e distância em que se chega à velocidade da corrida (m). */
  runLength: number;
  accelDistance: number;
  /** Velocidade máxima = base + porImpulso × (Impulso/100), vezes o calçado. */
  baseSpeed: number;
  speedPerRunup: number;
  /** Velocidade vertical do salto = base + porImpulsão × (Impulsão/100), vezes o calçado. */
  baseVy: number;
  vyPerImpulse: number;
  /** Janela de tempo do toque (s): erro deste tamanho zera a qualidade (curva quadrática). */
  timingWindow: number;
  timingPerBalance: number;
  /** Quanto dá para passar da marca e ainda pular (m). */
  foulTolerance: number;
  /** Toques mais cedo que isto (s antes da marca) são ignorados — "ainda não". */
  earliestTap: number;
  /** Qualidade mínima de um pulo dentro da janela larga. */
  minQuality: number;
  /** Quanto o corpo encolhe por cima da mula (pernas abertas) — folga de altura. */
  tuck: number;
  /** Faltou mais que isto de altura → o pulo para em cima (sem tombo). */
  blockDeficit: number;
  /** Controle lateral no ar (m/s) e tempo de resposta (s). */
  baseLateral: number;
  lateralPerAir: number;
  lateralResponse: number;
};

export type LeapfrogParams = {
  physics: JumpPhysicsParams;
  /** Tentativas por desafio (vale a melhor). */
  challengeAttempts: number;
  /** Duelo: tamanho da fila em cada rodada (os dois pulam a mesma fila). */
  duelRows: number[];
  /** Modo distância: fila inicial, espaçamento e acréscimo por pulo certo. */
  distance: { start: number; step: number; spacing: number; zoneLen: number; halfW: number };
};

export const DEFAULT_JUMP_PHYSICS: JumpPhysicsParams = {
  gravity: 9.8,
  runLength: 11,
  accelDistance: 6.5,
  baseSpeed: 6.9,
  speedPerRunup: 2.6,
  baseVy: 3.3,
  vyPerImpulse: 1.5,
  timingWindow: 0.13,
  timingPerBalance: 0.05,
  foulTolerance: 0.2,
  earliestTap: 0.45,
  minQuality: 0.35,
  tuck: 0.3,
  blockDeficit: 0.32,
  baseLateral: 0.7,
  lateralPerAir: 1.5,
  lateralResponse: 0.18,
};

export const LEAPFROG_RULESETS: Ruleset<LeapfrogParams>[] = [
  {
    id: 'leapfrog-street',
    gameId: 'leapfrog',
    version: 1,
    category: 'official',
    name: 'Pula-mula da rua',
    description: 'Corrida até a marca de giz, pulo por cima da fila e pouso dentro do quadrado.',
    params: {
      physics: DEFAULT_JUMP_PHYSICS,
      challengeAttempts: 3,
      duelRows: [2, 3, 4, 5, 6],
      distance: { start: 3, step: 1, spacing: 0.42, zoneLen: 1.6, halfW: 0.9 },
    },
  },
];
export const DEFAULT_LEAPFROG_RULESET = 'leapfrog-street';
