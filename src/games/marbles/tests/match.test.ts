import { describe, expect, it } from 'vitest';
import { MatchController, type MatchEvent } from '../gameplay/MatchController';
import { planShot } from '../ai/bot';
import { rng } from '../gameplay/launch';
import { makeConfig } from './helpers';
import { FIELD } from '../rules/field';

const noJitter = () => 0.5; // gera desvio zero em applyHandling

function playOut(m: MatchController, seed = 1, maxShots = 400) {
  const r = rng(seed);
  let shots = 0;
  while (m.phase !== 'finished' && shots < maxShots) {
    const plan = planShot(m, 'normal', r);
    if (plan.placeX !== null) m.moveOnLine(plan.placeX);
    expect(m.shoot(m.current.id, plan.angle, plan.power, r)).toBe(true);
    m.fastForward();
    m.update(3); // passa o relógio
    shots++;
  }
  return shots;
}

describe('partida — Triângulo Arcade', () => {
  it('começa com o humano, 9 alvos e relógio cheio', () => {
    const m = new MatchController(makeConfig());
    expect(m.current.id).toBe('human');
    expect(m.remainingTargets).toHaveLength(9);
    expect(m.clock).toBe(120);
    expect(m.phase).toBe('aiming');
  });

  it('rejeita lançamento fora da vez, sem força mínima ou durante a resolução', () => {
    const m = new MatchController(makeConfig());
    expect(m.shoot('bot', -Math.PI / 2, 0.8)).toBe(false);
    expect(m.shoot('human', -Math.PI / 2, 0.01)).toBe(false);
    expect(m.shoot('human', -Math.PI / 2, 0.8, noJitter)).toBe(true);
    expect(m.shoot('human', -Math.PI / 2, 0.8, noJitter)).toBe(false);
  });

  it('tiro reto no bolo pontua e não pontua a mesma bolinha duas vezes', () => {
    const m = new MatchController(makeConfig());
    const events: MatchEvent[] = [];
    m.on((e) => events.push(e));
    m.shoot('human', -Math.PI / 2, 0.95, noJitter);
    m.fastForward();
    const scored = events.filter((e) => e.type === 'scored');
    const ids = scored.map((e) => (e as { targetId: string }).targetId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(m.scores.human).toBe(scored.length);
    expect(m.scores.human + m.remainingTargets.length).toBe(9);
  });

  it('errar passa a vez para o bot, que joga da linha', () => {
    const m = new MatchController(makeConfig());
    m.shoot('human', Math.PI, 0.3, noJitter); // para a esquerda, longe do triângulo
    m.fastForward();
    expect(m.current.id).toBe('bot');
    expect(m.shooter!.y).toBe(FIELD.lineY);
    expect(m.shooterOnLine).toBe(true);
  });

  it('acertar permite continuar de onde parou (até o limite)', () => {
    const m = new MatchController(makeConfig({ maxShotsPerTurn: 2 }));
    m.shoot('human', -Math.PI / 2, 0.9, noJitter);
    m.fastForward();
    if (m.scores.human > 0 && m.current.id === 'human') {
      expect(m.shooterOnLine).toBe(false);
      expect(m.moveOnLine(20)).toBe(false); // não pode reposicionar no meio da vez
    }
  });

  it('partida completa termina com resultado consistente (vários seeds)', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const m = new MatchController(makeConfig({}, seed));
      let finished: MatchEvent | undefined;
      m.on((e) => e.type === 'finished' && (finished = e));
      playOut(m, seed);
      expect(m.phase).toBe('finished');
      expect(finished).toBeDefined();
      const r = m.result!;
      const total = r.scores.human + r.scores.bot;
      expect(total).toBeLessThanOrEqual(9);
      if (r.scores.human > r.scores.bot) expect(r.outcome).toBe('win');
      if (r.scores.human < r.scores.bot) expect(r.outcome).toBe('loss');
      if (r.scores.human === r.scores.bot) expect(r.tiebreak).toBe(true);
    }
  });

  it('relógio zerado: termina a rodada com o mesmo número de vezes para os dois', () => {
    const m = new MatchController(makeConfig({ matchSeconds: 20 }));
    m.update(25); // relógio estoura antes do primeiro tiro (update limita dt, mas chama várias vezes)
    for (let i = 0; i < 300; i++) m.update(0.1);
    expect(m.lastRound).toBe(true);
    // humano erra
    m.shoot('human', Math.PI, 0.3, noJitter);
    m.fastForward();
    expect(m.phase).not.toBe('finished');
    expect(m.current.id).toBe('bot');
    m.shoot('bot', 0, 0.3, noJitter);
    m.fastForward();
    // 0 × 0 → desempate
    expect(m.tiebreak).toBe(true);
    expect(m.remainingTargets).toHaveLength(3);
  });

  it('desempate sem pontos termina em empate após as rodadas máximas', () => {
    const m = new MatchController(makeConfig({ matchSeconds: 20, tiebreakMaxRounds: 2 }));
    for (let i = 0; i < 300; i++) m.update(0.1);
    let guard = 0;
    while (m.phase !== 'finished' && guard++ < 20) {
      m.shoot(m.current.id, Math.PI, 0.3, noJitter);
      m.fastForward();
    }
    expect(m.result?.outcome).toBe('draw');
    expect(m.result?.tiebreak).toBe(true);
  });

  it('resultado irreversível encerra antecipadamente', () => {
    const m = new MatchController(makeConfig({ targetCount: 3 }));
    m.scores.human = 0;
    m.scores.bot = 0;
    // força: humano já tem 2 "conquistadas" e só resta 1 alvo → diferença 2 > 1
    const ts = m.remainingTargets;
    m.scoredIds.add(ts[0].id);
    m.scoredIds.add(ts[1].id);
    m.world.bodies = m.world.bodies.filter((b) => b.id !== ts[0].id && b.id !== ts[1].id);
    m.scores.human = 2;
    m.shoot('human', Math.PI, 0.3, noJitter);
    m.fastForward();
    expect(m.phase).toBe('finished');
    expect(m.result?.outcome).toBe('win');
  });

  it('snapshot/restore preserva a partida', () => {
    const m = new MatchController(makeConfig());
    m.shoot('human', -Math.PI / 2, 0.9, noJitter);
    m.fastForward();
    const snap = JSON.parse(JSON.stringify(m.snapshot()));
    const m2 = new MatchController(makeConfig());
    m2.restore(snap);
    expect(m2.scores).toEqual(m.scores);
    expect(m2.current.id).toBe(m.current.id);
    expect(m2.remainingTargets.length).toBe(m.remainingTargets.length);
  });
});

