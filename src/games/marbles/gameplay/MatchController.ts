import type { MatchConfiguration, MatchParticipant, MatchResult } from '../../../core/contracts';
import { DEFAULT_PHYSICS, type PhysicsConfig } from '../physics/config';
import { PhysicsWorld, type Body, type PhysicsEvent } from '../physics/world';
import { FIELD, insideTriangle, rackPositions, triangleVertices, type Vec } from '../rules/field';
import type { MarblesRuleParams } from '../rules/rulesets';
import { getMarble } from '../equipment/catalog';
import { applyHandling, launchProfile, rng, speedForPower, type LaunchProfile } from './launch';

export type MatchPhase = 'aiming' | 'rolling' | 'finished';

export type ShotEndReason = 'continue' | 'miss' | 'shooter-out' | 'shooter-in-triangle' | 'max-shots' | 'tiebreak-shot';

export type MatchEvent =
  | { type: 'turn-start'; player: string; shot: number; fromLine: boolean }
  | { type: 'launch'; player: string; power: number }
  | { type: 'scored'; player: string; targetId: string; x: number; y: number; total: number }
  | { type: 'shot-end'; player: string; reason: ShotEndReason; scored: number }
  | { type: 'last-round' }
  | { type: 'tiebreak-start'; round: number }
  | { type: 'finished'; result: MatchResult }
  | { type: 'physics'; e: PhysicsEvent };

export interface MatchSnapshot {
  v: 1;
  configId: string;
  bodies: Body[];
  scores: Record<string, number>;
  tbScores: Record<string, number>;
  turnIndex: number;
  shotInTurn: number;
  turnsTaken: Record<string, number>;
  clock: number;
  lastRound: boolean;
  tiebreak: boolean;
  tbRound: number;
  scoredIds: string[];
  shooterOnLine: boolean;
  elapsed: number;
  stats: Record<string, number>;
  rackSerial: number;
}

/**
 * Lógica pura de uma partida de Triângulo Arcade (sem DOM).
 * Recebe MatchConfiguration e produz MatchResult. Não conhece moedas nem XP.
 */
export class MatchController {
  readonly world: PhysicsWorld;
  readonly params: MarblesRuleParams;
  readonly players: MatchParticipant[];
  readonly profiles: Record<string, LaunchProfile>;
  readonly human: MatchParticipant;
  tri: [Vec, Vec, Vec];
  phase: MatchPhase = 'aiming';
  scores: Record<string, number> = {};
  tbScores: Record<string, number> = {};
  turnIndex = 0;
  shotInTurn = 0;
  turnsTaken: Record<string, number> = {};
  /** Segundos restantes no relógio de jogo. */
  clock: number;
  lastRound = false;
  tiebreak = false;
  tbRound = 0;
  scoredIds = new Set<string>();
  shooterOnLine = true;
  elapsed = 0;
  result: MatchResult | null = null;
  stats: Record<string, number> = { shots: 0, botShots: 0, bestShot: 0, hits: 0, maxImpact: 0 };
  private listeners: ((e: MatchEvent) => void)[] = [];
  private shotScored = 0;
  private accumulator = 0;
  private rackSerial = 0;
  private rand: () => number;

  constructor(public config: MatchConfiguration, physics: PhysicsConfig = DEFAULT_PHYSICS) {
    this.params = config.ruleset.params as unknown as MarblesRuleParams;
    this.players = config.participants;
    this.human = this.players.find((p) => p.kind === 'human') ?? this.players[0];
    this.rand = rng(config.seed);
    this.world = new PhysicsWorld({ ...physics }, FIELD);
    this.tri = triangleVertices(FIELD.triangleCenter, this.params.triangleSide);
    this.clock = this.params.matchSeconds;
    this.profiles = {};
    for (const p of this.players) {
      const eq = getMarble(p.equipmentId) ?? getMarble('marble-common')!;
      this.profiles[p.id] = launchProfile(p.attributes, eq.traits, this.world.cfg);
      this.scores[p.id] = 0;
      this.tbScores[p.id] = 0;
      this.turnsTaken[p.id] = 0;
    }
    for (const r of FIELD.rocks) this.world.add({ id: `rock-${r.x}-${r.y}`, kind: 'rock', x: r.x, y: r.y, r: r.r, m: 1, look: 'rock' });
    this.rack(this.params.targetCount);
    this.placeShooter((FIELD.lineMinX + FIELD.lineMaxX) / 2);
  }

