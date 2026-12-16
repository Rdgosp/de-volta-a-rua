import type { KitePhysicsParams } from '../rules/rulesets';
import { mulberry } from './rng';

/**
 * Física arcade da pipa, em passo fixo e determinística por semente.
 *
 * Modelo "janela de vento": a pipa vive numa casca esférica de raio = linha, presa à mão do jogador.
 * - az: ângulo para os lados (rad, + = direita) · el: altura angular (rad, 0 = horizonte).
 * - A pipa voa para onde aponta (`heading`, 0 = para cima, + = para a direita).
 * - Mais força no centro/baixo da janela; perto das bordas e do topo ela "para" (perde velocidade).
 * - Puxar (recolher linha) dá velocidade e tensão; soltar (dar linha) deixa a pipa ir com o vento e perder comando.
 * Nada disso é aerodinâmica real — é uma aproximação jogável e ajustável (ver rules/rulesets.ts).
 */

export const DT = 1 / 120;
const AZ_LIMIT = 1.25;
const EL_MAX = 1.28;
export const EL_GROUND = 0.06;

export interface KiteTraits {
  lift: number;
  agility: number;
  resistance: number;
  windSensitivity: number;
  mass: number;
  tail: number;
}

/** Atributos 0–100 (pipa + habilidades). */
export interface KitePilot {
  control: number;
  stability: number;
  lineHandling: number;
}

export interface KiteInput {
  /** Comando de direção (-1…1): x = lados, y = subir (+) / descer (−). */
  x: number;
  y: number;
  /** Segurando o botão: recolhe linha. Solto: dá linha. */
  pull: boolean;
  /**
   * v0.4 (joystick da FORÇA, analógico): −1 = puxa com tudo · 0 = segura · +1 = solta linha com tudo.
   * Quando ausente vale o modo antigo (`pull` liga/desliga) — o Nando e os testes antigos usam assim.
   */
  line?: number;
}

/** Quanto puxa (0…1) e quanto solta (0…1) neste comando. */
export function lineAmounts(inp: KiteInput): { pull: number; give: number } {
  if (inp.line === undefined) return inp.pull ? { pull: 1, give: 0 } : { pull: 0, give: 1 };
  const v = clamp(inp.line, -1, 1);
  return { pull: Math.max(0, -v), give: Math.max(0, v) };
}

/** 'cut': a linha arrebentou no duelo — a pipa vai embora caindo (quem move é o KiteMatch). */
export type KitePhase = 'hand' | 'launch' | 'flying' | 'spin' | 'down' | 'cut';

