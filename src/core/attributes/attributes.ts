import type { AttributeKey, AttributeModifier, AttributeSet, Equipment, GameId, InventoryItem } from '../contracts';
import { SKILLS } from '../../config/skills';

export interface AttributeMeta {
  key: AttributeKey;
  label: string;
  hint: string;
}

/** Atributos de cada brincadeira (rótulo e dica para o jogador). Adicionar chaves aqui é suficiente para estender. */
export const GAME_ATTRIBUTES: Record<GameId, AttributeMeta[]> = {
  marbles: [
    { key: 'power', label: 'Potência', hint: 'Força máxima do lançamento' },
    { key: 'precision', label: 'Precisão', hint: 'Linha de mira mais longa e mira mais estável' },
    { key: 'control', label: 'Controle', hint: 'Força mais fácil de dosar e bolinha mais obediente' },
  ],
  kite: [
    { key: 'control', label: 'Controle', hint: 'A pipa responde mais rápido ao seu dedo' },
    { key: 'stability', label: 'Estabilidade', hint: 'Balança menos nas rajadas de vento' },
    { key: 'lineHandling', label: 'Manejo de linha', hint: 'Recolhe mais rápido e aguenta mais tensão' },
  ],
  leapfrog: [
    { key: 'runup', label: 'Impulso', hint: 'Corrida mais longa e mais rápida' },
    { key: 'impulse', label: 'Impulsão', hint: 'Salto mais alto e mais longo' },
    { key: 'airControl', label: 'Controle aéreo', hint: 'Corrige mais a direção no ar' },
    { key: 'balance', label: 'Equilíbrio', hint: 'Pouso mais firme e área de pouso mais tolerante' },
  ],
};

/** Compatibilidade (v0.1/v0.2): chaves e rótulos da bolinha. */
export const ATTRIBUTE_KEYS: AttributeKey[] = GAME_ATTRIBUTES.marbles.map((a) => a.key);
export const ATTRIBUTE_LABELS: Record<AttributeKey, string> = Object.fromEntries(GAME_ATTRIBUTES.marbles.map((a) => [a.key, a.label]));
export const ATTRIBUTE_HINTS: Record<AttributeKey, string> = Object.fromEntries(GAME_ATTRIBUTES.marbles.map((a) => [a.key, a.hint]));
export const ATTRIBUTE_MAX = 100;

export const attributeKeysFor = (gameId: GameId): AttributeKey[] => (GAME_ATTRIBUTES[gameId] ?? []).map((a) => a.key);
export const attributeMeta = (gameId: GameId, key: AttributeKey): AttributeMeta =>
  GAME_ATTRIBUTES[gameId]?.find((a) => a.key === key) ?? { key, label: key, hint: '' };

export const clampAttr = (v: number) => Math.max(0, Math.min(ATTRIBUTE_MAX, v));

/** Aplica modificadores: primeiro somas, depois multiplicadores. Só toca chaves que o conjunto base tem. */
export function applyModifiers(base: AttributeSet, mods: AttributeModifier[]): AttributeSet {
  const out = { ...base };
  for (const m of mods) if (m.add && m.attribute in out) out[m.attribute] += m.add;
  for (const m of mods) if (m.mul && m.attribute in out) out[m.attribute] *= m.mul;
  for (const k of Object.keys(out)) out[k] = clampAttr(Math.round(out[k]));
  return out;
}

export function upgradeModifiers(eq: Equipment, item: Pick<InventoryItem, 'upgrades'> | undefined): AttributeModifier[] {
  if (!item) return [];
  return Object.keys(eq.baseAttributes).map((k) => ({
    attribute: k,
    add: Math.min(item.upgrades[k] ?? 0, eq.maxUpgradeLevel) * eq.upgradeStep,
    source: `upgrade:${eq.id}:${k}`,
  }));
}

/** Habilidades passivas da brincadeira (Melhorias). Só valem para a própria brincadeira. */
export function skillModifiers(gameId: GameId, skills: Record<string, number> | undefined): AttributeModifier[] {
  const defs = SKILLS[gameId];
  if (!defs || !skills) return [];
  return defs.map((d) => ({
    attribute: d.attribute,
    add: Math.min(skills[d.key] ?? 0, d.maxLevel) * d.pointsPerLevel,
    source: `skill:${gameId}:${d.key}`,
  }));
}

/** Atributos finais de um equipamento considerando as melhorias do jogador. */
export function effectiveAttributes(eq: Equipment, item?: Pick<InventoryItem, 'upgrades'>, extra: AttributeModifier[] = []): AttributeSet {
  return applyModifiers(eq.baseAttributes, [...upgradeModifiers(eq, item), ...extra]);
}
