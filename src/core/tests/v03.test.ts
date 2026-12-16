import { describe, expect, it } from 'vitest';
import type { MatchResult } from '../contracts';
import { createDefaultProfile, migrate, SAVE_VERSION } from '../storage/saveSchema';
import { claimReward } from '../rewards/rewards';
import { buy, equip, upgradeSkill } from '../equipment/shop';
import { getEquipment } from '../../games/registry/registry';
import { GAMES } from '../../games/registry/registry';

const result = (over: Partial<MatchResult>): MatchResult => ({
  matchId: 'm-' + Math.random().toString(36).slice(2),
  gameId: 'kite',
  mode: 'single',
  rulesetId: 'x',
  rulesetVersion: 1,
  durationMs: 60_000,
  finishedAt: Date.now(),
  outcome: 'win',
  scores: { me: 80 },
  stats: {},
  tiebreak: false,
  rewardPoints: 8,
  ...over,
});

describe('v0.3 — save, economia e isolamento', () => {
  it('migra save v2 (só bolinha) para v3 sem perder moedas, inventário nem melhorias', () => {
    const base = createDefaultProfile();
    const v2 = {
      saveVersion: 2,
      profile: {
        ...base,
        coins: 1234,
        level: 7,
        inventory: [...base.inventory, { itemId: 'olho-de-gato', acquiredAt: 1, upgrades: { power: 2 } }],
        equipped: { marbles: 'olho-de-gato' },
        skills: undefined,
        records: undefined,
        challengeStars: undefined,
      },
    };
    const out = migrate(JSON.parse(JSON.stringify(v2)));
    expect(out.saveVersion).toBe(SAVE_VERSION);
    expect(out.profile.coins).toBe(1234);
    expect(out.profile.level).toBe(7);
    expect(out.profile.equipped.marbles).toBe('olho-de-gato');
    expect(out.profile.inventory.find((i) => i.itemId === 'olho-de-gato')?.upgrades.power).toBe(2);
    // ganha os itens iniciais das brincadeiras novas, sem cobrar
    expect(out.profile.equipped.kite).toBeTruthy();
    expect(out.profile.equipped.leapfrog).toBeTruthy();
    expect(out.profile.skills).toEqual({});
    expect(out.profile.challengeStars).toEqual({});
  });

  it('treino da pipa não paga Tostões, por mais que se repita', () => {
    const p = createDefaultProfile();
    const before = p.coins;
    for (let i = 0; i < 50; i++) claimReward(p, result({ variant: 'training', gameId: 'kite' }), 'me');
    expect(p.coins).toBe(before);
  });

  it('desafio da pula-mula só paga estrelas novas; repetir a mesma partida não paga de novo', () => {
    const p = createDefaultProfile();
    const r = result({ gameId: 'leapfrog', variant: 'challenge', stars: { challengeId: 'lf-01', stars: 2 }, rewardPoints: 7 });
    const a = claimReward(p, r, 'me');
    const b = claimReward(p, r, 'me');
    expect(a.granted).toBe(true);
    expect(b.granted).toBe(false);
    const coinsAfterFirst = p.coins;
    const again = claimReward(p, { ...r, matchId: 'outra' }, 'me');
    expect(again.granted).toBe(true);
    // segunda vez com as mesmas 2 estrelas: paga menos (sem bônus de estrela nova)
    expect(p.coins - coinsAfterFirst).toBeLessThan(a.granted ? a.reward.coins : 0);
    expect(p.challengeStars.lf01 ?? p.challengeStars['lf-01']).toBe(2);
    // win (50) + 7 pontos × 2, × 0,4 do desafio × 0,25 de repetição = 5 + 1 (arredondado)
    expect(p.coins - coinsAfterFirst).toBe(Math.round(50 * 0.4 * 0.25) + Math.round(7 * 2 * 0.4 * 0.25));
    // repetir e ganhar a 3ª estrela volta a pagar normal + a estrela nova
    const c0 = p.coins;
    claimReward(p, { ...r, matchId: 'terceira', stars: { challengeId: 'lf-01', stars: 3 } }, 'me');
    expect(p.coins - c0).toBe(Math.round(50 * 0.4) + Math.round(7 * 2 * 0.4) + 20);
  });

  it('comprar um calçado ou uma habilidade não mexe nas outras brincadeiras', () => {
    const p = createDefaultProfile();
    p.coins = 5000;
    p.level = 30;
    const snapshot = JSON.stringify({ eq: p.equipped.marbles, kite: p.equipped.kite, skills: p.skills.kite ?? {} });
    const shoe = getEquipment('leapfrog', 'shoe-runner');
    expect(buy(p, shoe).ok).toBe(true);
    expect(equip(p, shoe).ok).toBe(true);
    expect(upgradeSkill(p, 'leapfrog', 'runup').ok).toBe(true);
    expect(p.equipped.leapfrog).toBe('shoe-runner');
    expect(p.skills.leapfrog.runup).toBe(1);
    expect(JSON.stringify({ eq: p.equipped.marbles, kite: p.equipped.kite, skills: p.skills.kite ?? {} })).toBe(snapshot);
  });

  it('as três brincadeiras estão disponíveis e carregam a sessão só quando pedida', () => {
    const avail = GAMES.filter((g) => g.status === 'available').map((g) => g.id);
    expect(avail).toEqual(['marbles', 'kite', 'leapfrog']);
    for (const g of GAMES.filter((x) => x.status === 'available')) expect(typeof g.createSession).toBe('function');
  });
});