  on(fn: (e: MatchEvent) => void): () => void {
    this.listeners.push(fn);
    return () => (this.listeners = this.listeners.filter((l) => l !== fn));
  }
  private emit(e: MatchEvent): void {
    for (const l of this.listeners) l(e);
  }

  get current(): MatchParticipant {
    return this.players[this.turnIndex % this.players.length];
  }
  get other(): MatchParticipant {
    return this.players[(this.turnIndex + 1) % this.players.length];
  }
  get shooter(): Body | undefined {
    return this.world.get('shooter');
  }
  get remainingTargets(): Body[] {
    return this.world.bodies.filter((b) => b.kind === 'target' && b.active && !this.scoredIds.has(b.id));
  }
  get canPlace(): boolean {
    return this.phase === 'aiming' && this.shooterOnLine && this.params.allowLinePlacement && !this.tiebreak;
  }
  get maxShots(): number {
    return this.tiebreak ? 1 : this.params.continueOnScore ? this.params.maxShotsPerTurn : 1;
  }

  private rack(count: number): void {
    this.world.bodies = this.world.bodies.filter((b) => b.kind !== 'target');
    this.rackSerial++;
    const looks = ['t-blue', 't-amber', 't-green', 't-red', 't-clear', 't-violet', 't-teal', 't-honey', 't-rose'];
    rackPositions(count, FIELD.triangleCenter, FIELD.targetRadius).forEach((p, i) => {
      this.world.add({ id: `t${this.rackSerial}-${i}`, kind: 'target', x: p.x, y: p.y, r: FIELD.targetRadius, m: 1, look: looks[(i + this.rackSerial) % looks.length] });
    });
  }

  /** Posiciona a atiradora do jogador da vez na linha de lançamento. */
  placeShooter(x: number): void {
    const p = this.current;
    const prof = this.profiles[p.id];
    const eq = getMarble(p.equipmentId);
    const clamped = Math.max(FIELD.lineMinX, Math.min(FIELD.lineMaxX, x));
    this.world.remove('shooter');
    this.world.add({ id: 'shooter', kind: 'shooter', x: clamped, y: FIELD.lineY, r: prof.radius, m: prof.mass, look: eq?.look ?? 'common', owner: p.id });
    this.shooterOnLine = true;
  }

  /** Reposiciona na linha (somente antes do primeiro tiro da vez, se as regras permitirem). */
  moveOnLine(x: number): boolean {
    if (!this.canPlace) return false;
    const s = this.shooter;
    if (!s) return false;
    s.x = Math.max(FIELD.lineMinX, Math.min(FIELD.lineMaxX, x));
    return true;
  }

  /**
   * Lança a atiradora. `angle` em radianos (direção do movimento), `power` 0–1.
   * Retorna false se o lançamento for inválido (fora de hora ou força mínima).
   */
  shoot(playerId: string, angle: number, power: number, rand: () => number = this.rand): boolean {
    if (this.phase !== 'aiming' || this.current.id !== playerId) return false;
    const prof = this.profiles[playerId];
    if (!(power >= prof.minPower) || !Number.isFinite(angle)) return false;
    const s = this.shooter;
    if (!s) return false;
    const h = applyHandling(prof, angle, power, rand);
    const v = speedForPower(prof, h.power);
    s.vx = Math.cos(h.angle) * v;
    s.vy = Math.sin(h.angle) * v;
    this.world.beginShot();
    this.phase = 'rolling';
    this.shotScored = 0;
    this.stats[this.current.kind === 'human' ? 'shots' : 'botShots']++;
    this.emit({ type: 'launch', player: playerId, power: h.power });
    return true;
  }

