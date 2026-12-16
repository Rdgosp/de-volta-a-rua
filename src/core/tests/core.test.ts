import { describe, expect, it } from 'vitest';
import type { MatchResult } from '../contracts';
import { ECONOMY, xpToNextLevel } from '../../config/economy';
import { SaveManager, SAVE_KEY, BACKUP_KEY } from '../storage/SaveManager';
import { MemoryStorageAdapter } from '../storage/LocalStorageAdapter';
import { createDefaultProfile, migrate, SAVE_VERSION } from '../storage/saveSchema';
import { claimReward, computeReward } from '../rewards/rewards';
import { addXp } from '../progression/progression';
import { buy, canBuy, equip, upgrade, upgradeCost } from '../equipment/shop';
import { effectiveAttributes } from '../attributes/attributes';
import { getMarble, MARBLE_CATALOG } from '../../games/marbles/equipment/catalog';
import { customRuleset, RULESETS } from '../../games/marbles/rules/rulesets';

const result = (outcome: MatchResult['outcome'], points = 3, matchId = 'm-1'): MatchResult => ({
  matchId,
  gameId: 'marbles',
  mode: 'single',
  rulesetId: 'triangulo-arcade-v1',
  rulesetVersion: 1,
  outcome,
  scores: { human: points, bot: 2 },
  durationMs: 90_000,
  stats: {},
  tiebreak: false,
  finishedAt: 1,
});

describe('economia e recompensas', () => {
  it('perfil novo começa com 250 Tostões e a bolinha comum equipada', () => {
    const p = createDefaultProfile();
    expect(p.coins).toBe(ECONOMY.startingCoins);
    expect(p.coins).toBe(250);
    expect(p.equipped.marbles).toBe('marble-common');
    expect(p.inventory.map((i) => i.itemId)).toEqual(['marble-common', 'kite-traditional', 'shoe-canvas']);
  });

  it('vitória 50, derrota 15, empate 25 (sem pontos)', () => {
    expect(computeReward(result('win', 0), 'human').coins).toBe(50);
    expect(computeReward(result('loss', 0), 'human').coins).toBe(15);
    expect(computeReward(result('draw', 0), 'human').coins).toBe(25);
  });

  it('a mesma partida nunca paga duas vezes (idempotente por matchId)', () => {
    const p = createDefaultProfile();
    const r = result('win', 4, 'm-x');
    const a = claimReward(p, r, 'human');
    const coinsAfter = p.coins;
    const b = claimReward(p, r, 'human');
    expect(a.granted).toBe(true);
    expect(b.granted).toBe(false);
    expect(p.coins).toBe(coinsAfter);
    expect(p.progression.marbles.matches).toBe(1);
  });

  it('recompensa sobrevive a recarregar a página e não duplica', () => {
    const store = new MemoryStorageAdapter();
    const s1 = new SaveManager(store);
    s1.update((p) => claimReward(p, result('win', 2, 'm-reload'), 'human'));
    const coins = s1.profile.coins;
    const s2 = new SaveManager(store); // "recarregou"
    expect(s2.profile.coins).toBe(coins);
    let granted = true;
    s2.update((p) => (granted = claimReward(p, result('win', 2, 'm-reload'), 'human').granted));
    expect(granted).toBe(false);
    expect(s2.profile.coins).toBe(coins);
  });

  it('XP sobe de nível e guarda a sobra', () => {
    const p = createDefaultProfile();
    const ups = addXp(p, xpToNextLevel(1) + 10);
    expect(ups).toEqual([2]);
    expect(p.level).toBe(2);
    expect(p.xp).toBe(10);
  });

  it('sequência de vitórias zera ao perder', () => {
    const p = createDefaultProfile();
    claimReward(p, result('win', 1, 'a'), 'human');
    claimReward(p, result('win', 1, 'b'), 'human');
    claimReward(p, result('loss', 1, 'c'), 'human');
    expect(p.progression.marbles.bestWinStreak).toBe(2);
    expect(p.progression.marbles.currentWinStreak).toBe(0);
    expect(p.progression.marbles.losses).toBe(1);
  });

  it('Passe da Rua está desativado: sem bônus pago', () => {
    const r = computeReward(result('win', 3), 'human', { premiumPass: true });
    expect(r.reasons.some((x) => x.label === 'Passe da Rua')).toBe(false);
  });
});

