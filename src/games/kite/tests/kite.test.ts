import { describe, expect, it } from 'vitest';
import { NANDO, NandoBrain } from '../ai/nando';
import { getKite, KITE_CATALOG } from '../equipment/catalog';
import { CUT_FALL_SECONDS, KiteMatch, lineGap, skySnapshot } from '../gameplay/KiteMatch';
import { createKiteState, DT, lineAmounts, stepKite, type KiteTraits } from '../physics/kitePhysics';
import { KITE_RULESETS } from '../rules/rulesets';
import type { Difficulty } from '../../../core/contracts';

const rules = KITE_RULESETS[0].params;
const traits = (id: string) => getKite(id).traits as unknown as KiteTraits;
const pilot = (id: string) => getKite(id).baseAttributes as unknown as { control: number; stability: number; lineHandling: number };

function duel(seed: number, diff: Difficulty, playerBrain: 'nando-normal' | 'idle' | 'holder', kite = 'kite-traditional') {
  const m = new KiteMatch({
    rules,
    seed,
    training: false,
    player: { name: 'Você', traits: traits(kite), pilot: pilot(kite), assist: 0.5 },
    opponent: { name: 'Nando', traits: traits('kite-traditional'), pilot: pilot('kite-traditional') },
  });
  const nando = new NandoBrain(NANDO[diff], seed);
  const mirror = new NandoBrain(NANDO.normal, seed + 7);
  let guard = 0;
  while (!m.ended && guard++ < 200 * 120) {
    m.opponent!.input = nando.decide(skySnapshot(m, m.opponent!), DT);
    if (playerBrain === 'nando-normal') m.player.input = mirror.decide(skySnapshot(m, m.player), DT);
    else if (playerBrain === 'holder') m.player.input = { x: 0, y: 1, pull: m.player.kite.el < 0.9 };
    else m.player.input = { x: 0, y: 0, pull: false };
    m.step();
  }
  return m;
}

describe('pipa — física', () => {
  it('é determinística pela semente', () => {
    const a = duel(42, 'normal', 'nando-normal');
    const b = duel(42, 'normal', 'nando-normal');
    expect(a.player.kite).toEqual(b.player.kite);
    expect(a.score(a.player)).toBe(b.score(b.player));
  });

  it('lançamento assistido sobe a pipa segurando o botão', () => {
    const s = createKiteState(22);
    const env = { p: rules.physics, traits: traits('kite-traditional'), pilot: pilot('kite-traditional'), wind: 7, gust: 0, assist: 0.5 };
    for (let i = 0; i < 120 * 4; i++) stepKite(s, { x: 0, y: 1, pull: true }, env);
    expect(s.phase).toBe('flying');
    expect(s.el).toBeGreaterThan(0.4);
  });

  it('soltar a linha deixa a pipa mais longe e mais baixa que puxar', () => {
    const env = { p: rules.physics, traits: traits('kite-traditional'), pilot: pilot('kite-traditional'), wind: 7, gust: 0, assist: 0 };
    const pull = createKiteState(22);
    const out = createKiteState(22);
    for (const s of [pull, out]) {
      s.phase = 'flying';
      s.el = 0.7;
    }
    for (let i = 0; i < 120 * 3; i++) {
      stepKite(pull, { x: 0, y: 1, pull: true }, env);
      stepKite(out, { x: 0, y: 0, pull: false }, env);
    }
    expect(out.line).toBeGreaterThan(pull.line);
    expect(out.el).toBeLessThan(pull.el);
  });

  it('comando para a direita leva a pipa para a direita', () => {
    const env = { p: rules.physics, traits: traits('kite-traditional'), pilot: pilot('kite-traditional'), wind: 7, gust: 0, assist: 0 };
    const s = createKiteState(30);
    s.phase = 'flying';
    s.el = 0.7;
    for (let i = 0; i < 120 * 1.5; i++) stepKite(s, { x: 1, y: 0.3, pull: true }, env);
    expect(s.az).toBeGreaterThan(0.2);
  });

  it('a Raia vira mais rápido que a reforçada', () => {
    const turn = (id: string) => {
      const env = { p: rules.physics, traits: traits(id), pilot: pilot(id), wind: 7, gust: 0, assist: 0 };
      const s = createKiteState(30);
      s.phase = 'flying';
      s.el = 0.7;
      for (let i = 0; i < 30; i++) stepKite(s, { x: 1, y: 0, pull: true }, env);
      return s.heading;
    };
    expect(turn('kite-raia')).toBeGreaterThan(turn('kite-reinforced'));
  });

  it('tem 5 pipas, a tradicional é grátis', () => {
    expect(KITE_CATALOG).toHaveLength(5);
    expect(getKite('kite-traditional').free).toBe(true);
  });
});

