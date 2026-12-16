import type { Difficulty } from '../../../core/contracts';
import { mulberry } from '../../kite/physics/rng';
import type { Jump } from '../physics/jump';

/**
 * Perninha — o adversário do Duelo. Joga com a MESMA classe de pulo, os mesmos limites e só o que
 * o jogador vê (a marca, a fila e o quadrado). Não lê o futuro do mundo: a cada passo decide
 * "toco agora?" e "para que lado arrasto?" com erro humano por dificuldade.
 */
export interface PerninhaProfile {
  /** Erro típico no ponto do toque (m) e tendência (+ = toca cedo). */
  tapNoise: number;
  tapBias: number;
  /** Atraso de reação no ar (s) e erro de mira lateral (m). */
  reaction: number;
  aimNoise: number;
}

export const PERNINHA: Record<Difficulty, PerninhaProfile> = {
  easy: { tapNoise: 0.38, tapBias: 0.12, reaction: 0.3, aimNoise: 0.35 },
  normal: { tapNoise: 0.2, tapBias: 0.05, reaction: 0.2, aimNoise: 0.18 },
  hard: { tapNoise: 0.09, tapBias: 0.02, reaction: 0.12, aimNoise: 0.08 },
};

export class PerninhaBrain {
  private rnd: () => number;
  private tapAt: number;
  private aimX: number;
  private airT = 0;
  constructor(
    private jump: Jump,
    difficulty: Difficulty,
    seed: number,
  ) {
    const pr = PERNINHA[difficulty];
    this.rnd = mulberry(seed);
    // ponto (m antes da marca) em que ele resolve tocar
    this.tapAt = pr.tapBias + this.gauss() * pr.tapNoise;
    this.aimX = jump.course.drawnZone.x + this.gauss() * pr.aimNoise;
    this.profile = pr;
  }
  private profile: PerninhaProfile;

  private gauss(): number {
    const u = Math.max(1e-6, this.rnd());
    const v = this.rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  /** Chamado uma vez por passo, antes de jump.step(). Só usa tap() e steer, como o jogador. */
  control(dt: number): void {
    const j = this.jump;
    if (j.phase === 'run') {
      if (j.toMark <= this.tapAt) j.tap();
      return;
    }
    if (j.phase !== 'air') return;
    this.airT += dt;
    if (this.airT < this.profile.reaction) return;
    // compensa o vento que ele sente e mira o centro do quadrado
    const err = this.aimX - j.x - j.course.wind * 0.35;
    j.steer = Math.max(-1, Math.min(1, err * 2.2));
  }
}
