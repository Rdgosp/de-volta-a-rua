import type { PhysicsConfig } from './config';

export type BodyKind = 'target' | 'shooter' | 'rock';

export interface Body {
  id: string;
  kind: BodyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  m: number;
  invM: number;
  /** Fora do campo (saiu dos limites) ou retirado da simulação. */
  active: boolean;
  /** Distância rolada acumulada — usada para girar a textura interna. */
  rolled: number;
  /** Direção do último rolamento (rad) — usada para girar a textura. */
  heading: number;
  look: string;
  owner?: string;
}

export interface FieldBounds {
  width: number;
  height: number;
  /** Linha do meio-fio (y). Abaixo dela é campo; acima, a bolinha ricocheteia. */
  curbY: number;
}

export type PhysicsEvent =
  | { type: 'hit'; a: string; b: string; intensity: number; x: number; y: number }
  | { type: 'rock'; a: string; intensity: number; x: number; y: number }
  | { type: 'wall'; a: string; intensity: number; x: number; y: number }
  | { type: 'out'; a: string; x: number; y: number };

export interface CollisionDebug {
  x: number;
  y: number;
  t: number;
}

/**
 * Mundo físico 2D de bolinhas (vista de cima).
 * - Passo fixo e sub-passos adaptativos (nenhuma bolinha anda mais que uma fração do raio por sub-passo),
 *   garantindo determinismo e proteção contra atravessamento em alta velocidade.
 * - Atrito de rolamento constante + amortecimento linear → as bolinhas sempre param.
 * - Colisões por impulso com restituição configurável e diferenças de massa.
 */
export class PhysicsWorld {
  bodies: Body[] = [];
  events: PhysicsEvent[] = [];
  time = 0;
  shotTime = 0;
  stepCount = 0;
  lastCollisions: CollisionDebug[] = [];
  constructor(public cfg: PhysicsConfig, public bounds: FieldBounds) {}

  add(b: Omit<Body, 'invM' | 'rolled' | 'heading' | 'active' | 'vx' | 'vy'> & Partial<Body>): Body {
    const body: Body = {
      vx: 0,
      vy: 0,
      active: true,
      rolled: 0,
      heading: 0,
      ...b,
      invM: b.kind === 'rock' ? 0 : 1 / b.m,
    } as Body;
    this.bodies.push(body);
    return body;
  }

  get(id: string): Body | undefined {
    return this.bodies.find((b) => b.id === id);
  }

  remove(id: string): void {
    this.bodies = this.bodies.filter((b) => b.id !== id);
  }

  clone(): PhysicsWorld {
    const w = new PhysicsWorld(this.cfg, this.bounds);
    w.bodies = this.bodies.map((b) => ({ ...b }));
    return w;
  }

  maxSpeed(): number {
    let m = 0;
    for (const b of this.bodies) {
      if (!b.active || b.invM === 0) continue;
      const s = Math.hypot(b.vx, b.vy);
      if (s > m) m = s;
    }
    return m;
  }

  isAtRest(): boolean {
    return this.maxSpeed() === 0;
  }

  /** Inicia a contagem de tempo de uma jogada. */
  beginShot(): void {
    this.shotTime = 0;
  }

  /** Avança exatamente um passo fixo (cfg.dt). */
  step(): void {
    const { dt } = this.cfg;
    const minR = this.bodies.reduce((m, b) => (b.active && b.invM > 0 ? Math.min(m, b.r) : m), Infinity);
    const travel = this.maxSpeed() * dt;
    const n = Math.min(24, Math.max(1, Math.ceil(travel / (minR * this.cfg.maxTravelPerSubstep))));
    const h = dt / n;
    for (let i = 0; i < n; i++) this.substep(h);
    this.time += dt;
    this.shotTime += dt;
    this.stepCount++;
  }

