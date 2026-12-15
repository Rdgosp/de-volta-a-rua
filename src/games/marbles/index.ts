import type { GameDefinition } from '../../core/contracts';
import { MARBLE_CATALOG } from './equipment/catalog';
import { DEFAULT_RULESET_ID, RULESETS } from './rules/rulesets';
import { MarblesScene } from './scenes/MarblesScene';

/** Bolinha de Gude — primeira brincadeira jogável do DE VOLTA À RUA. */
export const marblesGame: GameDefinition = {
  id: 'marbles',
  name: 'Bolinha de Gude',
  tagline: 'Tire as bolinhas do triângulo antes do Juninho.',
  status: 'available',
  icon: '🔵',
  rulesets: RULESETS,
  defaultRulesetId: DEFAULT_RULESET_ID,
  equipment: MARBLE_CATALOG,
  createSession: (host, config, cb, ctx) => new MarblesScene(host, config, cb, ctx),
};
