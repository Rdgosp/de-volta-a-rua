import type { Difficulty } from '../../../core/contracts';
import type { MatchController } from '../gameplay/MatchController';
import { powerForSpeed, rollDistance, speedForPower, type LaunchProfile } from '../gameplay/launch';
import { FIELD, insideTriangle, signedDistanceToTriangle } from '../rules/field';
import type { PhysicsWorld } from '../physics/world';

/**
 * JUNINHO — o craque das bolinhas de gude da rua.
 *
 * Como ele pensa (sem trapacear):
 * 1. Lê a posição das bolinhas (a mesma informação que o jogador vê).
 * 2. Gera candidatos de jogada pelo método da "bola fantasma": onde a atiradora precisa encostar
 *    para empurrar cada alvo para fora do triângulo, e com que força.
 * 3. Imagina o resultado dos melhores candidatos com a mesma física do jogo (como um jogador
 *    experiente imagina a jogada). Quanto maior a dificuldade, mais jogadas ele imagina.
 * 4. Executa com erro humano de direção e força, conforme a dificuldade. Depois do lançamento
 *    a física é exatamente a mesma do jogador — e o desvio natural da bolinha também se aplica.
 */
export interface BotPersona {
  name: string;
  /** Desvio-padrão de execução: ângulo (graus) e força (fração). */
  aimNoiseDeg: number;
  powerNoise: number;
  /** Quantos candidatos ele "imagina" com simulação (0 = só intuição). */
  simulations: number;
  /** Posições testadas na linha de lançamento. */
  linePositions: number;
  /** Tiros exploratórios (tabelas, colisões indiretas). */
  exploratory: number;
  /** Chance de escolher uma jogada boa mas não a melhor. */
  sloppiness: number;
  thinkMs: [number, number];
}

export const BOT_PERSONAS: Record<Difficulty, BotPersona> = {
  easy: { name: 'Juninho', aimNoiseDeg: 4.2, powerNoise: 0.14, simulations: 0, linePositions: 1, exploratory: 0, sloppiness: 0.5, thinkMs: [700, 1300] },
  normal: { name: 'Juninho', aimNoiseDeg: 1.6, powerNoise: 0.06, simulations: 10, linePositions: 5, exploratory: 0, sloppiness: 0.2, thinkMs: [800, 1400] },
  hard: { name: 'Juninho', aimNoiseDeg: 0.6, powerNoise: 0.03, simulations: 26, linePositions: 9, exploratory: 14, sloppiness: 0, thinkMs: [900, 1500] },
};

export interface BotPlan {
  placeX: number | null;
  angle: number;
  power: number;
  /** Ponto de contato pretendido (para debug). */
  aimAt?: { x: number; y: number };
  expected: number;
  candidatesEvaluated: number;
}

interface Candidate {
  placeX: number | null;
  sx: number;
  sy: number;
  angle: number;
  power: number;
  heuristic: number;
  aimAt?: { x: number; y: number };
}