describe('bot Juninho', () => {
  it('sempre produz jogadas válidas', () => {
    for (const d of ['easy', 'normal', 'hard'] as const) {
      const m = new MatchController(makeConfig());
      m.shoot('human', Math.PI, 0.3, noJitter);
      m.fastForward();
      const plan = planShot(m, d, rng(3));
      expect(Number.isFinite(plan.angle)).toBe(true);
      expect(plan.power).toBeGreaterThan(m.profiles.bot.minPower);
      expect(plan.power).toBeLessThanOrEqual(1);
      if (plan.placeX !== null) expect(m.moveOnLine(plan.placeX)).toBe(true);
      expect(m.shoot('bot', plan.angle, plan.power)).toBe(true);
    }
  });

  it('não altera o mundo ao planejar (não trapaceia)', () => {
    const m = new MatchController(makeConfig());
    m.shoot('human', Math.PI, 0.3, noJitter);
    m.fastForward();
    const before = JSON.stringify(m.world.bodies);
    planShot(m, 'hard', rng(9));
    expect(JSON.stringify(m.world.bodies)).toBe(before);
  });

  it('difícil conquista mais bolinhas que o fácil, em média', () => {
    const avg = (d: 'easy' | 'hard') => {
      let total = 0;
      const N = 14;
      for (let s = 0; s < N; s++) {
        const m = new MatchController(makeConfig({}, 100 + s));
        m.shoot('human', Math.PI, 0.3, noJitter);
        m.fastForward();
        const r = rng(500 + s);
        const plan = planShot(m, d, r);
        if (plan.placeX !== null) m.moveOnLine(plan.placeX);
        m.shoot('bot', plan.angle, plan.power, r);
        m.fastForward();
        total += m.scores.bot;
      }
      return total / N;
    };
    const easy = avg('easy');
    const hard = avg('hard');
    expect(hard).toBeGreaterThan(easy);
  });
});
