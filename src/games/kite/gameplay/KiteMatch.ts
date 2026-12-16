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
 * O "encontro" é inteiramente fictício e arcade: acontece quando as LINHAS se cruzam (ou as pipas
 * se encostam). Cada lado soma vantagens visíveis (altura, ângulo de chegada, tensão, velocidade,
 * tempo da puxada, equipamento). Quem perde o encontro perde FIRMEZA (a pipa balança e se afasta).
 * Sem firmeza, a linha dela arrebenta: a pipa vai embora caindo com o vento e a linha fica frouxa,
 * pendurada — só depois disso o duelo termina. Não há material cortante nem técnica real de disputa:
 * é só uma barra de firmeza de jogo.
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
  /** Depois que a linha arrebentou: a pipa solta no ar e o pedaço de linha que ficou na mão. */
  cut: CutState | null;
}

export interface CutState {
  /** Segundos desde que arrebentou. */
  t: number;
  /** Pipa solta: posição, velocidade e giro (visual). */
  pos: Vec3;
  vel: Vec3;
  spin: number;
  /** Ponto onde a linha arrebentou (vai caindo devagar até o chão: linha frouxa). */
  breakAt: Vec3;
  breakVel: Vec3;
}

/** Distância mais curta entre as linhas (retas laje→pipa) e o ponto do cruzamento. */
export interface LineGap {
  dist: number;
  at: Vec3;
}

/** Duração da queda da pipa cortada antes de mostrar o resultado. */
export const CUT_FALL_SECONDS = 4.4;

export interface ClashEvent {
  t: number;
  winner: 'p1' | 'p2';
  delta: number;
  /** Componentes da vantagem do vencedor (para o HUD explicar). */
  reasons: string[];
  at: Vec3;
}

