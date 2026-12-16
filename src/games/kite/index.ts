import type { Difficulty, GameDefinition, MatchConfiguration, PlayerProfile } from '../../core/contracts';
import { effectiveAttributes, skillModifiers } from '../../core/attributes/attributes';
import { findOwned } from '../../core/equipment/shop';
import { randomId } from '../../core/storage/saveSchema';
import { lazySession } from '../../core/session/lazySession';
import { getKite, KITE_CATALOG } from './equipment/catalog';
import { DEFAULT_KITE_RULESET, KITE_RULESETS } from './rules/rulesets';

export const NANDO_NAME = 'Nando';

/**
 * Pipa do Nando por dificuldade: mesma física e mesmos limites; muda só a pipa e o "jeito"
 * de pilotar (perfil do cérebro em ai/nando.ts). Sem bônus escondido.
 */
const NANDO_KITE: Record<Difficulty, string> = { easy: 'kite-traditional', normal: 'kite-traditional', hard: 'kite-reinforced' };

/** Ajuda de iniciante (0–1): forte nas primeiras partidas e diminui com a maestria. Nunca joga sozinha. */
export function beginnerAssist(profile: PlayerProfile): number {
  const played = profile.progression?.['kite']?.matches ?? 0;
  const setting = profile.settings.assist ?? 'auto';
  if (setting === 'off') return 0;
  if (setting === 'on') return 0.6;
  return Math.max(0.15, 0.6 - played * 0.05);
}

export function buildKiteMatch(profile: PlayerProfile, req: { variant?: string; difficulty?: Difficulty; tutorial?: boolean; seed?: number }): MatchConfiguration {
  const variant = req.variant === 'training' ? 'training' : 'duel';
  const difficulty = req.difficulty ?? 'normal';
  const eq = getKite(profile.equipped['kite'] ?? 'kite-traditional');
  const owned = findOwned(profile, eq.id);
  const ruleset = KITE_RULESETS.find((r) => r.id === DEFAULT_KITE_RULESET)!;
  const participants: MatchConfiguration['participants'] = [
    {
      id: 'human',
      name: profile.name || 'Você',
      kind: 'human',
      equipmentId: eq.id,
      attributes: effectiveAttributes(eq, owned, skillModifiers('kite', profile.skills?.['kite'])),
    },
  ];
  if (variant === 'duel') {
    const nk = getKite(NANDO_KITE[difficulty]);
    participants.push({ id: 'bot', name: NANDO_NAME, kind: 'bot', equipmentId: nk.id, attributes: effectiveAttributes(nk), difficulty });
  }
  return {
    matchId: randomId('k-'),
    gameId: 'kite',
    mode: 'single',
    ruleset,
    participants,
    seed: req.seed ?? (Math.random() * 2 ** 31) | 0,
    tutorial: !!req.tutorial,
    variant,
    options: { assist: beginnerAssist(profile) },
  };
}

/** Pipa — Duelo Aéreo contra o Nando e Treino Livre. O módulo 3D só baixa ao jogar. */
export const kiteGame: GameDefinition = {
  id: 'kite',
  name: 'Pipa',
  tagline: 'Domine o céu do bairro no Duelo Aéreo contra o Nando.',
  status: 'available',
  icon: '🪁',
  rulesets: KITE_RULESETS,
  defaultRulesetId: DEFAULT_KITE_RULESET,
  equipment: KITE_CATALOG,
  equipmentNoun: { one: 'pipa', many: 'pipas', article: 'a' },
  starterItemId: 'kite-traditional',
  opponentName: NANDO_NAME,
  variants: [
    { id: 'duel', name: 'Duelo Aéreo', description: '90 s contra o Nando, o dono do céu. Fique por cima e ganhe os encontros.', needsDifficulty: true },
    { id: 'training', name: 'Treino Livre', description: 'Sem adversário e sem relógio. Treine à vontade.', rewardNote: 'Treino não dá Tostões.' },
  ],
  recordLabels: {
    'kite:clashes': { label: 'Encontros vencidos', unit: '' },
    'kite:score': { label: 'Maior pontuação no duelo', unit: ' pts' },
    'kite:height': { label: 'Maior altura (treino)', unit: ' m' },
  },
  buildMatch: buildKiteMatch,
  createSession: (host, config, cb, ctx) =>
    lazySession(async () => (await import('./view/KiteSession')).createKiteSession, host, config, cb, ctx),
};
