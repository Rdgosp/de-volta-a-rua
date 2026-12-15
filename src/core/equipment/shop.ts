import type { AttributeKey, Equipment, InventoryItem, PlayerProfile } from '../contracts';
import { ECONOMY } from '../../config/economy';

export type ShopError =
  | 'unknown-item'
  | 'already-owned'
  | 'not-owned'
  | 'insufficient-funds'
  | 'level-locked'
  | 'max-level'
  | 'invalid-attribute';

export type ShopOutcome = { ok: true } | { ok: false; error: ShopError };

export const SHOP_ERROR_TEXT: Record<ShopError, string> = {
  'unknown-item': 'Item desconhecido.',
  'already-owned': 'Você já tem essa bolinha.',
  'not-owned': 'Você ainda não tem essa bolinha.',
  'insufficient-funds': 'Tostões insuficientes.',
  'level-locked': 'Nível insuficiente para desbloquear.',
  'max-level': 'Já está no nível máximo.',
  'invalid-attribute': 'Atributo inválido.',
};

export const findOwned = (p: PlayerProfile, id: string): InventoryItem | undefined => p.inventory.find((i) => i.itemId === id);

export function upgradeCost(eq: Equipment, currentLevel: number): number | null {
  if (currentLevel >= eq.maxUpgradeLevel) return null;
  const base = ECONOMY.upgradeCosts[Math.min(currentLevel, ECONOMY.upgradeCosts.length - 1)];
  return Math.round((base * (ECONOMY.upgradeRarityMul[eq.rarity] ?? 1)) / 5) * 5;
}

export function canBuy(p: PlayerProfile, eq: Equipment | undefined): ShopOutcome {
  if (!eq) return { ok: false, error: 'unknown-item' };
  if (findOwned(p, eq.id)) return { ok: false, error: 'already-owned' };
  if (p.level < eq.unlock.minLevel) return { ok: false, error: 'level-locked' };
  if (p.coins < eq.price) return { ok: false, error: 'insufficient-funds' };
  return { ok: true };
}

/** Mutações puras sobre um rascunho de perfil (usar dentro de SaveManager.update). */
export function buy(p: PlayerProfile, eq: Equipment | undefined, now = Date.now()): ShopOutcome {
  const c = canBuy(p, eq);
  if (!c.ok || !eq) return c;
  p.coins -= eq.price;
  p.inventory.push({ itemId: eq.id, acquiredAt: now, upgrades: { power: 0, precision: 0, control: 0 } });
  return { ok: true };
}

export function equip(p: PlayerProfile, eq: Equipment | undefined): ShopOutcome {
  if (!eq) return { ok: false, error: 'unknown-item' };
  if (!findOwned(p, eq.id)) return { ok: false, error: 'not-owned' };
  p.equipped[eq.gameId] = eq.id;
  return { ok: true };
}

export function canUpgrade(p: PlayerProfile, eq: Equipment | undefined, attr: AttributeKey): ShopOutcome & { cost?: number } {
  if (!eq) return { ok: false, error: 'unknown-item' };
  if (!['power', 'precision', 'control'].includes(attr)) return { ok: false, error: 'invalid-attribute' };
  const item = findOwned(p, eq.id);
  if (!item) return { ok: false, error: 'not-owned' };
  const cost = upgradeCost(eq, item.upgrades[attr]);
  if (cost === null) return { ok: false, error: 'max-level' };
  if (p.coins < cost) return { ok: false, error: 'insufficient-funds', cost };
  return { ok: true, cost };
}

export function upgrade(p: PlayerProfile, eq: Equipment | undefined, attr: AttributeKey): ShopOutcome {
  const c = canUpgrade(p, eq, attr);
  if (!c.ok) return c;
  const item = findOwned(p, eq!.id)!;
  p.coins -= c.cost!;
  item.upgrades[attr] += 1;
  return { ok: true };
}
