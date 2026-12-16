import { describe, expect, it } from 'vitest';
import { effectiveAttributes, skillModifiers } from '../../../core/attributes/attributes';
import { LeapfrogMatch, simulateJump } from '../gameplay/LeapfrogMatch';
import { buildCourse, IDEAL_THROTTLE, Jump, type JumperStats } from '../physics/jump';
import { CHALLENGES, starsFor } from '../rules/challenges';
import { LEAPFROG_RULESETS } from '../rules/rulesets';
import { getShoe, SHOE_CATALOG } from '../equipment/catalog';

const P = LEAPFROG_RULESETS[0].params;
const statsOf = (shoeId: string, skills?: Record<string, number>): JumperStats => {
  const eq = getShoe(shoeId);
  const a = effectiveAttributes(eq, undefined, skillModifiers('leapfrog', skills));
  return { runup: a.runup, impulse: a.impulse, airControl: a.airControl, balance: a.balance, speed: eq.traits.speed, spring: eq.traits.spring, grip: eq.traits.grip };
};
const starter = statsOf('shoe-canvas');
const maxed = statsOf('shoe-canvas', { runup: 5, impulse: 5, airControl: 5, balance: 5 });

describe('Pula-mula — dados', () => {
  it('tem pelo menos 10 desafios com ids únicos e 4 calçados (lona grátis)', () => {
    expect(CHALLENGES.length).toBeGreaterThanOrEqual(10);
    expect(new Set(CHALLENGES.map((c) => c.id)).size).toBe(CHALLENGES.length);
    expect(SHOE_CATALOG).toHaveLength(4);
    expect(SHOE_CATALOG[0]).toMatchObject({ id: 'shoe-canvas', free: true, price: 0 });
    for (const c of [1, 2, 3, 5, 10, 20]) expect(CHALLENGES.some((d) => d.people === c)).toBe(true);
  });
  it('estrelas: 0 se errou, 3 só sem encostar', () => {
    const d = CHALLENGES[0];
    expect(starsFor(d, false, 99, 0)).toBe(0);
    expect(starsFor(d, true, 99, 1)).toBe(2);
    expect(starsFor(d, true, 99, 0)).toBe(3);
    expect(starsFor(d, true, 10, 0)).toBe(1);
  });
});

describe('Pula-mula — física', () => {
  it('é determinística', () => {
    const run = () => simulateJump(new Jump(buildCourse(CHALLENGES[5]), starter, P.physics), 0.1);
    const a = run();
    const b = run();
    expect(a.s).toBe(b.s);
    expect(a.x).toBe(b.x);
    expect(a.phase).toBe(b.phase);
  });
  it('não pular = falha "no-jump", sem pulo automático (a ajuda não joga sozinha)', () => {
    const j = new Jump(buildCourse(CHALLENGES[0], 1), starter, P.physics, 1);
    j.start();
    for (let i = 0; i < 5000 && !j.done; i++) j.step();
    expect(j.phase).toBe('failed');
    expect(['no-jump', 'late']).toContain(j.fail);
  });
  it('toque cedo demais é ignorado', () => {
    const j = new Jump(buildCourse(CHALLENGES[0]), starter, P.physics);
    j.start();
    j.step();
    expect(j.tap()).toBe(false);
    expect(j.phase).toBe('run');
  });
  it('com o tênis inicial, pulo perfeito vence os desafios 1–10', () => {
    for (const c of CHALLENGES.filter((d) => !d.advanced)) {
      const j = simulateJump(new Jump(buildCourse(c), starter, P.physics), 0);
      expect(j.phase, `${c.id}: ${j.fail}`).toBe('landed');
      expect(starsFor(c, true, j.landing!.score, j.touches), c.id).toBeGreaterThanOrEqual(2);
    }
  });
  it('20 pessoas: impossível só com o inicial, possível com atributos avançados', () => {
    const c = CHALLENGES.find((d) => d.people === 20)!;
    expect(simulateJump(new Jump(buildCourse(c), starter, P.physics), 0).phase).toBe('failed');
    const j = simulateJump(new Jump(buildCourse(c), maxed, P.physics), 0);
    expect(j.phase, String(j.fail)).toBe('landed');
  });
  it('pulo ruim (muito cedo) perde distância e pontos', () => {
    const c = CHALLENGES[3];
    const good = simulateJump(new Jump(buildCourse(c), starter, P.physics), 0);
    const bad = simulateJump(new Jump(buildCourse(c), starter, P.physics), 1.2);
    expect(bad.quality).toBeLessThan(good.quality);
    expect(bad.phase === 'failed' || bad.landing!.score < good.landing!.score).toBe(true);
  });
  it('vento lateral sem correção tira do quadrado; com correção acerta', () => {
    const c = CHALLENGES.find((d) => d.wind)!;
    expect(simulateJump(new Jump(buildCourse(c), starter, P.physics), 0, false).fail).toBe('side');
    expect(simulateJump(new Jump(buildCourse(c), starter, P.physics), 0, true).phase).toBe('landed');
  });
});

