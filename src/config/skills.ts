/**
 * Habilidades passivas (categoria Melhorias da loja) — DADOS. Cada uma soma pontos em
 * um atributo da própria brincadeira. Custos moderados e sem atalho pago (ver docs/ECONOMY_V03.md).
 * A bolinha não tem habilidades: ela melhora por bolinha, como na v0.1.
 */
export interface SkillDefinition {
  key: string;
  gameId: string;
  attribute: string;
  name: string;
  description: string;
  maxLevel: number;
  pointsPerLevel: number;
  /** Custo para subir do nível i para i+1. */
  costs: number[];
  /** Nível geral mínimo para cada nível da habilidade (mesmo índice de costs). */
  minLevel: number[];
}

const COSTS = [80, 150, 240, 360, 500];
const LEVELS = [1, 2, 3, 5, 7];

export const SKILLS: Record<string, SkillDefinition[]> = {
  kite: [
    { key: 'control', gameId: 'kite', attribute: 'control', name: 'Controle', description: 'A pipa vira e sobe mais rápido quando você arrasta.', maxLevel: 5, pointsPerLevel: 6, costs: COSTS, minLevel: LEVELS },
    { key: 'stability', gameId: 'kite', attribute: 'stability', name: 'Estabilidade', description: 'Menos balanço nas rajadas e na hora do duelo.', maxLevel: 5, pointsPerLevel: 6, costs: COSTS, minLevel: LEVELS },
    { key: 'lineHandling', gameId: 'kite', attribute: 'lineHandling', name: 'Manejo de linha', description: 'Recolhe mais rápido e aguenta mais tensão sem perder controle.', maxLevel: 5, pointsPerLevel: 6, costs: COSTS, minLevel: LEVELS },
  ],
  leapfrog: [
    { key: 'runup', gameId: 'leapfrog', attribute: 'runup', name: 'Impulso', description: 'Libera corridas mais longas e mais velocidade.', maxLevel: 5, pointsPerLevel: 7, costs: COSTS, minLevel: LEVELS },
    { key: 'impulse', gameId: 'leapfrog', attribute: 'impulse', name: 'Impulsão', description: 'Pulo mais alto e mais longo com o mesmo toque.', maxLevel: 5, pointsPerLevel: 7, costs: COSTS, minLevel: LEVELS },
    { key: 'airControl', gameId: 'leapfrog', attribute: 'airControl', name: 'Controle aéreo', description: 'Mais correção de direção durante o pulo.', maxLevel: 5, pointsPerLevel: 7, costs: COSTS, minLevel: LEVELS },
    { key: 'balance', gameId: 'leapfrog', attribute: 'balance', name: 'Equilíbrio', description: 'Pouso mais firme, mesmo chegando torto.', maxLevel: 5, pointsPerLevel: 7, costs: COSTS, minLevel: LEVELS },
  ],
};

export const findSkill = (gameId: string, key: string) => SKILLS[gameId]?.find((s) => s.key === key);