  /** Avança o tempo real `dtSec` (com acumulador de passo fixo). */
  update(dtSec: number): void {
    if (this.phase === 'finished') return;
    const dt = Math.min(dtSec, 0.1); // evita espiral após travamentos
    this.elapsed += dt;
    if (!this.lastRound && !this.tiebreak) {
      this.clock = Math.max(0, this.clock - dt);
      if (this.clock === 0) {
        this.lastRound = true;
        this.emit({ type: 'last-round' });
        // Se a vez acabou de começar e ainda ninguém lançou nesta rodada… a rodada continua até equalizar.
      }
    }
    if (this.phase !== 'rolling') return;
    this.accumulator += dt;
    const fixed = this.world.cfg.dt;
    while (this.accumulator >= fixed && this.phase === 'rolling') {
      this.accumulator -= fixed;
      this.world.step();
      for (const e of this.world.drainEvents()) {
        if (e.type === 'hit') {
          this.stats.hits++;
          this.stats.maxImpact = Math.max(this.stats.maxImpact, e.intensity);
        }
        this.emit({ type: 'physics', e });
      }
      if (this.world.isAtRest()) this.resolveShot();
    }
  }

  /** Avança a simulação até o fim da jogada atual (testes / pular animação). */
  fastForward(): void {
    let guard = 0;
    while (this.phase === 'rolling' && guard++ < 20000) this.update(this.world.cfg.dt);
  }

  private resolveShot(): void {
    this.accumulator = 0;
    const player = this.current;
    const board = this.tiebreak ? this.tbScores : this.scores;
    // Pontuação: alvo cujo centro está fora do triângulo (ou fora do campo) e ainda não pontuou.
    for (const t of this.world.bodies) {
      if (t.kind !== 'target' || this.scoredIds.has(t.id)) continue;
      if (!t.active || !insideTriangle(t, this.tri)) {
        this.scoredIds.add(t.id);
        board[player.id] += 1;
        this.shotScored++;
        this.emit({ type: 'scored', player: player.id, targetId: t.id, x: t.x, y: t.y, total: board[player.id] });
      }
    }
    // Bolinhas conquistadas saem do chão (vão para o bolso de quem tirou).
    this.world.bodies = this.world.bodies.filter((b) => !(b.kind === 'target' && this.scoredIds.has(b.id)));
    if (player.id === this.human.id) this.stats.bestShot = Math.max(this.stats.bestShot, this.shotScored);

    const s = this.shooter;
    let reason: ShotEndReason;
    this.shotInTurn++;
    if (!s || !s.active) reason = 'shooter-out';
    else if (this.params.shooterInTriangleEndsTurn && insideTriangle(s, this.tri)) reason = 'shooter-in-triangle';
    else if (this.tiebreak) reason = 'tiebreak-shot';
    else if (this.shotScored === 0) reason = 'miss';
    else if (this.shotInTurn >= this.maxShots) reason = 'max-shots';
    else reason = 'continue';
    this.emit({ type: 'shot-end', player: player.id, reason, scored: this.shotScored });

    if (reason === 'continue' && this.remainingTargets.length > 0 && !this.isDecided()) {
      this.phase = 'aiming';
      this.shooterOnLine = false;
      this.emit({ type: 'turn-start', player: player.id, shot: this.shotInTurn, fromLine: false });
      return;
    }
    this.endTurn();
  }

  /** Resultado matematicamente irreversível ou todas as bolinhas conquistadas. */
  isDecided(): boolean {
    const remaining = this.remainingTargets.length;
    const vals = this.players.map((p) => (this.tiebreak ? this.tbScores : this.scores)[p.id]);
    const diff = Math.abs(vals[0] - vals[1]);
    if (this.tiebreak) return false; // desempate decide-se ao fim de cada rodada
    return remaining === 0 || diff > remaining;
  }

  private endTurn(): void {
    const player = this.current;
    this.turnsTaken[player.id]++;
    const roundComplete = this.players.every((p) => this.turnsTaken[p.id] === this.turnsTaken[player.id]);

    if (this.tiebreak) {
      if (roundComplete) {
        const [a, b] = this.players.map((p) => this.tbScores[p.id]);
        if (a !== b || this.tbRound >= this.params.tiebreakMaxRounds) return this.finish();
        this.tbRound++;
        if (this.remainingTargets.length === 0) this.rack(this.params.tiebreakTargets);
        this.emit({ type: 'tiebreak-start', round: this.tbRound });
      }
      return this.nextTurn();
    }

    if (this.isDecided()) return this.endRegulation();
    if (this.lastRound && roundComplete) return this.endRegulation();
    this.nextTurn();
  }

