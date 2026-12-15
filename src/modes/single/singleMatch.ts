import type { Difficulty, MatchConfiguration, PlayerProfile, Ruleset } from '../../core/contracts';
import { effectiveAttributes } from '../../core/attributes/attributes';
import { findOwned } from '../../core/equipment/shop';
import { randomId } from '../../core/storage/saveSchema';
import { getEquipment } from '../../games/registry/registry';

/** Bolinha do bot por dificuldade — mesmas regras físicas do jogador, sem bônus escondido. */
const BOT_LOADOUT: Record<Difficulty, { equipmentId: string; bonus: number }> = {
  easy: { equipmentId: 'marble-common', bonus: 0 },
  normal: { equipmentId: 'marble-common', bonus: 6 },
  hard: { equipmentId: 'marble-cateye', bonus: 6 },
};

export const BOT_NAME = 'Juninho';

/** Monta a configuração de uma partida Single Player a partir do perfil local. */
export function buildSingleMatch(
  profile: PlayerProfile,
  gameId: string,
  ruleset: Ruleset,
  difficulty: Difficulty,
  opts: { tutorial?: boolean; seed?: number } = {},
): MatchConfiguration {
  const eqId = profile.equipped[gameId] ?? 'marble-common';
  const eq = getEquipment(gameId, eqId) ?? getEquipment(gameId, 'marble-common')!;
  const owned = findOwned(profile, eq.id);
  const botLoad = BOT_LOADOUT[difficulty];
  const botEq = getEquipment(gameId, botLoad.equipmentId)!;
  const botAttrs = effectiveAttributes(botEq, undefined, [
    { attribute: 'power', add: botLoad.bonus, source: 'bot' },
    { attribute: 'precision', add: botLoad.bonus, source: 'bot' },
    { attribute: 'control', add: botLoad.bonus, source: 'bot' },
  ]);
  return {
    matchId: randomId('m-'),
    gameId,
    mode: 'single',
    ruleset,
    participants: [
      { id: 'human', name: profile.name || 'Você', kind: 'human', equipmentId: eq.id, attributes: effectiveAttributes(eq, owned) },
      { id: 'bot', name: BOT_NAME, kind: 'bot', equipmentId: botEq.id, attributes: botAttrs, difficulty },
    ],
    seed: opts.seed ?? (Math.random() * 2 ** 31) | 0,
    tutorial: !!opts.tutorial,
  };
}
