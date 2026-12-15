import type { Equipment } from '../../../core/contracts';

/**
 * Coleção inicial de bolinhas.
 * As características são HIPÓTESES DE DESIGN ARCADE, não propriedades científicas dos materiais.
 * traits.mass  → massa relativa (vidro comum = 1)
 * traits.handling → dificuldade de manuseio (1 = normal; maior = mais desvio no lançamento)
 * traits.radius → raio em unidades do mundo
 */
export const MARBLE_CATALOG: Equipment[] = [
  {
    id: 'marble-common',
    gameId: 'marbles',
    name: 'Bolinha de vidro',
    description: 'A clássica do saquinho de pano. Equilibrada e honesta.',
    rarity: 'comum',
    price: 0,
    free: true,
    look: 'common',
    baseAttributes: { power: 40, precision: 40, control: 40 },
    traits: { mass: 1, handling: 1, radius: 1.75 },
    unlock: { minLevel: 1 },
    maxUpgradeLevel: 3,
    upgradeStep: 6,
  },
  {
    id: 'marble-cateye',
    gameId: 'marbles',
    name: 'Olho de gato',
    description: 'A pétala colorida lá dentro. Obedece a mão de quem joga.',
    rarity: 'incomum',
    price: 150,
    look: 'cateye',
    baseAttributes: { power: 40, precision: 46, control: 62 },
    traits: { mass: 1, handling: 0.75, radius: 1.75 },
    unlock: { minLevel: 1 },
    maxUpgradeLevel: 4,
    upgradeStep: 6,
  },
  {
    id: 'marble-milky',
    gameId: 'marbles',
    name: 'Leitosa',
    description: 'Branquinha e opaca. Mira firme, força na medida.',
    rarity: 'incomum',
    price: 300,
    look: 'milky',
    baseAttributes: { power: 50, precision: 64, control: 46 },
    traits: { mass: 1.08, handling: 0.9, radius: 1.75 },
    unlock: { minLevel: 2 },
    maxUpgradeLevel: 4,
    upgradeStep: 6,
  },
  {
    id: 'marble-steel',
    gameId: 'marbles',
    name: 'Bolinha de aço',
    description: 'Pesada, atropela o que vê pela frente. Difícil de domar.',
    rarity: 'raro',
    price: 600,
    look: 'steel',
    baseAttributes: { power: 62, precision: 42, control: 24 },
    traits: { mass: 2.3, handling: 2.2, radius: 1.6 },
    unlock: { minLevel: 3 },
    maxUpgradeLevel: 4,
    upgradeStep: 7,
  },
  {
    id: 'marble-crystal',
    gameId: 'marbles',
    name: 'Cristal especial',
    description: 'Aquela que ninguém queria arriscar no jogo. Brilha diferente.',
    rarity: 'epico',
    price: 1400,
    look: 'crystal',
    baseAttributes: { power: 64, precision: 66, control: 66 },
    traits: { mass: 1.2, handling: 0.6, radius: 1.75 },
    unlock: { minLevel: 5 },
    maxUpgradeLevel: 5,
    upgradeStep: 6,
  },
];

export const RARITY_LABEL: Record<string, string> = {
  comum: 'Comum',
  incomum: 'Incomum',
  raro: 'Rara',
  epico: 'Épica',
  lendario: 'Lendária',
};

export const getMarble = (id: string) => MARBLE_CATALOG.find((m) => m.id === id);
