import type { Difficulty, GameDefinition, MatchConfiguration, MatchRequest, PlayerProfile } from '../../core/contracts';
import { effectiveAttributes, skillModifiers } from '../../core/attributes/attributes';
import { findOwned } from '../../core/equipment/shop';
import { randomId } from '../../core/storage/saveSchema';
import { lazySession } from '../../core/session/lazySession';
import { getShoe, SHOE_CATALOG, STARTER_SHOE } from './equipment/catalog';
import { CHALLENGES, getChallenge } from './rules/challenges';
import { DEFAULT_LEAPFROG_RULESET, LEAPFROG_RULESETS } from './rules/rulesets';

export const PERNINHA_NAME = 'Perninha';

/** Calçado do Perninha por dificuldade: mesma física e mesmos limites; muda só o jeito (ai/perninha.ts). */
const PERNINHA_SHOE: Record<Difficulty, string> = { easy: 'shoe-canvas', normal: 'shoe-canvas', hard: 'shoe-runner' };

/** Ajuda de iniciante (0–1): alarga a janela do toque e o quadrado. Nunca pula sozinha. */
export function leapfrogAssist(profile: PlayerProfile): number {
  const played = profile.progression?.['leapfrog']?.matches ?? 0;
  const setting = profile.settings.assist ?? 'auto';
  if (setting === 'off') return 0;
  if (setting === 'on') return 0.6;
  return Math.max(0, 0.6 - played * 0.06);
}

export function buildLeapfrogMatch(profile: PlayerProfile, req: MatchRequest): MatchConfiguration {
  const variant = req.variant === 'duel' || req.variant === 'distance' ? req.variant : 'challenge';
  const difficulty = req.difficulty ?? 'normal';
  const eq = getShoe(profile.equipped['leapfrog'] ?? STARTER_SHOE);
  const ruleset = LEAPFROG_RULESETS.find((r) => r.id === DEFAULT_LEAPFROG_RULESET)!;
  const participants: MatchConfiguration['participants'] = [
    {
      id: 'human',
      name: profile.name || 'Você',
      kind: 'human',
      equipmentId: eq.id,
      attributes: effectiveAttributes(eq, findOwned(profile, eq.id), skillModifiers('leapfrog', profile.skills?.['leapfrog'])),
    },
  ];
  if (variant === 'duel') {
    const ps = getShoe(PERNINHA_SHOE[difficulty]);
    participants.push({ id: 'bot', name: PERNINHA_NAME, kind: 'bot', equipmentId: ps.id, attributes: effectiveAttributes(ps), difficulty });
  }
  const challengeId = variant === 'challenge' ? getChallenge(String(req.options?.challengeId ?? CHALLENGES[0].id)).id : undefined;
  return {
    matchId: randomId('l-'),
    gameId: 'leapfrog',
    mode: 'single',
    ruleset,
    participants,
    seed: req.seed ?? (Math.random() * 2 ** 31) | 0,
    tutorial: !!req.tutorial,
    variant,
    options: { assist: leapfrogAssist(profile), challengeId },
  };
}

/** Pula-mula — Desafios, Duelo contra o Perninha e Modo Distância. O 3D só baixa ao jogar. */
export const leapfrogGame: GameDefinition = {
  id: 'leapfrog',
  name: 'Pula-mula',
  tagline: 'Corra, pule na marca de giz e pouse no quadradinho.',
  status: 'available',
  icon: '🤸',
  rulesets: LEAPFROG_RULESETS,
  defaultRulesetId: DEFAULT_LEAPFROG_RULESET,
  equipment: SHOE_CATALOG,
  equipmentNoun: { one: 'calçado', many: 'calçados', article: 'o' },
  starterItemId: STARTER_SHOE,
  opponentName: PERNINHA_NAME,
  variants: [
    { id: 'challenge', name: 'Desafios', description: 'Fases que vão destravando: de 1 até 20 pessoas na fila. Até 3 estrelas.', rewardNote: 'Tostões só nas estrelas novas.' },
    { id: 'duel', name: 'Duelo', description: 'Você e o Perninha se revezam. A fila cresce a cada rodada.', needsDifficulty: true },
    { id: 'distance', name: 'Modo Distância', description: 'A fila ganha mais uma pessoa a cada pulo certo. Até onde você vai?' },
  ],
  challenges: CHALLENGES.map((c) => ({ id: c.id, name: c.name, description: c.description })),
  recordLabels: {
    'leapfrog:people': { label: 'Maior fila pulada', unit: ' pessoas' },
    'leapfrog:jump': { label: 'Pulo mais longo', unit: ' m', decimals: 2 },
    'leapfrog:score': { label: 'Melhor nota de pouso', unit: '/100' },
  },
  buildMatch: buildLeapfrogMatch,
  createSession: (host, config, cb, ctx) =>
    lazySession(async () => (await import('./view/LeapfrogSession')).createLeapfrogSession, host, config, cb, ctx),
};
