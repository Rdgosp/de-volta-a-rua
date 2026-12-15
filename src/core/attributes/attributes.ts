import type { AttributeKey, AttributeModifier, AttributeSet, Equipment, InventoryItem } from '../contracts';

export const ATTRIBUTE_KEYS: AttributeKey[] = ['power', 'precision', 'control'];
export const ATTRIBUTE_LABELS: Record<AttributeKey, string> = {
  power: 'Potência',
  precision: 'Precisão',
  control: 'Controle',
};
export const ATTRIBUTE_HINTS: Record<AttributeKey, string> = {
  power: 'Força máxima do lançamento',
  precision: 'Linha de mira mais longa e mira mais estável',
  control: 'Força mais fácil de dosar e bolinha mais obediente',
};
export const ATTRIBUTE_MAX = 100;

export const clampAttr = (v: number) => Math.max(0, Math.min(ATTRIBUTE_MAX, v));

/** Aplica modificadores: primeiro somas, depois multiplicadores. */
export function applyModifiers(base: AttributeSet, mods: AttributeModifier[]): AttributeSet {
  const out = { ...base };
  for (const m of mods) if (m.add) out[m.attribute] += m.add;
  for (const m of mods) if (m.mul) out[m.attribute] *= m.mul;
  for (const k of ATTRIBUTE_KEYS) out[k] = clampAttr(Math.round(out[k]));
  return out;
}

export function upgradeModifiers(eq: Equipment, item: Pick<InventoryItem, 'upgrades'> | undefined): AttributeModifier[] {
  if (!item) return [];
  return ATTRIBUTE_KEYS.map((k) => ({
    attribute: k,
    add: Math.min(item.upgrades[k], eq.maxUpgradeLevel) * eq.upgradeStep,
    source: `upgrade:${eq.id}:${k}`,
  }));
}

/** Atributos finais de um equipamento considerando as melhorias do jogador. */
export function effectiveAttributes(eq: Equipment, item?: Pick<InventoryItem, 'upgrades'>, extra: AttributeModifier[] = []): AttributeSet {
  return applyModifiers(eq.baseAttributes, [...upgradeModifiers(eq, item), ...extra]);
}
