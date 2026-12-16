import type { KiteRuleParams } from '../rules/rulesets';
import {
  createKiteState,
  DT,
  kiteHeight,
  kitePosition,
  kiteVelocityDir,
  stepKite,
  Wind,
  type KiteInput,
  type KitePilot,
  type KiteState,
  type KiteTraits,
  type Vec3,
} from '../physics/kitePhysics';

/**
 * Partida de pipa: Duelo Aéreo (contra o Nando) ou Treino Livre (sozinho, sem relógio).
 *
 * O "encontro" é inteiramente fictício e arcade: quando as pipas se aproximam, cada lado soma
 * vantagens visíveis (altura, ângulo de chegada, tensão, velocidade, tempo da puxada, equipamento).
 * Quem perde o encontro perde FIRMEZA (a pipa balança e se afasta). Sem firmeza, ela desce
 * girando devagar até o telhado — fim do duelo. Nada de cortar linha ou técnicas reais de disputa.
 */

export interface Flyer {
  id: 'p1' | 'p2';
  name: string;
  kite: KiteState;
  anchor: Vec3;
  traits: KiteTraits;
  pilot: KitePilot;
  assist: number;
  firmness: number;
  clashesWon: number;
  secondsAbove: number;
  input: KiteInput;
  /** Tempo restante de "balanço" após perder um encontro (só visual + comando reduzido). */
  shaken: number;
}

export interface ClashEvent {
  t: number;
  winner: 'p1' | 'p2';
  delta: number;
  /** Componentes da vantagem do vencedor (para o HUD explicar). */
  reasons: string[];
  at: Vec3;
}

export type KiteMatchEvent = { type: 'clash'; clash: ClashEvent } | { type: 'down'; who: 'p1' | 'p2' } | { type: 'spin'; who: 'p1' | 'p2' } | { type: 'launched'; who: 'p1' | 'p2' } | { type: 'end'; reason: 'time' | 'firmness' };

export interface KiteMatchOptions {
  rules: KiteRuleParams;
  seed: number;
  training: boolean;
  player: { name: string; traits: KiteTraits; pilot: KitePilot; assist: number };
  opponent?: { name: string; traits: KiteTraits; pilot: KitePilot };
}

export interface Advantage {
  height: number;
  angle: number;
  tension: number;
  speed: number;
  timing: number;
  equipment: number;
  total: number;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const len = (a: Vec3) => Math.hypot(a.x, a.y, a.z);
const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;

export class KiteMatch {
  readonly wind: Wind;
  readonly flyers: Flyer[];
  readonly rules: KiteRuleParams;
  readonly training: boolean;
  time = 0;
  ended: null | 'time' | 'firmness' = null;
  clashes: ClashEvent[] = [];
  private cooldown = 0;
  private events: KiteMatchEvent[] = [];

  constructor(o: KiteMatchOptions) {
    this.rules = o.rules;
    this.training = o.training;
    const p = o.rules.physics;
    this.wind = new Wind(o.seed, p.wind, p.gust);
    const mk = (id: 'p1' | 'p2', name: string, anchor: Vec3, traits: KiteTraits, pilot: KitePilot, assist: number): Flyer => ({
      id,
      name,
      kite: createKiteState(p.lineMin + 4),
      anchor,
      traits,
      pilot,
      assist,
      firmness: o.rules.duel.firmness,
      clashesWon: 0,
      secondsAbove: 0,
      input: { x: 0, y: 0, pull: false },
      shaken: 0,
    });
    this.flyers = [mk('p1', o.player.name, { x: 0, y: p.anchorHeight, z: 0 }, o.player.traits, o.player.pilot, o.player.assist)];
    if (!o.training && o.opponent) {
      // Nando empina de outra laje, à direita e um pouco à frente.
      this.flyers.push(mk('p2', o.opponent.name, { x: 9, y: p.anchorHeight, z: 0 }, o.opponent.traits, o.opponent.pilot, 0));
    }
  }

  get player(): Flyer {
    return this.flyers[0];
  }
  get opponent(): Flyer | undefined {
    return this.flyers[1];
  }
  get remaining(): number {
    return this.training ? Infinity : Math.max(0, this.rules.duel.seconds - this.time);
  }

  position(f: Flyer): Vec3 {
    return kitePosition(f.kite, f.anchor);
  }
  height(f: Flyer): number {
    return kiteHeight(f.kite, f.anchor.y);
  }

