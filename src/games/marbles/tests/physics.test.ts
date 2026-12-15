import { describe, expect, it } from 'vitest';
import { PhysicsWorld } from '../physics/world';
import { DEFAULT_PHYSICS } from '../physics/config';
import { FIELD, insideTriangle, rackPositions, signedDistanceToTriangle, triangleVertices } from '../rules/field';
import { rollDistance } from '../gameplay/launch';

const mk = () => new PhysicsWorld({ ...DEFAULT_PHYSICS }, FIELD);

describe('física', () => {
  it('bolinha solta sempre para (atrito)', () => {
    const w = mk();
    const b = w.add({ id: 'a', kind: 'shooter', x: 30, y: 80, r: 1.75, m: 1, look: 'x' });
    b.vy = -60;
    const steps = w.runUntilRest();
    expect(w.isAtRest()).toBe(true);
    expect(steps).toBeLessThan(4000);
  });

  it('distância rolada bate com a fórmula da linha de mira (±5%)', () => {
    const w = mk();
    const b = w.add({ id: 'a', kind: 'shooter', x: 30, y: 100, r: 1.75, m: 1, look: 'x' });
    b.vy = -50;
    w.runUntilRest();
    const travelled = 100 - b.y;
    expect(Math.abs(travelled - rollDistance(50, w.cfg)) / travelled).toBeLessThan(0.05);
  });

  it('colisão frontal entre massas iguais transfere quase todo o movimento', () => {
    const w = mk();
    w.cfg.friction = 0;
    w.cfg.linearDamping = 0;
    const a = w.add({ id: 'a', kind: 'shooter', x: 30, y: 60, r: 1.5, m: 1, look: 'x' });
    const t = w.add({ id: 't', kind: 'target', x: 30, y: 50, r: 1.5, m: 1, look: 'x' });
    a.vy = -40;
    for (let i = 0; i < 60; i++) w.step();
    expect(Math.abs(t.vy)).toBeGreaterThan(Math.abs(a.vy) * 5);
    // Conservação de momento (sem atrito)
    expect(a.vy + t.vy).toBeCloseTo(-40, 3);
  });

  it('bolinha pesada mantém mais velocidade após o choque', () => {
    const run = (m: number) => {
      const w = mk();
      w.cfg.friction = 0;
      w.cfg.linearDamping = 0;
      const a = w.add({ id: 'a', kind: 'shooter', x: 30, y: 60, r: 1.5, m, look: 'x' });
      const t = w.add({ id: 't', kind: 'target', x: 30, y: 50, r: 1.5, m: 1, look: 'x' });
      a.vy = -40;
      for (let i = 0; i < 60; i++) w.step();
      return { shooter: -a.vy, target: -t.vy };
    };
    const glass = run(1);
    const steel = run(2.3);
    expect(steel.shooter).toBeGreaterThan(glass.shooter);
    expect(steel.target).toBeGreaterThan(glass.target);
  });

  it('não atravessa uma bolinha mesmo em velocidade altíssima', () => {
    const w = mk();
    const a = w.add({ id: 'a', kind: 'shooter', x: 30, y: 90, r: 1.5, m: 1, look: 'x' });
    const t = w.add({ id: 't', kind: 'target', x: 30, y: 70, r: 1.5, m: 1, look: 'x' });
    a.vy = -2000;
    w.step();
    w.step();
    expect(a.y).toBeGreaterThan(t.y);
  });

  it('resultado independe do tamanho do quadro (passo fixo, determinístico)', () => {
    const run = () => {
      const w = mk();
      const a = w.add({ id: 'a', kind: 'shooter', x: 28, y: 86, r: 1.75, m: 1, look: 'x' });
      rackPositions(9, FIELD.triangleCenter, 1.5).forEach((p, i) => w.add({ id: 't' + i, kind: 'target', ...p, r: 1.5, m: 1, look: 'x' }));
      a.vx = 3;
      a.vy = -80;
      w.runUntilRest();
      return w.bodies.map((b) => [b.x.toFixed(6), b.y.toFixed(6)].join(',')).join('|');
    };
    expect(run()).toBe(run());
  });

  it('meio-fio ricocheteia e saída lateral marca bolinha fora', () => {
    const w = mk();
    const a = w.add({ id: 'a', kind: 'shooter', x: 30, y: 10, r: 1.5, m: 1, look: 'x' });
    a.vy = -50;
    for (let i = 0; i < 40; i++) w.step();
    expect(a.vy).toBeGreaterThanOrEqual(0);
    expect(w.drainEvents().some((e) => e.type === 'wall')).toBe(true);
    const b = w.add({ id: 'b', kind: 'shooter', x: 2, y: 50, r: 1.5, m: 1, look: 'x' });
    b.vx = -60;
    w.runUntilRest();
    expect(b.active).toBe(false);
  });

  it('tempo máximo de jogada força a parada', () => {
    const w = mk();
    w.cfg.friction = 0.01;
    w.cfg.linearDamping = 0;
    w.cfg.maxShotTime = 1;
    const a = w.add({ id: 'a', kind: 'shooter', x: 30, y: 50, r: 1.5, m: 1, look: 'x' });
    a.vx = 5;
    w.beginShot();
    w.runUntilRest(1000);
    expect(w.isAtRest()).toBe(true);
  });
});

describe('triângulo', () => {
  const tri = triangleVertices(FIELD.triangleCenter, 28);
  it('centro está dentro, pontos distantes fora', () => {
    expect(insideTriangle(FIELD.triangleCenter, tri)).toBe(true);
    expect(insideTriangle({ x: 0, y: 0 }, tri)).toBe(false);
    expect(insideTriangle({ x: 30, y: 60 }, tri)).toBe(false);
    expect(signedDistanceToTriangle(FIELD.triangleCenter, tri)).toBeLessThan(0);
  });
  it('arranjo das bolinhas cabe dentro do triângulo, sem sobreposição', () => {
    for (const n of [3, 6, 9, 10, 12]) {
      const pts = rackPositions(n, FIELD.triangleCenter, 1.5);
      expect(pts).toHaveLength(n);
      for (const p of pts) expect(signedDistanceToTriangle(p, tri)).toBeLessThan(-1.5);
      for (let i = 0; i < pts.length; i++)
        for (let j = i + 1; j < pts.length; j++) expect(Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y)).toBeGreaterThan(3);
    }
  });
});