  private endRegulation(): void {
    const [a, b] = this.players.map((p) => this.scores[p.id]);
    if (a === b) {
      this.tiebreak = true;
      this.tbRound = 1;
      this.scoredIds.clear();
      this.rack(this.params.tiebreakTargets);
      for (const p of this.players) this.turnsTaken[p.id] = 0;
      this.turnIndex = -1; // nextTurn → jogador 0 começa
      this.emit({ type: 'tiebreak-start', round: 1 });
      return this.nextTurn();
    }
    this.finish();
  }

  private nextTurn(): void {
    this.turnIndex++;
    this.shotInTurn = 0;
    this.phase = 'aiming';
    this.placeShooter((FIELD.lineMinX + FIELD.lineMaxX) / 2);
    this.emit({ type: 'turn-start', player: this.current.id, shot: 0, fromLine: true });
  }

  private finish(): void {
    this.phase = 'finished';
    const h = this.human.id;
    const opp = this.players.find((p) => p.id !== h)!.id;
    const main = this.scores[h] - this.scores[opp];
    const tb = this.tbScores[h] - this.tbScores[opp];
    const outcome = main > 0 ? 'win' : main < 0 ? 'loss' : tb > 0 ? 'win' : tb < 0 ? 'loss' : 'draw';
    this.result = {
      matchId: this.config.matchId,
      gameId: 'marbles',
      mode: this.config.mode,
      rulesetId: this.config.ruleset.id,
      rulesetVersion: this.config.ruleset.version,
      outcome,
      scores: { ...this.scores },
      durationMs: Math.round(this.elapsed * 1000),
      stats: { ...this.stats, tiebreakHuman: this.tbScores[h], tiebreakBot: this.tbScores[opp] },
      tiebreak: this.tiebreak,
      finishedAt: Date.now(),
    };
    this.emit({ type: 'finished', result: this.result });
  }

  /** Estado salvo entre jogadas para retomar a partida após recarregar a página. */
  snapshot(): MatchSnapshot {
    return {
      v: 1,
      configId: this.config.matchId,
      bodies: this.world.bodies.map((b) => ({ ...b })),
      scores: { ...this.scores },
      tbScores: { ...this.tbScores },
      turnIndex: this.turnIndex,
      shotInTurn: this.shotInTurn,
      turnsTaken: { ...this.turnsTaken },
      clock: this.clock,
      lastRound: this.lastRound,
      tiebreak: this.tiebreak,
      tbRound: this.tbRound,
      scoredIds: [...this.scoredIds],
      shooterOnLine: this.shooterOnLine,
      elapsed: this.elapsed,
      stats: { ...this.stats },
      rackSerial: this.rackSerial,
    };
  }

  restore(s: MatchSnapshot): void {
    if (s.configId !== this.config.matchId) throw new Error('Snapshot de outra partida');
    this.world.bodies = s.bodies.map((b) => ({ ...b, vx: 0, vy: 0 }));
    Object.assign(this.scores, s.scores);
    Object.assign(this.tbScores, s.tbScores);
    Object.assign(this.turnsTaken, s.turnsTaken);
    Object.assign(this.stats, s.stats);
    this.turnIndex = s.turnIndex;
    this.shotInTurn = s.shotInTurn;
    this.clock = s.clock;
    this.lastRound = s.lastRound;
    this.tiebreak = s.tiebreak;
    this.tbRound = s.tbRound;
    this.scoredIds = new Set(s.scoredIds);
    this.shooterOnLine = s.shooterOnLine;
    this.elapsed = s.elapsed;
    this.rackSerial = s.rackSerial;
    this.phase = 'aiming';
    if (!this.shooter) this.placeShooter((FIELD.lineMinX + FIELD.lineMaxX) / 2);
  }
}
