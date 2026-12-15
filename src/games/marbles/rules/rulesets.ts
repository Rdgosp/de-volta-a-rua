import type { Ruleset } from '../../../core/contracts';

/** Parâmetros de regras da Bolinha de Gude — tudo configurável por dados. */
export type MarblesRuleParams = {
  targetCount: number;
  /** Duração da partida em segundos (relógio de jogo). */
  matchSeconds: number;
  /** Máximo de lançamentos seguidos na mesma vez (continua quando conquista bolinha). */
  maxShotsPerTurn: number;
  /** Se pode escolher a posição na linha de lançamento antes do primeiro tiro da vez. */
  allowLinePlacement: boolean;
  /** Quem acerta continua lançando de onde a bolinha parou. */
  continueOnScore: boolean;
  /** Bolinha atiradora que para dentro do triângulo encerra a vez. */
  shooterInTriangleEndsTurn: boolean;
  /** Lado do triângulo (unidades do mundo). */
  triangleSide: number;
  /** Desempate: bolinhas no triângulo e rodadas máximas (morte súbita). */
  tiebreakTargets: number;
  tiebreakMaxRounds: number;
};

export type MarblesRuleset = Ruleset<MarblesRuleParams>;

const base: MarblesRuleParams = {
  targetCount: 9,
  matchSeconds: 120,
  maxShotsPerTurn: 3,
  allowLinePlacement: true,
  continueOnScore: true,
  shooterInTriangleEndsTurn: true,
  triangleSide: 28,
  tiebreakTargets: 3,
  tiebreakMaxRounds: 3,
};

/**
 * Triângulo Arcade V1 — adaptação arcade OFICIAL do jogo.
 * Inspirada na brincadeira do triângulo; não representa todas as variantes tradicionais brasileiras.
 */
export const RULESETS: MarblesRuleset[] = [
  {
    id: 'triangulo-arcade-v1',
    gameId: 'marbles',
    version: 1,
    category: 'official',
    name: 'Triângulo Arcade',
    description: '9 bolinhas no triângulo, 2 minutos. Quem tirar mais, ganha. Acertou? Joga de novo de onde parou.',
    params: { ...base },
  },
  {
    id: 'triangulo-rapido-v1',
    gameId: 'marbles',
    version: 1,
    category: 'official',
    name: 'Triângulo Rápido',
    description: 'Partida curta: 6 bolinhas e 75 segundos.',
    params: { ...base, targetCount: 6, matchSeconds: 75, triangleSide: 24 },
  },
  {
    id: 'triangulo-tiro-unico-v1',
    gameId: 'marbles',
    version: 1,
    category: 'regional',
    name: 'Um tiro por vez',
    description: 'Variação comum em várias turmas: cada um joga uma vez, mesmo acertando. Sem escolher posição.',
    params: { ...base, maxShotsPerTurn: 1, continueOnScore: false, allowLinePlacement: false },
  },
];

export const DEFAULT_RULESET_ID = 'triangulo-arcade-v1';
export const TUTORIAL_RULESET: MarblesRuleset = {
  ...RULESETS[0],
  id: 'triangulo-tutorial',
  name: 'Primeira partida',
  params: { ...base, targetCount: 6, matchSeconds: 90, triangleSide: 24 },
};

export function getRuleset(id: string): MarblesRuleset {
  return RULESETS.find((r) => r.id === id) ?? RULESETS[0];
}

/** Regras da turma: cria um ruleset personalizado validando os limites. */
export function customRuleset(overrides: Partial<MarblesRuleParams>, from: MarblesRuleset = RULESETS[0]): MarblesRuleset {
  const p = { ...from.params, ...overrides };
  p.targetCount = Math.round(Math.min(15, Math.max(1, p.targetCount)));
  p.matchSeconds = Math.round(Math.min(600, Math.max(20, p.matchSeconds)));
  p.maxShotsPerTurn = Math.round(Math.min(10, Math.max(1, p.maxShotsPerTurn)));
  p.triangleSide = Math.min(40, Math.max(16, p.triangleSide));
  return { ...from, id: `custom-${from.id}`, category: 'custom', name: 'Regras da turma', params: p };
}
