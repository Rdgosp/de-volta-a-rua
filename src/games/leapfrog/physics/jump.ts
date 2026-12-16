import type { ChallengeDef, ObstacleKind } from '../rules/challenges';
import type { JumpPhysicsParams } from '../rules/rulesets';

/**
 * Física do pulo (arcade, determinística, passo fixo). Nada aqui é sorteado: a mesma sequência de
 * toques e arrastes produz sempre o mesmo pulo. O bot usa exatamente esta mesma classe.
 *
 * Eixos: `s` = metros para a frente (s = 0 é a marca de giz; a corrida começa em s < 0),
 * `x` = metros para o lado (+ = direita), `y` = altura dos pés.
 */
export const DT = 1 / 120;

export interface Mule {
  s: number;
  scale: number;
}
export interface Obstacle {
  kind: ObstacleKind;
  from: number;
  to: number;
  h: number;
  x: number;
  halfW: number;
}
export interface Course {
  mules: Mule[];
  obstacles: Obstacle[];
  /** Área de pouso (já com a ajuda de iniciante aplicada). */
  zone: { from: number; to: number; x: number; halfW: number };
  /** Área de pouso desenhada no chão (sem a ajuda), para a cena. */
  drawnZone: { from: number; to: number; x: number; halfW: number };
  wind: number;
  /** Fim da fila (s do fundo da última mula). */
  rowEnd: number;
}

export interface JumperStats {
  runup: number;
  impulse: number;
  airControl: number;
  balance: number;
  speed: number;
  spring: number;
  grip: number;
}

/** Extensão de uma pessoa curvada (relativa ao ponto dos pés): costas de −0.1 a +0.42 m, topo a 0.8 m. */
export const MULE_BACK = { from: -0.1, to: 0.42, top: 0.8 };

export function muleExtent(m: Mule): { from: number; to: number; top: number } {
  return { from: m.s + MULE_BACK.from * m.scale, to: m.s + MULE_BACK.to * m.scale, top: MULE_BACK.top * m.scale };
}

export interface RowSpec {
  people: number;
  spacing: number;
  scale: number;
  gap?: number;
  zone: { after: number; len: number; halfW: number; x?: number };
  obstacles?: ChallengeDef['obstacles'];
  wind?: number;
}

/** Monta o percurso a partir dos dados (desafio, rodada do duelo ou modo distância). */
export function buildCourse(spec: RowSpec, assist = 0): Course {
  const gap = spec.gap ?? 1.1;
  const mules: Mule[] = [];
  for (let i = 0; i < spec.people; i++) mules.push({ s: gap + i * spec.spacing, scale: spec.scale });
  const rowEnd = mules.length ? muleExtent(mules[mules.length - 1]).to : gap;
  const obstacles: Obstacle[] = (spec.obstacles ?? []).map((o) => ({
    kind: o.kind,
    from: rowEnd + o.after,
    to: rowEnd + o.after + o.len,
    h: o.kind === 'gap' ? 0 : (o.h ?? 0.4),
    x: o.x ?? 0,
    halfW: o.kind === 'gap' ? 99 : (o.halfW ?? 0.3),
  }));
  const z = spec.zone;
  const drawnZone = { from: rowEnd + z.after, to: rowEnd + z.after + z.len, x: z.x ?? 0, halfW: z.halfW };
  const a = Math.max(0, Math.min(1, assist));
  // a ajuda alarga a área, mas nunca a ponto de "engolir" uma valeta
  let from = drawnZone.from - 0.35 * a;
  for (const o of obstacles) if (o.kind === 'gap' && o.to > from && o.from < drawnZone.from) from = Math.max(from, o.to + 0.02);
  return {
    mules,
    obstacles,
    zone: { from, to: drawnZone.to + 0.35 * a, x: drawnZone.x, halfW: drawnZone.halfW + 0.25 * a },
    drawnZone,
    wind: spec.wind ?? 0,
    rowEnd,
  };
}

export type JumpPhase = 'ready' | 'run' | 'air' | 'landed' | 'failed';
export type FailReason = 'no-jump' | 'late' | 'blocked' | 'short' | 'long' | 'side' | 'gap';

export const FAIL_TEXT: Record<FailReason, string> = {
  'no-jump': 'Não pulou! Solte o joystick da FORÇA na marca de giz.',
  late: 'Passou da marca antes de pular.',
  blocked: 'Faltou altura — parou em cima da mula.',
  short: 'Pousou antes do quadrado.',
  long: 'Passou do quadrado.',
  side: 'Pousou fora, de lado.',
  gap: 'Caiu na valeta! (sem machucar)',
};