describe('loja e equipamentos', () => {
  it('catálogo tem 5 bolinhas com atributos, preço e raridade', () => {
    expect(MARBLE_CATALOG).toHaveLength(5);
    for (const m of MARBLE_CATALOG) {
      expect(m.baseAttributes.power).toBeGreaterThan(0);
      expect(m.baseAttributes.precision).toBeGreaterThan(0);
      expect(m.baseAttributes.control).toBeGreaterThan(0);
      expect(m.price).toBeGreaterThanOrEqual(0);
      expect(m.rarity).toBeTruthy();
    }
  });

  it('comprar desconta, impede compra repetida e saldo negativo', () => {
    const p = createDefaultProfile();
    const cat = getMarble('marble-cateye')!;
    expect(buy(p, cat)).toEqual({ ok: true });
    expect(p.coins).toBe(250 - cat.price);
    expect(buy(p, cat)).toEqual({ ok: false, error: 'already-owned' });
    const steel = getMarble('marble-steel')!;
    p.level = 99;
    p.coins = steel.price - 1;
    expect(canBuy(p, steel)).toEqual({ ok: false, error: 'insufficient-funds' });
    expect(p.coins).toBeGreaterThanOrEqual(0);
  });

  it('respeita o nível mínimo de desbloqueio', () => {
    const p = createDefaultProfile();
    p.coins = 99_999;
    const locked = MARBLE_CATALOG.find((m) => m.unlock.minLevel > 1)!;
    expect(canBuy(p, locked)).toEqual({ ok: false, error: 'level-locked' });
  });

  it('só equipa o que tem', () => {
    const p = createDefaultProfile();
    expect(equip(p, getMarble('marble-steel'))).toEqual({ ok: false, error: 'not-owned' });
    expect(equip(p, getMarble('marble-common'))).toEqual({ ok: true });
  });

  it('melhoria aumenta atributo, cobra e para no máximo', () => {
    const p = createDefaultProfile();
    p.coins = 99_999;
    const eq = getMarble('marble-common')!;
    const before = effectiveAttributes(eq, p.inventory[0]).power;
    for (let i = 0; i < eq.maxUpgradeLevel; i++) expect(upgrade(p, eq, 'power').ok).toBe(true);
    expect(upgrade(p, eq, 'power')).toEqual({ ok: false, error: 'max-level' });
    expect(effectiveAttributes(eq, p.inventory[0]).power).toBeGreaterThan(before);
    expect(upgradeCost(eq, eq.maxUpgradeLevel)).toBeNull();
  });
});

describe('salvamento', () => {
  it('migra save v1 (tostoes) para a versão atual', () => {
    const v1 = { saveVersion: 1, profile: { ...createDefaultProfile(), tostoes: 777, coins: undefined, claimedMatchIds: undefined } };
    const out = migrate(JSON.parse(JSON.stringify(v1)));
    expect(out.saveVersion).toBe(SAVE_VERSION);
    expect(out.profile.coins).toBe(777);
    expect(Array.isArray(out.profile.claimedMatchIds)).toBe(true);
  });

  it('recusa save de versão futura sem apagá-lo', () => {
    const store = new MemoryStorageAdapter();
    const future = JSON.stringify({ saveVersion: 999, profile: {} });
    store.write(SAVE_KEY, future);
    const s = new SaveManager(store);
    expect(store.read('dvr.save.corrupt')).toBe(future);
    expect(s.lastReport.warning).toBeTruthy();
  });

  it('versão de teste copia o progresso da estável sem nunca escrever nele', () => {
    const store = new MemoryStorageAdapter();
    const stable = new SaveManager(store);
    stable.update((p) => (p.coins = 999));
    const stableText = store.read(SAVE_KEY);
    // simula a experimental: chave própria vazia, importando da chave da estável
    const own = new MemoryStorageAdapter();
    own.write('estavel', stableText!);
    const x = new SaveManager(own, undefined, 'estavel');
    expect(x.lastReport.source).toBe('imported');
    expect(x.profile.coins).toBe(999);
    x.update((p) => (p.coins = 5));
    expect(own.read('estavel')).toBe(stableText);
    expect(new SaveManager(own, undefined, 'estavel').lastReport.source).toBe('save');
  });

  it('save corrompido cai para a cópia de segurança', () => {
    const store = new MemoryStorageAdapter();
    const s = new SaveManager(store);
    s.update((p) => (p.coins = 1234));
    s.update((p) => (p.coins = 1500));
    store.write(SAVE_KEY, '{quebrado');
    const s2 = new SaveManager(store);
    expect(s2.lastReport.source).toBe('backup');
    expect(s2.profile.coins).toBe(1234);
    expect(store.read(BACKUP_KEY)).toBeTruthy();
  });

  it('exporta e importa o progresso', () => {
    const a = new SaveManager(new MemoryStorageAdapter());
    a.update((p) => (p.coins = 4321));
    const text = a.exportBackup();
    const b = new SaveManager(new MemoryStorageAdapter());
    b.importBackup(text);
    expect(b.profile.coins).toBe(4321);
  });

  it('corrige campos inválidos sem perder o progresso válido', () => {
    const p: any = createDefaultProfile();
    p.coins = 900;
    p.level = 'abc';
    p.inventory.push({ itemId: 'marble-common' }); // duplicado
    p.equipped.marbles = 'marble-que-nao-tenho';
    const out = migrate({ saveVersion: SAVE_VERSION, profile: p }).profile;
    expect(out.coins).toBe(900);
    expect(typeof out.level).toBe('number');
    expect(out.inventory.filter((i) => i.itemId === 'marble-common')).toHaveLength(1);
    expect(out.equipped.marbles).toBe('marble-common');
  });
});

describe('regras configuráveis', () => {
  it('existe ao menos uma variação além da oficial', () => {
    expect(RULESETS.length).toBeGreaterThanOrEqual(2);
    expect(RULESETS.some((r) => r.category !== 'official')).toBe(true);
    expect(RULESETS[0].params.targetCount).toBe(9);
    expect(RULESETS[0].params.matchSeconds).toBe(120);
  });

  it('regras da turma ficam dentro de limites seguros', () => {
    const r = customRuleset({ targetCount: 500, matchSeconds: 1, maxShotsPerTurn: 0 });
    expect(r.params.targetCount).toBe(15);
    expect(r.params.matchSeconds).toBe(20);
    expect(r.params.maxShotsPerTurn).toBe(1);
    expect(r.category).toBe('custom');
  });
});
