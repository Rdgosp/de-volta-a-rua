import type { Difficulty } from '../../../core/contracts';
import { PerninhaBrain } from '../ai/perninha';
import { buildCourse, DT, Jump, type Course, type FailReason, type JumperStats, type RowSpec } from '../physics/jump';
import { getChallenge, starsFor, type ChallengeDef } from '../rules/challenges';
import type { LeapfrogParams } from '../rules/rulesets';

/**
 * Regras de uma partida de Pula-mula (sem 3D, testável). Três jeitos de jogar com a mesma mecânica:
 *  - challenge: um desafio dos dados, até N tentativas, vale a melhor (0–3 estrelas);
 *  - duel: rodadas alternadas contra o Perninha, a fila cresce a cada rodada, soma dos pontos;
 *  - distance: a fila cresce a cada pulo certo até o primeiro erro (recorde).
 */
export type LeapfrogVariant = 'challenge' | 'duel' | 'distance';
export type Who = 'human' | 'bot';

export interface AttemptRecord {
  who: Who;
  people: number;
  success: boolean;
  score: number;
  touches: number;
  length: number;
  fail?: FailReason;
  stars: number;
}

export interface CurrentAttempt {
  who: Who;
  index: number;
  people: number;
  label: string;
  spec: RowSpec;
  course: Course;
  jump: Jump;
  brain?: PerninhaBrain;
}

export interface MatchOptions {
  variant: LeapfrogVariant;
  challengeId?: string;
  human: JumperStats;
  bot?: JumperStats;
  difficulty: Difficulty;
  assist: number;
  seed: number;
  /** Só debug: força o tamanho da fila em todas as tentativas. */
  forcePeople?: number;
}

export class LeapfrogMatch {
  readonly attempts: AttemptRecord[] = [];
  current: CurrentAttempt | null = null;
  readonly challenge: ChallengeDef | null;
  private plan: { who: Who; people: number }[] = [];
  private seq = 0;

  constructor(
    readonly params: LeapfrogParams,
    readonly opts: MatchOptions,
  ) {
    this.challenge = opts.variant === 'challenge' ? getChallenge(opts.challengeId) : null;
    if (opts.variant === 'duel') {
      params.duelRows.forEach((people, r) => {
        // alternado: quem começa troca a cada rodada
        const order: Who[] = r % 2 === 0 ? ['human', 'bot'] : ['bot', 'human'];
        for (const who of order) this.plan.push({ who, people });
      });
    }
  }

  get variant(): LeapfrogVariant {
    return this.opts.variant;
  }

  /** Total de tentativas previstas (0 = aberto, no modo distância). */
  get plannedAttempts(): number {
    if (this.variant === 'challenge') return this.params.challengeAttempts;
    if (this.variant === 'duel') return this.plan.length;
    return 0;
  }

  get over(): boolean {
    if (this.current && !this.current.jump.done) return false;
    const mine = this.attempts.filter((a) => a.who === 'human');
    if (this.variant === 'challenge') return mine.length >= this.params.challengeAttempts || mine.some((a) => a.stars === 3);
    if (this.variant === 'duel') return this.attempts.length >= this.plan.length;
    return mine.length > 0 && !mine[mine.length - 1].success;
  }

  private specFor(people: number): RowSpec {
    if (this.challenge) return this.challenge;
    const d = this.params.distance;
    if (this.variant === 'distance') return { people, spacing: d.spacing, scale: 0.82, zone: { after: 0.35, len: d.zoneLen, halfW: d.halfW } };
    return { people, spacing: 0.46, scale: 0.85, zone: { after: 0.4, len: 1.8, halfW: 0.9 } };
  }