describe('Pula-mula — partida', () => {
  const base = { human: starter, bot: statsOf('shoe-runner'), difficulty: 'normal' as const, assist: 0, seed: 42 };
  it('duelo alterna as vezes e termina após todas as rodadas', () => {
    const m = new LeapfrogMatch(P, { ...base, variant: 'duel' });
    const order: string[] = [];
    let cur;
    while ((cur = m.next())) {
      order.push(cur.who);
      cur.jump.start();
      for (let i = 0; i < 20000 && !cur.jump.done; i++) {
        if (cur.brain) cur.brain.control(1 / 120);
        else if (cur.jump.phase === 'run' && cur.jump.toMark <= 0) cur.jump.tap();
        cur.jump.step();
      }
      m.commit();
    }
    expect(order.slice(0, 4)).toEqual(['human', 'bot', 'bot', 'human']);
    expect(m.attempts).toHaveLength(P.duelRows.length * 2);
    expect(m.attempts.filter((a) => a.who === 'bot' && a.success).length).toBeGreaterThan(0);
    expect(['win', 'loss', 'draw']).toContain(m.outcome().outcome);
  });
  it('distância: a fila cresce até o primeiro erro', () => {
    const m = new LeapfrogMatch(P, { ...base, variant: 'distance' });
    let cur;
    let n = 0;
    while ((cur = m.next()) && n++ < 60) {
      simulateJump(cur.jump, 0);
      m.commit();
    }
    expect(m.over).toBe(true);
    expect(m.maxPeople()).toBeGreaterThanOrEqual(P.distance.start);
    expect(m.attempts[m.attempts.length - 1].success).toBe(false);
  });
  it('desafio: para nas 3 estrelas ou depois das tentativas', () => {
    const m = new LeapfrogMatch(P, { ...base, variant: 'challenge', challengeId: 'lf-01' });
    const cur = m.next()!;
    simulateJump(cur.jump, 0);
    m.commit();
    expect(m.best()!.stars).toBe(3);
    expect(m.next()).toBeNull();
  });
});

describe('Pula-mula v0.4 — força da corrida (joystick)', () => {
  const P0 = LEAPFROG_RULESETS[0].params;
  const make = (throttle: number | undefined) => {
    const j = new Jump(buildCourse(CHALLENGES[0]), starter, P0.physics);
    j.throttle = throttle;
    return simulateJump(j, 0);
  };
  it('força ¾ = mesmo pulo do passo automático', () => {
    const auto = make(undefined);
    const ideal = make(IDEAL_THROTTLE);
    expect(ideal.phase).toBe('landed');
    expect(Math.abs(ideal.landing!.s - auto.landing!.s)).toBeLessThan(0.15);
  });
  it('mais força pula mais longe; pouca força fica curto', () => {
    const fraco = make(0.2);
    const forte = make(1);
    const ideal = make(IDEAL_THROTTLE);
    const dist = (j: Jump) => j.landing?.length ?? j.s - j.takeoffS;
    expect(dist(forte)).toBeGreaterThan(dist(ideal));
    expect(dist(fraco)).toBeLessThan(dist(ideal));
  });
});