export interface JumpEvents {
  tookOff?: { quality: number };
  touched?: number;
  landed?: boolean;
  failed?: FailReason;
  step?: boolean;
}

export interface LandingInfo {
  s: number;
  x: number;
  quality: number;
  accuracy: number;
  stability: number;
  touches: number;
  score: number;
  /** Comprimento do pulo (da decolagem ao pouso). */
  length: number;
}

/** Força da corrida que acerta o passo ideal (joystick direito a ¾). */
export const IDEAL_THROTTLE = 0.75;

export class Jump {
  phase: JumpPhase = 'ready';
  /**
   * v0.4: força da corrida vinda do joystick direito (0…1). `undefined` = passo automático (acerta o
   * meio do quadrado, como na v0.3 — é o que o Perninha e o botão "Correr no automático" usam).
   * Em ¾ a corrida fica no passo ideal; mais forte passa do quadrado, mais fraco fica curto.
   */
  throttle: number | undefined = undefined;
  t = 0;
  s: number;
  x = 0;
  y = 0;
  speed = 0;
  vs = 0;
  vx = 0;
  vy = 0;
  steer = 0;
  quality = 0;
  takeoffS = 0;
  touches = 0;
  touched = new Set<number>();
  fail: FailReason | null = null;
  landing: LandingInfo | null = null;
  /** Teto de velocidade (Impulso + calçado) e velocidade que a corrida automática busca. */
  readonly vmax: number;
  readonly vTarget: number;
  readonly vy0: number;
  readonly window: number;
  readonly maxLat: number;
  readonly tuck: number;
  private stepAcc = 0;
  private accel = 1;

  constructor(
    readonly course: Course,
    readonly stats: JumperStats,
    readonly p: JumpPhysicsParams,
    readonly assist = 0,
  ) {
    const r = stats.runup / 100;
    const i = stats.impulse / 100;
    const a = Math.max(0, Math.min(1, assist));
    this.vmax = (p.baseSpeed + p.speedPerRunup * r) * stats.speed;
    this.vy0 = (p.baseVy + p.vyPerImpulse * i) * stats.spring;
    this.window = (p.timingWindow + p.timingPerBalance * (stats.balance / 100)) * stats.grip * (1 + a);
    this.maxLat = p.baseLateral + p.lateralPerAir * (stats.airControl / 100);
    this.tuck = p.tuck + 0.08 * a;
    this.s = -p.runLength;
    // Corrida automática (regra visível no tutorial): o corredor acerta o passo para que um pulo
    // PERFEITO caia no meio do quadrado desenhado — limitado pelo teto de velocidade.
    const dz = course.drawnZone;
    const ideal = ((dz.from + dz.to) / 2) * p.gravity / (2 * this.vy0);
    this.vTarget = Math.min(this.vmax, Math.max(2.5, ideal));
    this.accel = (this.vTarget * this.vTarget) / (2 * p.accelDistance);
  }

  /** Velocidade que a corrida busca agora (depende da força; a ajuda de iniciante puxa para o ideal). */
  get paceTarget(): number {
    if (this.throttle === undefined) return this.vTarget;
    const t0 = Math.max(0, Math.min(1, this.throttle));
    const a = Math.max(0, Math.min(1, this.assist));
    const t = t0 + (IDEAL_THROTTLE - t0) * 0.5 * a;
    return Math.min(this.vTarget * (0.4 + 0.8 * t), Math.max(this.vmax, this.vTarget) * 1.15);
  }

  start(): void {
    if (this.phase === 'ready') this.phase = 'run';
  }

  /** Distância (m) que ainda falta até a marca (negativo = já passou). */
  get toMark(): number {
    return -this.s;
  }

  /** O jogador tocou para pular. Devolve false se ainda está cedo demais (toque ignorado). */
  tap(): boolean {
    if (this.phase !== 'run') return false;
    const e = -this.s; // > 0: antes da marca
    const sp = Math.max(1, this.speed);
    if (e / sp > this.p.earliestTap) return false;
    // erro medido em TEMPO (s): erros pequenos custam pouco, erros grandes custam muito
    const et = Math.max(0, Math.abs(e) / sp - 0.012);
    const q = Math.max(this.p.minQuality, 1 - (et / this.window) ** 2);
    this.quality = Math.min(1, q);
    this.takeoffS = this.s;
    this.vs = this.speed * (0.85 + 0.15 * this.quality);
    this.vy = this.vy0 * (0.85 + 0.15 * this.quality);
    this.y = 0;
    this.phase = 'air';
    this.pending.tookOff = { quality: this.quality };
    return true;
  }

  private pending: JumpEvents = {};

