import type { GameDefinition } from '../../core/contracts';
import { MARBLE_CATALOG } from './equipment/catalog';
import { DEFAULT_RULESET_ID, RULESETS } from './rules/rulesets';
import { MarblesScene } from './scenes/MarblesScene';
import { Canvas2DView } from './view/Canvas2DView';
import type { ViewFactory } from './view/types';

/** A POV 3D (Three.js) só é baixada quando o jogador entra numa partida com a visão 3D. */
const povFactory: ViewFactory = async (host, vh) => {
  const { createPovView } = await import('./pov/PovView');
  return createPovView(host, vh);
};
const flatFactory: ViewFactory = (host, vh) => new Canvas2DView(host, vh);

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
  createSession: (host, config, cb, ctx) => new MarblesScene(host, config, cb, ctx, ctx.settings.view === '2d' ? flatFactory : povFactory),
};