  private substep(h: number): void {
    const cfg = this.cfg;
    const forcedBrake = this.shotTime > cfg.maxShotTime;
    // Integração + atrito
    for (const b of this.bodies) {
      if (!b.active || b.invM === 0) continue;
      let speed = Math.hypot(b.vx, b.vy);
      if (speed === 0) continue;
      const dx = b.vx * h;
      const dy = b.vy * h;
      b.x += dx;
      b.y += dy;
      b.rolled += speed * h;
      b.heading = Math.atan2(b.vy, b.vx);
      let decel = cfg.friction + cfg.linearDamping * speed;
      if (forcedBrake) decel += 40 + 4 * speed;
      const ns = Math.max(0, speed - decel * h);
      if (ns < cfg.restSpeed) {
        b.vx = 0;
        b.vy = 0;
      } else {
        const k = ns / speed;
        b.vx *= k;
        b.vy *= k;
      }
      speed = ns;
    }
    // Colisões bolinha × bolinha / pedra
    const bs = this.bodies;
    for (let i = 0; i < bs.length; i++) {
      const a = bs[i];
      if (!a.active) continue;
      for (let j = i + 1; j < bs.length; j++) {
        const b = bs[j];
        if (!b.active) continue;
        if (a.invM === 0 && b.invM === 0) continue;
        this.collide(a, b);
      }
    }
    // Limites: meio-fio em cima ricocheteia; laterais e fundo = fora de campo
    const { width, height, curbY } = this.bounds;
    for (const b of bs) {
      if (!b.active || b.invM === 0) continue;
      if (b.y - b.r < curbY && b.vy < 0) {
        const intensity = -b.vy;
        b.y = curbY + b.r;
        b.vy = -b.vy * cfg.wallRestitution;
        b.vx *= 0.85;
        this.events.push({ type: 'wall', a: b.id, intensity, x: b.x, y: curbY });
      }
      if (b.x < -b.r || b.x > width + b.r || b.y > height + b.r) {
        b.active = false;
        b.vx = 0;
        b.vy = 0;
        this.events.push({ type: 'out', a: b.id, x: b.x, y: b.y });
      }
    }
  }

  private collide(a: Body, b: Body): void {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const rr = a.r + b.r;
    const d2 = dx * dx + dy * dy;
    if (d2 >= rr * rr) return;
    const d = Math.sqrt(d2) || 1e-6;
    const nx = dx / d;
    const ny = dy / d;
    const invSum = a.invM + b.invM;
    // Correção posicional proporcional às massas
    const pen = rr - d;
    a.x -= nx * pen * (a.invM / invSum);
    a.y -= ny * pen * (a.invM / invSum);
    b.x += nx * pen * (b.invM / invSum);
    b.y += ny * pen * (b.invM / invSum);
    // Impulso
    const rvx = b.vx - a.vx;
    const rvy = b.vy - a.vy;
    const vn = rvx * nx + rvy * ny;
    if (vn >= 0) return; // já se afastando
    const isRock = a.invM === 0 || b.invM === 0;
    const e = isRock ? this.cfg.rockRestitution : this.cfg.restitution;
    const j = (-(1 + e) * vn) / invSum;
    a.vx -= j * nx * a.invM;
    a.vy -= j * ny * a.invM;
    b.vx += j * nx * b.invM;
    b.vy += j * ny * b.invM;
    const cx = a.x + nx * a.r;
    const cy = a.y + ny * a.r;
    if (isRock) {
      const moving = a.invM === 0 ? b : a;
      this.events.push({ type: 'rock', a: moving.id, intensity: -vn, x: cx, y: cy });
    } else {
      this.events.push({ type: 'hit', a: a.id, b: b.id, intensity: -vn, x: cx, y: cy });
    }
    this.lastCollisions.push({ x: cx, y: cy, t: this.time });
    if (this.lastCollisions.length > 24) this.lastCollisions.shift();
  }

  drainEvents(): PhysicsEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** Simula até o repouso (ou limite de passos). Usado pelo bot para planejar e pelos testes. */
  runUntilRest(maxSteps = 4000): number {
    let steps = 0;
    while (!this.isAtRest() && steps < maxSteps) {
      this.step();
      steps++;
    }
    return steps;
  }
}
