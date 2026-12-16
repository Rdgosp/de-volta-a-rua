import type { Equipment } from '../../../core/contracts';

/**
 * Pipas. Atributos (0–100): control, stability, lineHandling.
 * traits (multiplicadores arcade, 1 = tradicional — HIPÓTESES DE DESIGN, não aerodinâmica real):
 *  lift → sustentação · agility → velocidade de curva · resistance → tensão máxima suportada
 *  windSensitivity → quanto as rajadas mexem · mass → peso relativo · tail → tamanho da rabiola (visual + estabilidade)
 */
export const KITE_CATALOG: Equipment[] = [
  {
    id: 'kite-traditional',
    gameId: 'kite',
    name: 'Pipa tradicional',
    description: 'Papel de seda, varetas de bambu e rabiola de sacolinha. Equilibrada e dá para ganhar com ela.',
    rarity: 'comum',
    price: 0,
    free: true,
    look: 'traditional',
    baseAttributes: { control: 48, stability: 48, lineHandling: 48 },
    traits: { lift: 1, agility: 1, resistance: 1, windSensitivity: 1, mass: 1, tail: 1 },
    unlock: { minLevel: 1 },
    maxUpgradeLevel: 0,
    upgradeStep: 0,
  },
  {
    id: 'kite-reinforced',
    gameId: 'kite',
    name: 'Pipa reforçada',
    description: 'Papel duplo e varetas mais grossas. Aguenta puxão e não se assusta com rajada.',
    rarity: 'incomum',
    price: 350,
    look: 'reinforced',
    baseAttributes: { control: 44, stability: 64, lineHandling: 56 },
    traits: { lift: 0.95, agility: 0.88, resistance: 1.35, windSensitivity: 0.75, mass: 1.15, tail: 1.2 },
    unlock: { minLevel: 2 },
    maxUpgradeLevel: 0,
    upgradeStep: 0,
  },
  {
    id: 'kite-light',
    gameId: 'kite',
    name: 'Pipa leve',
    description: 'Sobe com qualquer brisa. Em dia de ventania, segure firme.',
    rarity: 'incomum',
    price: 450,
    look: 'light',
    baseAttributes: { control: 52, stability: 38, lineHandling: 46 },
    traits: { lift: 1.3, agility: 1.08, resistance: 0.85, windSensitivity: 1.4, mass: 0.8, tail: 0.9 },
    unlock: { minLevel: 3 },
    maxUpgradeLevel: 0,
    upgradeStep: 0,
  },
  {
    id: 'kite-raia',
    gameId: 'kite',
    name: 'Raia',
    description: 'Topo arredondado e rabiola curta. Vira rápido, pede mão leve.',
    rarity: 'raro',
    price: 650,
    look: 'raia',
    baseAttributes: { control: 66, stability: 40, lineHandling: 50 },
    traits: { lift: 1, agility: 1.35, resistance: 1, windSensitivity: 1.1, mass: 0.95, tail: 0.7 },
    unlock: { minLevel: 4 },
    maxUpgradeLevel: 0,
    upgradeStep: 0,
  },
  {
    id: 'kite-pro',
    gameId: 'kite',
    name: 'Pipa de competição',
    description: 'Para quem já domina o céu: rápida, firme e exigente na linha.',
    rarity: 'epico',
    price: 1200,
    look: 'pro',
    baseAttributes: { control: 62, stability: 58, lineHandling: 62 },
    traits: { lift: 1.12, agility: 1.22, resistance: 1.2, windSensitivity: 1.05, mass: 0.95, tail: 1 },
    unlock: { minLevel: 6 },
    maxUpgradeLevel: 0,
    upgradeStep: 0,
  },
];

export const getKite = (id: string) => KITE_CATALOG.find((k) => k.id === id) ?? KITE_CATALOG[0];

/** Aparência procedural. `compat` lista o que cada pipa aceita de personalização futura. */
export interface KiteLook {
  shape: 'diamond' | 'hex' | 'raia' | 'delta';
  colors: [string, string, string];
  pattern: 'split' | 'stripes' | 'circle' | 'cross' | 'star';
  tailSegments: number;
  tailColor: string;
  compat: { shapes: string[]; prints: boolean; colors: boolean; tails: boolean; spools: boolean };
}

const ALL = { prints: true, colors: true, tails: true, spools: true };
export const KITE_LOOKS: Record<string, KiteLook> = {
  traditional: { shape: 'diamond', colors: ['#d93a2b', '#f2c230', '#f4efe2'], pattern: 'split', tailSegments: 14, tailColor: '#f2c230', compat: { shapes: ['diamond'], ...ALL } },
  reinforced: { shape: 'hex', colors: ['#2c5d8f', '#f4efe2', '#1d2b3a'], pattern: 'stripes', tailSegments: 16, tailColor: '#f4efe2', compat: { shapes: ['hex'], ...ALL } },
  light: { shape: 'diamond', colors: ['#59b36a', '#f4efe2', '#2e6b3a'], pattern: 'circle', tailSegments: 12, tailColor: '#59b36a', compat: { shapes: ['diamond', 'delta'], ...ALL } },
  raia: { shape: 'raia', colors: ['#7a3fa0', '#f2c230', '#f4efe2'], pattern: 'cross', tailSegments: 8, tailColor: '#7a3fa0', compat: { shapes: ['raia'], ...ALL } },
  pro: { shape: 'delta', colors: ['#111821', '#e8792b', '#f4efe2'], pattern: 'star', tailSegments: 10, tailColor: '#e8792b', compat: { shapes: ['delta', 'diamond'], ...ALL } },
  // adversário (Nando): só aparência, mesma física da pipa que ele usa
  nando: { shape: 'diamond', colors: ['#1f8a8a', '#f4efe2', '#0f3d3d'], pattern: 'stripes', tailSegments: 14, tailColor: '#f4efe2', compat: { shapes: ['diamond'], ...ALL } },
};
