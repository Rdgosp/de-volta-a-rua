import type { Equipment } from '../../../core/contracts';

/**
 * Calçados da Pula-mula. Atributos (0–100): runup (Impulso), impulse (Impulsão),
 * airControl (Controle aéreo), balance (Equilíbrio).
 * traits (multiplicadores arcade, 1 = tênis de lona — HIPÓTESES DE DESIGN):
 *  speed → velocidade máxima da corrida · spring → força do salto · grip → aderência (janela de tempo do pulo)
 * `look`: 'nome:#corPrincipal,#corDaSola' (desenhado em 2D na loja e no pé do jogador).
 */
export const SHOE_CATALOG: Equipment[] = [
  {
    id: 'shoe-canvas',
    gameId: 'leapfrog',
    name: 'Tênis de lona',
    description: 'O tênis de todo dia. Leve, simples e dá para pular a rua inteira com ele.',
    rarity: 'comum',
    price: 0,
    free: true,
    look: 'canvas:#2f6fb0,#f4efe2',
    baseAttributes: { runup: 45, impulse: 45, airControl: 45, balance: 45 },
    traits: { speed: 1, spring: 1, grip: 1 },
    unlock: { minLevel: 1 },
    maxUpgradeLevel: 0,
    upgradeStep: 0,
  },
  {
    id: 'shoe-runner',
    gameId: 'leapfrog',
    name: 'Tênis de corrida',
    description: 'Sola fina e leve. A corrida fica mais rápida; o pouso pede mais cuidado.',
    rarity: 'incomum',
    price: 380,
    look: 'runner:#e0c341,#3a3a3a',
    baseAttributes: { runup: 62, impulse: 48, airControl: 44, balance: 40 },
    traits: { speed: 1.04, spring: 1, grip: 1 },
    unlock: { minLevel: 2 },
    maxUpgradeLevel: 0,
    upgradeStep: 0,
  },
  {
    id: 'shoe-cushion',
    gameId: 'leapfrog',
    name: 'Tênis amortecido',
    description: 'Solado grosso que devolve o impulso. Sobe mais e pousa macio.',
    rarity: 'raro',
    price: 620,
    look: 'cushion:#d9534f,#ffffff',
    baseAttributes: { runup: 50, impulse: 64, airControl: 46, balance: 56 },
    traits: { speed: 1, spring: 1.05, grip: 1 },
    unlock: { minLevel: 4 },
    maxUpgradeLevel: 0,
    upgradeStep: 0,
  },
  {
    id: 'shoe-skate',
    gameId: 'leapfrog',
    name: 'Tênis de skate',
    description: 'Sola reta e firme. Pisa certinho na marca e corrige melhor no ar.',
    rarity: 'epico',
    price: 900,
    look: 'skate:#3a3a3a,#e57f3b',
    baseAttributes: { runup: 56, impulse: 56, airControl: 66, balance: 64 },
    traits: { speed: 1.02, spring: 1.02, grip: 1.15 },
    unlock: { minLevel: 6 },
    maxUpgradeLevel: 0,
    upgradeStep: 0,
  },
];

export const STARTER_SHOE = 'shoe-canvas';

export function getShoe(id: string | undefined): Equipment {
  return SHOE_CATALOG.find((e) => e.id === id) ?? SHOE_CATALOG[0];
}

/** Cores do calçado a partir do `look`. */
export function shoeColors(look: string): [string, string] {
  const c = (look.split(':')[1] ?? '#2f6fb0,#f4efe2').split(',');
  return [c[0] ?? '#2f6fb0', c[1] ?? '#f4efe2'];
}