describe('pipa — duelo', () => {
  it('o duelo termina em até 90 s', () => {
    const m = duel(3, 'normal', 'nando-normal');
    expect(m.ended).not.toBeNull();
    expect(m.time).toBeLessThanOrEqual(90 + 1e-6);
  });

  it('jogador parado perde para o Nando difícil', () => {
    let losses = 0;
    for (let s = 1; s <= 6; s++) if (duel(s, 'hard', 'idle').outcome().winner === 'p2') losses++;
    expect(losses).toBeGreaterThanOrEqual(5);
  });

  it('com a pipa tradicional dá para vencer o Nando fácil (jogando como o Nando normal)', () => {
    let wins = 0;
    for (let s = 1; s <= 10; s++) if (duel(s, 'easy', 'nando-normal').outcome().winner === 'p1') wins++;
    expect(wins).toBeGreaterThanOrEqual(5);
  });

  it('acontecem encontros num duelo jogado', () => {
    let total = 0;
    for (let s = 1; s <= 5; s++) total += duel(s, 'normal', 'nando-normal').clashes.length;
    expect(total).toBeGreaterThan(3);
  });

  it('a IA não muta o mundo ao decidir', () => {
    const m = duel(5, 'normal', 'idle');
    const snap = skySnapshot(m, m.opponent!);
    const copy = JSON.stringify(m.flyers);
    new NandoBrain(NANDO.hard, 1).decide(snap, DT);
    expect(JSON.stringify(m.flyers)).toBe(copy);
  });
});

describe('pipa v0.4 — linhas, joystick e linha arrebentada', () => {
  it('lineGap: linhas que se cruzam no ar têm distância ~0; paralelas ficam longe', () => {
    const a = lineGap({ x: 0, y: 3, z: 0 }, { x: 10, y: 20, z: -30 }, { x: 9, y: 3, z: 0 }, { x: -1, y: 20, z: -30 });
    expect(a.dist).toBeLessThan(0.01);
    expect(a.at.x).toBeCloseTo(4.5, 3);
    const b = lineGap({ x: 0, y: 3, z: 0 }, { x: 0, y: 20, z: -30 }, { x: 9, y: 3, z: 0 }, { x: 9, y: 20, z: -30 });
    expect(b.dist).toBeCloseTo(9, 3);
  });

  it('joystick da LINHA é proporcional: centro segura, baixo puxa, cima solta', () => {
    expect(lineAmounts({ x: 0, y: 0, pull: false, line: 0 })).toEqual({ pull: 0, give: 0 });
    expect(lineAmounts({ x: 0, y: 0, pull: true, line: -0.5 }).pull).toBeCloseTo(0.5);
    expect(lineAmounts({ x: 0, y: 0, pull: false, line: 1 }).give).toBe(1);
    // modo antigo (botão) continua igual
    expect(lineAmounts({ x: 0, y: 0, pull: true })).toEqual({ pull: 1, give: 0 });
    const run = (line: number) => {
      const s = createKiteState(20);
      s.phase = 'flying';
      s.el = 0.8;
      for (let i = 0; i < 240; i++) stepKite(s, { x: 0, y: 0, pull: line < -0.15, line }, { p: rules.physics, traits: traits('kite-traditional'), pilot: pilot('kite-traditional'), wind: rules.physics.wind, gust: 0, assist: 0 }, DT);
      return s.line;
    };
    expect(run(1)).toBeGreaterThan(run(0));
    expect(run(0)).toBeGreaterThan(run(-1));
  });

  it('sem firmeza a linha arrebenta: a pipa cai por alguns segundos antes do fim', () => {
    const m = new KiteMatch({
      rules,
      seed: 9,
      training: false,
      player: { name: 'Você', traits: traits('kite-traditional'), pilot: pilot('kite-traditional'), assist: 0.5 },
      opponent: { name: 'Nando', traits: traits('kite-traditional'), pilot: pilot('kite-traditional') },
    });
    for (let i = 0; i < 120 * 8; i++) {
      for (const f of m.flyers) f.input = { x: 0, y: 1, pull: f.kite.el < 0.9 };
      m.step();
    }
    const h0 = m.height(m.opponent!);
    m.opponent!.firmness = 0;
    m.step();
    expect(m.opponent!.kite.phase).toBe('cut');
    expect(m.drainEvents().some((e) => e.type === 'cut' && e.who === 'p2')).toBe(true);
    expect(m.ended).toBeNull();
    let t = 0;
    while (!m.ended && t < 10) {
      m.step();
      t += DT;
    }
    expect(t).toBeGreaterThanOrEqual(CUT_FALL_SECONDS - 0.05);
    expect(m.ended).toBe('firmness');
    expect(m.position(m.opponent!).y).toBeLessThan(h0 + m.opponent!.anchor.y);
    expect(m.opponent!.cut!.breakAt.y).toBeLessThan(12);
    expect(m.outcome().winner).toBe('p1');
  });
});