export type KiteMatchEvent = { type: 'cut'; who: 'p1' | 'p2' } | { type: 'clash'; clash: ClashEvent } | { type: 'down'; who: 'p1' | 'p2' } | { type: 'spin'; who: 'p1' | 'p2' } | { type: 'launched'; who: 'p1' | 'p2' } | { type: 'end'; reason: 'time' | 'firmness' };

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
  /** Cruzamento das linhas agora (null sem adversário no ar). O HUD e a cena mostram. */
  gap: LineGap | null = null;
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
      cut: null,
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
    return f.cut ? f.cut.pos : kitePosition(f.kite, f.anchor);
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
      if (f.cut) {
        this.stepCut(f, dt);
        continue;
      }
      // Quem não lançar em 4 s recebe o lançamento assistido automático.
      if (f.kite.phase === 'hand' && this.time > 4) f.input = { ...f.input, pull: true, line: -1 };
      const before = f.kite.phase;
      const inp = f.shaken > 0 ? { ...f.input, x: f.input.x * 0.4, y: f.input.y * 0.4 } : f.input;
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
    const pm = this.position(me);
    const po = this.position(opp);
    this.gap = flying(me) && flying(opp) && !me.cut && !opp.cut ? lineGap(me.anchor, pm, opp.anchor, po) : null;
    if (this.cooldown === 0 && this.gap) {
      const touch = len(sub(pm, po)) < this.rules.duel.engageRadius;
      const cross = this.gap.dist < this.rules.duel.crossRadius;
      if (touch || cross) this.resolveClash(me, opp, pm, po, touch ? undefined : this.gap.at);
    }

    for (const f of this.flyers) if (f.firmness <= 0 && !f.cut) this.cutLine(f);
    const fallen = this.flyers.find((f) => f.cut && f.cut.t >= CUT_FALL_SECONDS);
    if (fallen) this.finish('firmness');
    else if (this.time >= this.rules.duel.seconds && !this.flyers.some((f) => f.cut)) this.finish('time');
  }

  /** A linha arrebenta: a pipa fica solta (o vento leva) e o resto da linha cai frouxo. */
  private cutLine(f: Flyer) {
    const pos = kitePosition(f.kite, f.anchor);
    const v = kiteVelocityDir(f.kite);
    const other = this.flyers.find((x) => x !== f);
    // onde arrebentou: no cruzamento, se houver; senão perto da pipa
    const at = this.gap?.at ?? { x: f.anchor.x + (pos.x - f.anchor.x) * 0.8, y: f.anchor.y + (pos.y - f.anchor.y) * 0.8, z: f.anchor.z + (pos.z - f.anchor.z) * 0.8 };
    const side = other ? Math.sign(pos.x - other.anchor.x) || 1 : 1;
    f.cut = {
      t: 0,
      pos: { ...pos },
      vel: { x: v.x * 2 + side * 1.2, y: 0.6, z: v.z * 2 - 1.5 },
      spin: 0,
      breakAt: at,
      breakVel: { x: 0, y: 0, z: 0 },
    };
    f.kite.phase = 'cut';
    f.kite.tension = 0;
    f.kite.pulling = false;
    this.events.push({ type: 'cut', who: f.id });
  }

  /** Queda da pipa solta: o vento empurra para longe, ela balança e desce. Determinística. */
  private stepCut(f: Flyer, dt: number) {
    const c = f.cut!;
    c.t += dt;
    const wind = this.wind.speedAt(this.wind.t, f.traits.windSensitivity);
    // vento leva para longe (−Z), a pipa plana e cai em zigue-zague
    const sway = Math.sin(c.t * 3.1 + (f.id === 'p1' ? 0 : 1.7));
    c.vel.x += (sway * 2.2 - c.vel.x * 0.8) * dt;
    c.vel.z += (-wind * 0.35 - c.vel.z) * 0.9 * dt;
    c.vel.y += (-2.4 - c.vel.y) * 1.4 * dt;
    c.pos.x += c.vel.x * dt;
    c.pos.y = Math.max(0.3, c.pos.y + c.vel.y * dt);
    c.pos.z += c.vel.z * dt;
    c.spin += dt * (2.5 + 1.5 * sway);
    // a ponta da linha que sobrou cai devagar (fica frouxa até o chão)
    c.breakVel.y += (-11 - c.breakVel.y) * 1.2 * dt;
    c.breakVel.z += (-wind * 0.15 - c.breakVel.z) * dt;
    c.breakAt.y = Math.max(0.05, c.breakAt.y + c.breakVel.y * dt);
    c.breakAt.z += c.breakVel.z * dt;
    f.kite.heading += dt * 4;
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

  private resolveClash(a: Flyer, b: Flyer, pa: Vec3, pb: Vec3, crossAt?: Vec3) {
    const A = this.advantage(a, b, pa, pb);
    const B = this.advantage(b, a, pb, pa);
    const delta = A.total - B.total;
    // Empate técnico: ninguém perde firmeza, só se afastam.
    this.cooldown = this.rules.duel.cooldown;
    const at = crossAt ?? { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2, z: (pa.z + pb.z) / 2 };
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

/**
 * Distância mais curta entre os segmentos laje→pipa de dois jogadores (as linhas são quase retas
 * quando esticadas). Ignora o trecho perto das mãos (as lajes são vizinhas, as linhas nascem perto).
 */
export function lineGap(a0: Vec3, a1: Vec3, b0: Vec3, b1: Vec3): LineGap {
  const d1 = sub(a1, a0);
  const d2 = sub(b1, b0);
  const r = sub(a0, b0);
  const A = dot(d1, d1) || 1e-6;
  const E = dot(d2, d2) || 1e-6;
  const F = dot(d2, r);
  const C = dot(d1, r);
  const B = dot(d1, d2);
  const den = A * E - B * B;
  const lo = 0.25;
  let s = den > 1e-9 ? clamp((B * F - C * E) / den, lo, 1) : 1;
  let t = (B * s + F) / E;
  if (t < lo) {
    t = lo;
    s = clamp((B * t - C) / A, lo, 1);
  } else if (t > 1) {
    t = 1;
    s = clamp((B - C) / A, lo, 1);
  }
  const pa = { x: a0.x + d1.x * s, y: a0.y + d1.y * s, z: a0.z + d1.z * s };
  const pb = { x: b0.x + d2.x * t, y: b0.y + d2.y * t, z: b0.z + d2.z * t };
  return { dist: len(sub(pa, pb)), at: { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2, z: (pa.z + pb.z) / 2 } };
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