  /** Prepara a próxima tentativa. Devolve null se a partida acabou. */
  next(): CurrentAttempt | null {
    if (this.over) {
      this.current = null;
      return null;
    }
    const idx = this.attempts.length;
    let who: Who = 'human';
    let people: number;
    let label: string;
    if (this.variant === 'duel') {
      ({ who, people } = this.plan[idx]);
      const round = Math.floor(idx / 2) + 1;
      label = `Rodada ${round}/${this.params.duelRows.length} · ${people} na fila`;
    } else if (this.variant === 'distance') {
      const d = this.params.distance;
      people = d.start + idx * d.step;
      label = `${people} na fila`;
    } else {
      people = this.challenge!.people;
      label = `Tentativa ${idx + 1}/${this.params.challengeAttempts}`;
    }
    if (this.opts.forcePeople) people = this.opts.forcePeople;
    const spec = this.specFor(people);
    const isBot = who === 'bot';
    const course = buildCourse(spec, isBot ? 0 : this.opts.assist);
    const stats = isBot ? this.opts.bot! : this.opts.human;
    const jump = new Jump(course, stats, this.params.physics, isBot ? 0 : this.opts.assist);
    const cur: CurrentAttempt = { who, index: idx, people, label, spec, course, jump };
    if (isBot) cur.brain = new PerninhaBrain(jump, this.opts.difficulty, (this.opts.seed + 7919 * ++this.seq) | 0);
    this.current = cur;
    return cur;
  }

  /** Registra a tentativa atual depois que o pulo terminou. */
  commit(): AttemptRecord | null {
    const c = this.current;
    if (!c || !c.jump.done) return null;
    const j = c.jump;
    const success = j.phase === 'landed';
    const score = success ? j.landing!.score : 0;
    const rec: AttemptRecord = {
      who: c.who,
      people: c.people,
      success,
      score,
      touches: j.touches,
      length: success ? j.landing!.length : 0,
      fail: j.fail ?? undefined,
      stars: this.challenge ? starsFor(this.challenge, success, score, j.touches) : 0,
    };
    this.attempts.push(rec);
    this.current = null;
    return rec;
  }

  total(who: Who): number {
    return this.attempts.filter((a) => a.who === who).reduce((n, a) => n + a.score, 0);
  }
  cleanJumps(who: Who): number {
    return this.attempts.filter((a) => a.who === who && a.success && a.touches === 0).length;
  }
  best(who: Who = 'human'): AttemptRecord | null {
    let b: AttemptRecord | null = null;
    for (const a of this.attempts) if (a.who === who && (!b || a.stars > b.stars || (a.stars === b.stars && a.score > b.score))) b = a;
    return b;
  }
  /** Maior fila pulada com sucesso (modo distância) e pulo mais longo. */
  maxPeople(): number {
    return this.attempts.filter((a) => a.who === 'human' && a.success).reduce((m, a) => Math.max(m, a.people), 0);
  }
  longest(): number {
    return this.attempts.filter((a) => a.who === 'human').reduce((m, a) => Math.max(m, a.length), 0);
  }

  outcome(): { outcome: 'win' | 'loss' | 'draw'; tiebreak: boolean } {
    if (this.variant === 'duel') {
      const a = this.total('human');
      const b = this.total('bot');
      if (a !== b) return { outcome: a > b ? 'win' : 'loss', tiebreak: false };
      const ca = this.cleanJumps('human');
      const cb = this.cleanJumps('bot');
      if (ca !== cb) return { outcome: ca > cb ? 'win' : 'loss', tiebreak: true };
      return { outcome: 'draw', tiebreak: false };
    }
    if (this.variant === 'challenge') return { outcome: (this.best()?.stars ?? 0) > 0 ? 'win' : 'loss', tiebreak: false };
    return { outcome: this.maxPeople() > 0 ? 'win' : 'loss', tiebreak: false };
  }
}

/**
 * Simula um pulo inteiro sem tela (testes e checagens de equilíbrio). `tapAt` = metros antes da
 * marca em que o toque acontece; `steer` mira o centro do quadrado.
 */
export function simulateJump(jump: Jump, tapAt = 0, aim = true, maxSteps = 20000): Jump {
  jump.start();
  for (let i = 0; i < maxSteps && !jump.done; i++) {
    if (jump.phase === 'run' && jump.toMark <= tapAt) jump.tap();
    if (aim && jump.phase === 'air') jump.steer = Math.max(-1, Math.min(1, (jump.course.drawnZone.x - jump.x - jump.course.wind * 0.35) * 2.2));
    jump.step(DT);
  }
  return jump;
}