  /** Avança um passo fixo e devolve os eventos que aconteceram nele. */
  step(dt = DT): JumpEvents {
    const ev = this.pending;
    this.pending = {};
    if (this.phase === 'run') {
      this.t += dt;
      if (this.throttle === undefined) this.speed = Math.min(this.vTarget, Math.max(0.6, this.accel * this.t));
      else {
        const tgt = this.paceTarget;
        if (this.speed < tgt) this.speed = Math.min(tgt, this.speed + this.accel * dt);
        else this.speed = Math.max(tgt, this.speed - 1.5 * this.accel * dt);
        this.speed = Math.max(0.6, this.speed);
      }
      this.s += this.speed * dt;
      this.stepAcc += this.speed * dt;
      if (this.stepAcc > 1.35) {
        this.stepAcc = 0;
        ev.step = true;
      }
      if (this.s > this.p.foulTolerance) this.failWith(this.s > 1 ? 'no-jump' : 'late', ev);
      return ev;
    }
    if (this.phase !== 'air') return ev;
    this.t += dt;
    const target = Math.max(-1, Math.min(1, this.steer)) * this.maxLat;
    this.vx += (target - this.vx) * Math.min(1, dt / this.p.lateralResponse);
    this.x += (this.vx + this.course.wind) * dt;
    this.s += this.vs * dt;
    this.vy -= this.p.gravity * dt;
    this.y += this.vy * dt;
    // folga de altura sobre as mulas e obstáculos
    const check = (idx: number, from: number, to: number, top: number, x: number, halfW: number) => {
      if (this.s < from || this.s > to || Math.abs(this.x - x) > halfW) return;
      const deficit = top - this.tuck - this.y;
      if (deficit <= 0) return;
      if (!this.touched.has(idx)) {
        this.touched.add(idx);
        this.touches++;
        ev.touched = idx;
      }
      if (deficit > this.p.blockDeficit) this.failWith('blocked', ev);
    };
    this.course.mules.forEach((m, i) => {
      const e = muleExtent(m);
      check(i, e.from, e.to, e.top, 0, 0.32 * m.scale + 0.25);
    });
    this.course.obstacles.forEach((o, i) => {
      if (o.kind !== 'gap') check(100 + i, o.from, o.to, o.h + this.tuck * 0.6, o.x, o.halfW + 0.2);
    });
    if (this.phase !== 'air') return ev;
    if (this.y <= 0 && this.vy < 0) {
      this.y = 0;
      this.land(ev);
    }
    return ev;
  }

  private failWith(r: FailReason, ev: JumpEvents): void {
    if (this.phase === 'failed' || this.phase === 'landed') return;
    this.phase = 'failed';
    this.fail = r;
    ev.failed = r;
  }

  private land(ev: JumpEvents): void {
    const z = this.course.zone;
    for (const o of this.course.obstacles) if (o.kind === 'gap' && this.s >= o.from && this.s <= o.to) return this.failWith('gap', ev);
    if (this.s < z.from) return this.failWith('short', ev);
    if (this.s > z.to) return this.failWith('long', ev);
    if (Math.abs(this.x - z.x) > z.halfW) return this.failWith('side', ev);
    const dz = this.course.drawnZone;
    const half = Math.max(0.2, (dz.to - dz.from) / 2);
    const accS = Math.max(0, 1 - Math.abs(this.s - (dz.from + dz.to) / 2) / half);
    const accX = Math.max(0, 1 - Math.abs(this.x - dz.x) / Math.max(0.2, dz.halfW));
    const accuracy = 0.6 * accS + 0.4 * accX;
    const stability = clamp01(0.55 + 0.45 * (this.stats.balance / 100) - 0.25 * Math.abs(this.vx) - 0.08 * Math.max(0, this.vs - 8));
    const score = Math.round(clamp01(0.4 * accuracy + 0.35 * this.quality + 0.25 * stability) * 100) - 12 * this.touches;
    this.landing = {
      s: this.s,
      x: this.x,
      quality: this.quality,
      accuracy,
      stability,
      touches: this.touches,
      score: Math.max(0, Math.min(100, score)),
      length: this.s - this.takeoffS,
    };
    this.phase = 'landed';
    ev.landed = true;
  }

  get done(): boolean {
    return this.phase === 'landed' || this.phase === 'failed';
  }
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Previsão pura: onde o pulo cairia se a decolagem fosse agora, sem comando lateral (para o bot e testes). */
export function predictLanding(speed: number, quality: number, vy0: number, g: number): number {
  const vs = speed * (0.85 + 0.15 * quality);
  const vy = vy0 * (0.85 + 0.15 * quality);
  return vs * ((2 * vy) / g);
}