  /** Avança um passo fixo. Entradas devem ser escritas em `flyer.input` antes. */
  step(dt = DT): void {
    if (this.ended) return;
    this.wind.step(dt);
    const g = this.wind.gustAt(this.wind.t);
    for (const f of this.flyers) {
      // Quem não lançar em 4 s recebe o lançamento assistido automático.
      if (f.kite.phase === 'hand' && this.time > 4) f.input = { ...f.input, pull: true };
      const before = f.kite.phase;
      const inp = f.shaken > 0 ? { x: f.input.x * 0.4, y: f.input.y * 0.4, pull: f.input.pull } : f.input;
      stepKite(f.kite, inp, {
        p: this.rules.physics,
        traits: f.traits,
        pilot: f.pilot,
        wind: this.wind.speedAt(this.wind.t, f.traits.windSensitivity),
        gust: g,
        assist: f.assist,
      }, dt);
      f.shaken = Math.max(0, f.shaken - dt);
      const after = f.kite.phase;
      if (after !== before) {
        if (after === 'down') {
          this.events.push({ type: 'down', who: f.id });
          if (!this.training) f.firmness = Math.max(0, f.firmness - this.rules.duel.groundPenalty);
        } else if (after === 'spin') this.events.push({ type: 'spin', who: f.id });
        else if (after === 'flying' && before === 'launch') this.events.push({ type: 'launched', who: f.id });
      }
    }
    this.time += dt;
    const opp = this.opponent;
    if (!opp) return;

    const me = this.player;
    const flying = (f: Flyer) => f.kite.phase === 'flying' || f.kite.phase === 'spin';
    if (flying(me) && flying(opp)) {
      const hm = this.height(me);
      const ho = this.height(opp);
      if (hm > ho + 0.5) me.secondsAbove += dt;
      else if (ho > hm + 0.5) opp.secondsAbove += dt;
    } else if (flying(me) && opp.kite.phase !== 'flying') me.secondsAbove += dt;
    else if (flying(opp) && me.kite.phase !== 'flying') opp.secondsAbove += dt;

    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.cooldown === 0 && flying(me) && flying(opp)) {
      const pm = this.position(me);
      const po = this.position(opp);
      if (len(sub(pm, po)) < this.rules.duel.engageRadius) this.resolveClash(me, opp, pm, po);
    }

    for (const f of this.flyers) {
      if (f.firmness <= 0 && f.kite.phase !== 'down') {
        // Sem firmeza: desce girando devagar (sem queda brusca).
        f.kite.phase = 'spin';
        f.kite.timer = 99;
      }
    }
    const out = this.flyers.find((f) => f.firmness <= 0 && f.kite.phase === 'down');
    if (out) this.finish('firmness');
    else if (this.time >= this.rules.duel.seconds) this.finish('time');
  }

  private finish(reason: 'time' | 'firmness') {
    this.ended = reason;
    this.events.push({ type: 'end', reason });
  }

  /** Vantagem de `a` sobre `b` agora (pura, sem efeitos — o HUD e a IA podem consultar). */
  advantage(a: Flyer, b: Flyer, pa = this.position(a), pb = this.position(b)): Advantage {
    const d = this.rules.duel;
    const height = clamp((pa.y - pb.y) / 4, -1, 1);
    const toB = sub(pb, pa);
    const n = len(toB) || 1;
    const va = kiteVelocityDir(a.kite);
    const angle = clamp(dot(va, { x: toB.x / n, y: toB.y / n, z: toB.z / n }), -1, 1);
    const lh = a.pilot.lineHandling / 100;
    const tension = (a.kite.pulling ? 0.6 : 0.1) * (0.6 + 0.8 * lh) - (a.kite.tension > 1 ? 0.4 : 0);
    const speed = clamp((a.kite.speed - b.kite.speed) / 8, -1, 1);
    const timing = a.kite.pulling && a.kite.sincePullStart <= d.timingWindow ? 1 : 0;
    const equipment = (a.traits.resistance - 1) * 0.8 + (a.pilot.stability - 50) / 100;
    const total = 1.1 * height + 0.9 * angle + 0.8 * tension + 0.5 * speed + 0.9 * timing + 0.6 * equipment - (a.kite.phase === 'spin' ? 1 : 0);
    return { height, angle, tension, speed, timing, equipment, total };
  }