function gauss(rand: () => number): number {
  // Box–Muller
  const u = Math.max(1e-9, rand());
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Avalia o resultado imaginado de uma jogada. */
export function scoreOutcome(match: MatchController, world: PhysicsWorld): number {
  let scored = 0;
  for (const t of world.bodies) {
    if (t.kind !== 'target' || match.scoredIds.has(t.id)) continue;
    if (!t.active || !insideTriangle(t, match.tri)) scored++;
  }
  const s = world.get('shooter');
  let v = scored * 10;
  if (!s || !s.active) v -= 7;
  else if (insideTriangle(s, match.tri)) v -= 8;
  else if (scored > 0) {
    // Bônus por terminar perto de alvos restantes (próxima tacada mais fácil).
    const rest = world.bodies.filter((b) => b.kind === 'target' && b.active && insideTriangle(b, match.tri));
    if (rest.length) {
      const d = Math.min(...rest.map((b) => Math.hypot(b.x - s.x, b.y - s.y)));
      v += Math.max(0, 3 - d / 12);
    }
  }
  return v;
}

/** Caminho livre entre a atiradora e o ponto de contato (ignorando o alvo). */
function pathClear(world: PhysicsWorld, sx: number, sy: number, cx: number, cy: number, sr: number, ignore: string): boolean {
  const dx = cx - sx;
  const dy = cy - sy;
  const len = Math.hypot(dx, dy) || 1;
  for (const b of world.bodies) {
    if (!b.active || b.id === ignore || b.id === 'shooter') continue;
    const t = Math.max(0, Math.min(1, ((b.x - sx) * dx + (b.y - sy) * dy) / (len * len)));
    const px = sx + dx * t;
    const py = sy + dy * t;
    if (Math.hypot(b.x - px, b.y - py) < b.r + sr - 0.05) return false;
  }
  return true;
}

export function generateCandidates(match: MatchController, prof: LaunchProfile, persona: BotPersona, rand: () => number): Candidate[] {
  const world = match.world;
  const shooter = match.shooter!;
  const targets = match.remainingTargets;
  const cfg = world.cfg;
  const out: Candidate[] = [];
  const positions: (number | null)[] = [];
  if (match.canPlace && persona.linePositions > 1) {
    for (let i = 0; i < persona.linePositions; i++) positions.push(FIELD.lineMinX + ((FIELD.lineMaxX - FIELD.lineMinX) * i) / (persona.linePositions - 1));
  } else positions.push(null);

  const c = FIELD.triangleCenter;
  const e = cfg.restitution;
  for (const px of positions) {
    const sx = px ?? shooter.x;
    const sy = px === null ? shooter.y : FIELD.lineY;
    for (const t of targets) {
      // Duas direções de empurrão: em linha reta a partir da atiradora e radial a partir do centro.
      const dirs = [
        { x: t.x - sx, y: t.y - sy },
        { x: t.x - c.x, y: t.y - c.y },
      ];
      for (const d0 of dirs) {
        const dl = Math.hypot(d0.x, d0.y);
        if (dl < 1e-3) continue;
        const dx = d0.x / dl;
        const dy = d0.y / dl;
        const contactX = t.x - dx * (t.r + shooter.r);
        const contactY = t.y - dy * (t.r + shooter.r);
        const ax = contactX - sx;
        const ay = contactY - sy;
        const dist = Math.hypot(ax, ay);
        if (dist < 0.5) continue;
        const cos = (ax * dx + ay * dy) / dist;
        if (cos < 0.35) continue; // corte fino demais
        // Distância que o alvo precisa percorrer para sair do triângulo (+ folga).
        let exit = 0;
        for (let k = 0; k < 60; k++) {
          exit += 0.75;
          if (signedDistanceToTriangle({ x: t.x + dx * exit, y: t.y + dy * exit }, match.tri) > 2.2) break;
        }
        const vt = Math.sqrt(2 * (cfg.friction + cfg.linearDamping * 10) * exit) * 1.15;
        const transfer = ((1 + e) * prof.mass) / (prof.mass + t.m);
        const vi = vt / Math.max(0.2, transfer * cos);
        const v0 = Math.sqrt(vi * vi + 2 * (cfg.friction + cfg.linearDamping * vi * 0.6) * dist);
        if (v0 > prof.maxSpeed * 1.02) continue;
        const power = powerForSpeed(prof, v0);
        if (!pathClear(world, sx, sy, contactX, contactY, shooter.r, t.id)) continue;
        const heuristic = cos * 6 - dist / 25 - exit / 20 + (rollDistance(v0, cfg) < 140 ? 0 : -2);
        out.push({ placeX: px, sx, sy, angle: Math.atan2(ay, ax), power: Math.max(prof.minPower + 0.02, power), heuristic, aimAt: { x: contactX, y: contactY } });
      }
    }
  }
  // Tiros exploratórios (força alta no bolo, colisões indiretas).
  for (let i = 0; i < persona.exploratory; i++) {
    const px = positions[Math.floor(rand() * positions.length)];
    const sx = px ?? shooter.x;
    const sy = px === null ? shooter.y : FIELD.lineY;
    const tx = c.x + (rand() - 0.5) * 12;
    const ty = c.y + (rand() - 0.5) * 10;
    out.push({ placeX: px, sx, sy, angle: Math.atan2(ty - sy, tx - sx), power: 0.55 + rand() * 0.45, heuristic: -1 });
  }
  if (out.length === 0) {
    // Sem caminho limpo: mira no centro do triângulo com força média.
    out.push({ placeX: null, sx: shooter.x, sy: shooter.y, angle: Math.atan2(c.y - shooter.y, c.x - shooter.x), power: 0.7, heuristic: -5 });
  }
  return out.sort((a, b) => b.heuristic - a.heuristic);
}

export function planShot(match: MatchController, difficulty: Difficulty, rand: () => number = Math.random): BotPlan {
  const persona = BOT_PERSONAS[difficulty];
  const prof = match.profiles[match.current.id];
  const cands = generateCandidates(match, prof, persona, rand);
  let pool: { c: Candidate; value: number }[];
  let evaluated = 0;
  if (persona.simulations === 0) {
    // Intuição: escolhe entre as três primeiras com base na heurística.
    pool = cands.slice(0, 3).map((c) => ({ c, value: c.heuristic }));
  } else {
    const toSim: Candidate[] = [];
    const top = cands.filter((c) => c.heuristic > -1).slice(0, persona.simulations);
    for (const c of top) {
      toSim.push(c);
      if (difficulty === 'hard') {
        toSim.push({ ...c, power: Math.min(1, c.power * 1.12) }, { ...c, power: c.power * 0.92 });
      }
    }
    toSim.push(...cands.filter((c) => c.heuristic === -1));
    pool = toSim.map((c) => {
      evaluated++;
      return { c, value: simulate(match, prof, c) };
    });
  }
  pool.sort((a, b) => b.value - a.value);
  let pick = pool[0];
  if (pool.length > 1 && rand() < persona.sloppiness) pick = pool[1 + Math.floor(rand() * Math.min(2, pool.length - 1))];
  const c = pick.c;
  return {
    placeX: c.placeX,
    angle: c.angle + (gauss(rand) * persona.aimNoiseDeg * Math.PI) / 180,
    power: Math.max(prof.minPower + 0.02, Math.min(1, c.power * (1 + gauss(rand) * persona.powerNoise))),
    aimAt: c.aimAt,
    expected: pick.value,
    candidatesEvaluated: evaluated,
  };
}

/** Imagina a jogada numa cópia do mundo (mesma física; sem o desvio aleatório). */
function simulate(match: MatchController, prof: LaunchProfile, c: Candidate): number {
  const w = match.world.clone();
  const s = w.get('shooter')!;
  s.x = c.sx;
  s.y = c.sy;
  const v = speedForPower(prof, c.power);
  s.vx = Math.cos(c.angle) * v;
  s.vy = Math.sin(c.angle) * v;
  w.beginShot();
  w.runUntilRest(1400);
  w.events = [];
  return scoreOutcome(match, w);
}