export interface KiteState {
  phase: KitePhase;
  az: number;
  el: number;
  line: number;
  heading: number;
  speed: number;
  /** 0…1 (acima de ~0.9 é perigoso). */
  tension: number;
  /** Comando filtrado (resposta suave). */
  cmdX: number;
  cmdY: number;
  /** Tempo (s) restante em fase temporária (lançamento, embicada, no telhado). */
  timer: number;
  /** Tempo desde a última puxada iniciada (s) — usado no "tempo certo" do duelo. */
  sincePullStart: number;
  pulling: boolean;
  /** Sobrecarga acumulada (s acima do limite). */
  overload: number;
  /** Oscilação visual (rad), sem efeito na física. */
  wobble: number;
  /** Tempo total de voo (s). */
  airTime: number;
  maxHeight: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export function createKiteState(line = 22): KiteState {
  return {
    phase: 'hand',
    az: 0,
    el: 0.2,
    line,
    heading: 0,
    speed: 0,
    tension: 0,
    cmdX: 0,
    cmdY: 0,
    timer: 0,
    sincePullStart: 99,
    pulling: false,
    overload: 0,
    wobble: 0,
    airTime: 0,
    maxHeight: 0,
  };
}

/** Vento com rajadas: soma de senóides com fases sorteadas pela semente (determinístico). */
export class Wind {
  private ph: number[];
  t = 0;
  constructor(
    seed: number,
    public base: number,
    public gust: number,
  ) {
    const r = mulberry(seed ^ 0x5eed);
    this.ph = [r(), r(), r(), r()].map((x) => x * Math.PI * 2);
  }
  /** Fator de rajada (-1…1). */
  gustAt(t: number): number {
    const p = this.ph;
    return 0.5 * Math.sin(t * 0.37 + p[0]) + 0.3 * Math.sin(t * 0.91 + p[1]) + 0.15 * Math.sin(t * 2.3 + p[2]) + 0.05 * Math.sin(t * 5.1 + p[3]);
  }
  speedAt(t: number, sensitivity = 1): number {
    return Math.max(0.5, this.base * (1 + this.gust * sensitivity * this.gustAt(t)));
  }
  step(dt: number) {
    this.t += dt;
  }
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const wrap = (a: number) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
const approach = (v: number, target: number, tau: number, dt: number) => v + (target - v) * (1 - Math.exp(-dt / Math.max(1e-3, tau)));

/** Força do vento na posição da janela (0 nas bordas/topo, 1 no centro baixo). */
export function windowPower(az: number, el: number): number {
  return clamp(Math.cos(el * 1.12) * Math.cos(az * 1.15), 0, 1);
}

export interface StepEnv {
  p: KitePhysicsParams;
  traits: KiteTraits;
  pilot: KitePilot;
  wind: number; // m/s neste instante
  gust: number; // -1…1
  /** Assistência de iniciante (0…1): endireita perto do telhado. Nunca joga sozinha. */
  assist: number;
}

/** Avança um passo. Muta só o `s` recebido (para planejar, a IA usa cópias). */
export function stepKite(s: KiteState, inp: KiteInput, env: StepEnv, dt = DT): void {
  const { p, traits, pilot } = env;
  const ctl = 0.65 + (pilot.control / 100) * 0.7; // 0.65…1.35
  const stab = 0.6 + (pilot.stability / 100) * 0.8;
  const lh = 0.7 + (pilot.lineHandling / 100) * 0.6;

  if (s.phase === 'cut') return;
  const amt = lineAmounts(inp);
  if (inp.pull && !s.pulling) s.sincePullStart = 0;
  else s.sincePullStart += dt;
  s.pulling = inp.pull;

  if (s.phase === 'hand') {
    s.speed = 0;
    s.tension = 0;
    s.el = 0.2;
    s.az = 0;
    s.heading = 0;
    if (inp.pull) {
      s.phase = 'launch';
      s.timer = 2.2;
    }
    return;
  }

  // Lançamento assistido: a pipa sobe sozinha enquanto o jogador segura; não aceita direção.
  if (s.phase === 'launch') {
    s.timer -= dt;
    s.heading = approach(s.heading, 0, 0.3, dt);
    s.el = Math.min(0.62, s.el + dt * (inp.pull ? 0.24 : 0.12));
    s.line = Math.min(p.lineMin + 10, s.line + dt * 3);
    s.speed = approach(s.speed, env.wind * 0.8, 0.4, dt);
    s.tension = approach(s.tension, inp.pull ? 0.45 : 0.25, 0.3, dt);
    s.wobble = Math.sin(s.timer * 6) * 0.12;
    if (s.timer <= 0) s.phase = 'flying';
    return;
  }

  // No telhado: espera e relança com ajuda (sem acidente; ela só pousa).
  if (s.phase === 'down') {
    s.timer -= dt;
    s.speed = 0;
    s.tension = approach(s.tension, 0, 0.2, dt);
    if (s.timer <= 0) {
      s.phase = 'launch';
      s.timer = 1.6;
      s.el = 0.2;
      s.az *= 0.5;
      s.heading = 0;
    }
    return;
  }

  s.airTime += dt;
  const power = windowPower(s.az, s.el);
  const windEff = env.wind;

  // Comando com resposta suave (sem trancos).
  const resp = p.response / ctl;
  s.cmdX = approach(s.cmdX, clamp(inp.x, -1, 1), resp, dt);
  s.cmdY = approach(s.cmdY, clamp(inp.y, -1, 1), resp, dt);

  // Linha: puxar recolhe; soltar dá linha (o vento leva). No joystick, a quantidade é proporcional;
  // com o joystick no centro a linha quase não sai (fica "segurando").
  const outRate = p.outSpeed * (0.5 + 0.5 * power) * (windEff / p.wind);
  if (amt.pull > 0.05) s.line = Math.max(p.lineMin, s.line - p.reelSpeed * lh * amt.pull * dt);
  else s.line = Math.min(p.lineMax, s.line + outRate * (inp.line === undefined ? 1 : 0.15 + 0.85 * amt.give) * dt);

  const steer = (inp.line === undefined ? (inp.pull ? 1 : 0.4) : 0.55 + 0.45 * amt.pull) * (s.phase === 'spin' ? 0.15 : 1);
  const mag = Math.hypot(s.cmdX, s.cmdY);

  if (s.phase === 'spin') {
    // Embicada: gira devagar e desce até o jogador soltar linha ou o tempo passar.
    s.timer -= dt;
    s.heading = wrap(s.heading + dt * 4.2);
    if (s.timer <= 0 || (!inp.pull && s.timer < 0.6)) {
      s.phase = 'flying';
      s.overload = 0;
    }
  } else if (mag > 0.08) {
    const target = Math.atan2(s.cmdX, s.cmdY);
    const diff = wrap(target - s.heading);
    const maxTurn = p.turnRate * traits.agility * ctl * steer * Math.min(1, mag * 1.4) * dt;
    s.heading = wrap(s.heading + clamp(diff, -maxTurn, maxTurn));
  } else {
    // Sem comando: tende a apontar para cima (estabilidade + rabiola).
    const right = p.selfRighting * stab * (0.7 + 0.3 * traits.tail) * dt;
    s.heading = wrap(s.heading + clamp(-s.heading, -right, right));
  }

  // Assistência: perto do telhado, puxa o nariz para cima (só ajuda a não cair; não mira nem vence).
  if (env.assist > 0 && s.el < 0.3 && s.phase !== 'spin') {
    const k = env.assist * (1 - s.el / 0.3) * 2.2 * dt;
    s.heading = wrap(s.heading + clamp(-s.heading, -k, k));
  }

  // Velocidade alvo: vento × força da janela × sustentação; puxar acelera.
  const lift = p.lift * traits.lift;
  const vTarget = windEff * lift * (0.12 + 1.2 * power) * (0.7 + 0.55 * amt.pull);
  const tau = p.drag * traits.mass;
  s.speed = approach(s.speed, s.phase === 'spin' ? vTarget * 0.35 : vTarget, tau, dt);

  // Movimento na casca esférica.
  const L = Math.max(1, s.line);
  s.el += ((s.speed * Math.cos(s.heading)) / L) * dt;
  s.az += ((s.speed * Math.sin(s.heading)) / (L * Math.max(0.25, Math.cos(s.el)))) * dt;

  // Gravidade: com linha frouxa (soltando) a pipa afunda e vai com o vento.
  const slack = 0.6 - 0.35 * amt.pull;
  const sink = (p.gravity * traits.mass * slack) / Math.max(0.5, lift * (windEff / p.wind));
  s.el -= sink * (1 - 0.5 * power) * dt * (s.phase === 'spin' ? 2 : 1);
  // Rajada sacode a altura (menos com estabilidade).
  s.el += (env.gust * 0.05 * traits.windSensitivity * dt) / stab;

  // Bordas da janela: pipa perde força e escorrega de volta.
  if (Math.abs(s.az) > AZ_LIMIT) {
    s.az = Math.sign(s.az) * AZ_LIMIT;
    s.speed *= 0.97;
    s.heading = wrap(s.heading + (s.az > 0 ? -1 : 1) * 1.5 * dt);
  }
  if (s.el > EL_MAX) {
    s.el = EL_MAX;
    s.speed *= 0.96;
  }

  // Tensão (0…1): puxar + vento + posição; rajada dá picos (estabilidade amortece).
  const tTarget = clamp(0.1 + 0.32 * amt.pull - 0.06 * amt.give + 0.4 * power * (windEff / p.wind) * (0.5 + 0.5 * amt.pull) + (0.18 * Math.max(0, env.gust) * traits.windSensitivity) / stab, 0, 1.3);
  s.tension = approach(s.tension, tTarget, 0.15, dt);

  // Sobrecarga: se a tensão passa do limite por muito tempo, a pipa embica (não quebra nada).
  const limit = p.overload * traits.resistance * (0.85 + 0.3 * lh - 0.15);
  if (s.phase === 'flying' && s.tension > limit) {
    s.overload += dt;
    if (s.overload > 0.7) {
      s.phase = 'spin';
      s.timer = 1.4;
    }
  } else s.overload = Math.max(0, s.overload - dt * 0.8);

  s.wobble = Math.sin(s.airTime * (5 + traits.agility * 2)) * (0.06 + 0.12 * Math.abs(env.gust) * traits.windSensitivity) / stab;

  // Chegou no telhado: pousa e relança depois.
  if (s.el <= EL_GROUND) {
    s.el = EL_GROUND;
    s.phase = 'down';
    s.timer = 1.8;
    s.speed = 0;
  }
  const h = kiteHeight(s, p.anchorHeight);
  if (h > s.maxHeight) s.maxHeight = h;
}

/** Posição no mundo (m). Frente do jogador = −Z; o vento sopra de trás para frente. */
export function kitePosition(s: KiteState, anchor: Vec3): Vec3 {
  const ce = Math.cos(s.el);
  return {
    x: anchor.x + s.line * Math.sin(s.az) * ce,
    y: anchor.y + s.line * Math.sin(s.el),
    z: anchor.z - s.line * Math.cos(s.az) * ce,
  };
}

export const kiteHeight = (s: KiteState, anchorHeight: number) => anchorHeight + s.line * Math.sin(s.el);

/** Direção de voo no mundo (unitária). */
export function kiteVelocityDir(s: KiteState): Vec3 {
  const se = Math.sin(s.el);
  const ce = Math.cos(s.el);
  const sa = Math.sin(s.az);
  const ca = Math.cos(s.az);
  // base local: "cima" na casca e "direita" na casca
  const up = { x: -se * sa, y: ce, z: se * ca };
  const right = { x: ca, y: 0, z: sa };
  const ch = Math.cos(s.heading);
  const sh = Math.sin(s.heading);
  return { x: up.x * ch + right.x * sh, y: up.y * ch + right.y * sh, z: up.z * ch + right.z * sh };
}

export const cloneKite = (s: KiteState): KiteState => ({ ...s });
