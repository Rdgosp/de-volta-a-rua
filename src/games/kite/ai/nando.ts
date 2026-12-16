import type { Difficulty } from '../../../core/contracts';
import { mulberry } from '../physics/rng';
import type { KiteInput, KiteState, Vec3 } from '../physics/kitePhysics';

/**
 * NANDO — O DONO DO CÉU. IA da pipa.
 *
 * Só usa o que o jogador também vê: a posição/altura/rumo das duas pipas e o vento sentido na linha
 * (a mesma rajada que mexe na pipa dele). Comanda pelos mesmos três controles (direção, subir/descer,
 * puxar) e passa pela mesma física. Nunca escreve no mundo: recebe uma "foto" e devolve um comando.
 */

export interface NandoProfile {
  /** Atraso de reação (s): ele age sobre uma foto desse tanto atrás. */
  reaction: number;
  /** Erro de pontaria no rumo (rad). */
  aimNoise: number;
  /** Chance de acertar a puxada no tempo certo. */
  timing: number;
  /** Quanto ele procura briga (0…1). */
  aggression: number;
  /** Altura angular que ele gosta de manter acima do jogador. */
  heightBias: number;
}

export const NANDO: Record<Difficulty, NandoProfile> = {
  easy: { reaction: 0.7, aimNoise: 0.85, timing: 0.1, aggression: 0.3, heightBias: 0 },
  normal: { reaction: 0.35, aimNoise: 0.3, timing: 0.5, aggression: 0.6, heightBias: 0.06 },
  hard: { reaction: 0.2, aimNoise: 0.14, timing: 0.75, aggression: 0.85, heightBias: 0.1 },
};

export interface KiteView {
  anchor: Vec3;
  phase: KiteState['phase'];
  az: number;
  el: number;
  heading: number;
  speed: number;
  line: number;
  pos: Vec3;
}

export interface SkySnapshot {
  t: number;
  me: KiteView;
  other: KiteView | null;
  /** Firmeza das duas (barra visível no HUD). */
  myFirmness: number;
  otherFirmness: number;
  remaining: number;
}

const wrap = (a: number) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

export class NandoBrain {
  private rand: () => number;
  private history: SkySnapshot[] = [];
  private noise = 0;
  private noiseTimer = 0;
  private pullHold = 0;
  private duty = 0;
  private mode: 'climb' | 'stalk' | 'dive' | 'recover' = 'climb';

  constructor(
    public profile: NandoProfile,
    seed: number,
  ) {
    this.rand = mulberry(seed ^ 0xa11ce);
  }

  /** Decide o comando a partir da foto (com atraso de reação). */
  decide(now: SkySnapshot, dt: number): KiteInput {
    this.history.push(now);
    while (this.history.length > 2 && now.t - this.history[0].t > this.profile.reaction) this.history.shift();
    const seen = this.history[0];
    const me = now.me; // a própria pipa ele sente sem atraso
    const other = seen.other;

    this.noiseTimer -= dt;
    if (this.noiseTimer <= 0) {
      this.noise = (this.rand() * 2 - 1) * this.profile.aimNoise;
      this.noiseTimer = 0.5 + this.rand() * 0.8;
    }

    if (me.phase === 'hand' || me.phase === 'launch') return { x: 0, y: 1, pull: true };
    if (me.phase === 'down' || me.phase === 'cut') return { x: 0, y: 0, pull: false };
    if (me.phase === 'spin') return { x: 0, y: 1, pull: false }; // solta linha para sair do giro

    // Perto do telhado ou muito baixo: sobe primeiro.
    if (me.el < 0.32) this.mode = 'recover';
    else if (this.mode === 'recover' && me.el > 0.55) this.mode = 'climb';

    let tx: number; // alvo no plano da janela (m): x = lados, y = cima
    let ty: number;
    let pull = true;
    const L = Math.max(1, me.line);
    if (this.mode === 'recover' || !other || other.phase !== 'flying') {
      // Sem adversário no ar: volta para a zona boa do vento (centro, meia altura).
      tx = -me.az * L;
      ty = (0.8 - me.el) * L;
      pull = me.line > 30 || me.el < 0.6;
      if (this.mode !== 'recover') this.mode = 'climb';
    } else {
      // Onde a outra pipa está, vista da MINHA mão (mesmo cálculo que o jogador faz de olho).
      const v = { x: other.pos.x - me.anchor.x, y: other.pos.y - me.anchor.y, z: other.pos.z - me.anchor.z };
      const d = Math.hypot(v.x, v.y, v.z) || 1;
      const el2 = Math.asin(Math.max(-1, Math.min(1, v.y / d)));
      const az2 = Math.atan2(v.x, -v.z);
      const want = this.profile.heightBias * 30 + 1.5; // metros acima
      const dx = (az2 - me.az) * L * Math.cos(me.el);
      const dyAbove = (el2 - me.el) * L + want;
      const dist = Math.hypot(other.pos.x - me.pos.x, other.pos.y - me.pos.y, other.pos.z - me.pos.z);
      const above = me.pos.y - other.pos.y;
      if (this.mode === 'dive') {
        if (dist > 16 || above < -3) this.mode = 'stalk';
      } else if (above > want * 0.6 && dist < 12 && this.rand() < this.profile.aggression * dt * 4) this.mode = 'dive';
      else this.mode = 'stalk';
      if (this.mode === 'stalk') {
        tx = dx;
        ty = dyAbove;
        // linha: igualar a distância até a outra pipa
        // linha: igualar a distância até a outra pipa (dar linha sobe/afasta, puxar aproxima e firma)
        this.duty = (this.duty + dt) % 1.2;
        pull = me.line > d + 1 || me.el < 0.42 || this.duty < 0.3;
      } else {
        tx = dx;
        ty = (el2 - me.el) * L;
        pull = dist < 6 ? this.pullHold > 0 || this.rand() < this.profile.timing * dt * 30 : true;
        if (dist < 6 && pull && this.pullHold <= 0) this.pullHold = 0.35;
      }
    }
    // Evita o topo da janela (sem vento) e as bordas.
    if (me.el > 1.1) ty = Math.min(ty, -2);
    if (Math.abs(me.az) > 1.05) tx = -Math.sign(me.az) * 4;
    let target = Math.atan2(tx, ty);
    this.pullHold = Math.max(0, this.pullHold - dt);
    target = wrap(target + this.noise);
    void wrap;
    return { x: Math.sin(target), y: Math.cos(target), pull };
  }
}