  private resolveClash(a: Flyer, b: Flyer, pa: Vec3, pb: Vec3) {
    const A = this.advantage(a, b, pa, pb);
    const B = this.advantage(b, a, pb, pa);
    const delta = A.total - B.total;
    // Empate técnico: ninguém perde firmeza, só se afastam.
    this.cooldown = this.rules.duel.cooldown;
    const at = { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2, z: (pa.z + pb.z) / 2 };
    if (Math.abs(delta) < 0.15) {
      this.separate(a, b, 0.5);
      return;
    }
    const [w, l, adv] = delta > 0 ? [a, b, A] : [b, a, B];
    const loss = clamp(8 + 12 * Math.abs(delta), 8, 24) / (0.8 + 0.4 * (l.pilot.stability / 100)) / l.traits.resistance;
    l.firmness = Math.max(0, l.firmness - loss);
    w.firmness = Math.max(0, w.firmness - 3);
    w.clashesWon++;
    l.shaken = 1.2;
    this.separate(w, l, 1);
    const reasons: string[] = [];
    if (adv.height > 0.2) reasons.push('por cima');
    if (adv.angle > 0.4) reasons.push('chegada boa');
    if (adv.timing > 0) reasons.push('puxada na hora');
    if (adv.tension > 0.5) reasons.push('linha firme');
    if (adv.speed > 0.25) reasons.push('mais rápida');
    const ev: ClashEvent = { t: this.time, winner: w.id, delta: Math.abs(delta), reasons, at };
    this.clashes.push(ev);
    this.events.push({ type: 'clash', clash: ev });
  }

  /** Empurra as pipas para lados opostos (determinístico) — o perdedor desce um pouco. */
  private separate(w: Flyer, l: Flyer, k: number) {
    const side = Math.sign(l.kite.az - w.kite.az + (l.anchor.x - w.anchor.x) * 0.01) || 1;
    l.kite.az += side * 0.12 * k;
    l.kite.el = Math.max(0.1, l.kite.el - 0.06 * k);
    l.kite.heading += side * 0.9 * k;
    w.kite.az -= side * 0.05 * k;
  }

  drainEvents(): KiteMatchEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** Pontuação de desempenho (critério quando ninguém perde toda a firmeza). */
  score(f: Flyer): number {
    const d = this.rules.duel;
    return Math.round(f.clashesWon * d.pointsPerClash + f.secondsAbove * d.pointsPerSecondAbove + f.firmness * d.pointsPerFirmness);
  }

  /**
   * Vencedor: quem tirou toda a firmeza do outro; senão, maior pontuação.
   * Desempates (em ordem): mais encontros vencidos → mais firmeza → mais tempo por cima → empate.
   */
  outcome(): { winner: 'p1' | 'p2' | null; tiebreak: string | null } {
    const a = this.player;
    const b = this.opponent;
    if (!b) return { winner: null, tiebreak: null };
    if (a.firmness <= 0 && b.firmness > 0) return { winner: 'p2', tiebreak: null };
    if (b.firmness <= 0 && a.firmness > 0) return { winner: 'p1', tiebreak: null };
    const sa = this.score(a);
    const sb = this.score(b);
    if (sa !== sb) return { winner: sa > sb ? 'p1' : 'p2', tiebreak: null };
    const tests: [string, number, number][] = [
      ['encontros vencidos', a.clashesWon, b.clashesWon],
      ['firmeza', Math.round(a.firmness), Math.round(b.firmness)],
      ['tempo por cima', Math.round(a.secondsAbove), Math.round(b.secondsAbove)],
    ];
    for (const [name, x, y] of tests) if (x !== y) return { winner: x > y ? 'p1' : 'p2', tiebreak: name };
    return { winner: null, tiebreak: 'empate' };
  }
}

/** Foto somente-leitura do céu do ponto de vista de `f` (o que dá para ver da laje). */
export function skySnapshot(m: KiteMatch, f: Flyer): import('../ai/nando').SkySnapshot {
  const view = (x: Flyer) => ({ anchor: x.anchor, phase: x.kite.phase, az: x.kite.az, el: x.kite.el, heading: x.kite.heading, speed: x.kite.speed, line: x.kite.line, pos: m.position(x) });
  const other = m.flyers.find((x) => x !== f) ?? null;
  return {
    t: m.time,
    me: view(f),
    other: other ? view(other) : null,
    myFirmness: f.firmness,
    otherFirmness: other?.firmness ?? 0,
    remaining: m.remaining,
  };
}
