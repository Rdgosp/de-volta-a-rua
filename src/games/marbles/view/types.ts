import type { PlayerSettings } from '../../../core/contracts';
import type { AimPreview } from '../gameplay/aimPreview';
import type { MatchController, MatchEvent } from '../gameplay/MatchController';
import type { PhysicsWorld } from '../physics/world';
import type { AimVisual } from '../render/Renderer';

/**
 * Contrato entre a partida (MarblesScene + MatchController + bot) e uma forma de mostrá-la.
 *
 * A partida é a mesma para qualquer visualização: física planar determinística, regras, turnos,
 * bot, recompensas. A visualização só desenha o estado e traduz gestos em INTENÇÕES
 * (mudar de lugar, mirar, lançar, cancelar). Ela nunca altera corpos da física diretamente:
 * tudo passa pelo `ViewHost`, que aplica as regras (ex.: só muda de lugar quando `canPlace`).
 */
export interface ViewHost {
  readonly match: MatchController;
  readonly settings: PlayerSettings;
  /** Pode o jogador humano agir agora? (vez dele, sem pausa, sem tutorial aberto, fase de mira) */
  canAct(): boolean;
  /** Atualiza (ou limpa) a mira do jogador humano. */
  setAim(aim: AimVisual | null): void;
  /** Linha de mira curta para o ângulo/força informados (mesma regra da visão 2D). */
  previewFor(angle: number, power: number): AimPreview | null;
  /** Força mínima (0–1) abaixo da qual soltar é cancelar. */
  minPower(): number;
  /** Pede para mudar o ponto de lançamento na linha. Ignorado se a regra não permitir. */
  place(x: number): void;
  /** Lança. Devolve false se o lançamento não for permitido. */
  shoot(angle: number, power: number): boolean;
  hint(text: string): void;
  unlockAudio(): void;
}

export interface ViewFrameState {
  placeable: boolean;
  highlightShooter: boolean;
  triSide: number;
  paused: boolean;
}

export interface MarblesView {
  readonly kind: '2d' | '3d';
  debug: boolean;
  /** Espaço ocupado pelo HUD em cima/embaixo (px CSS). */
  layout(hudTop: number, hudBottom: number): void;
  setTriangleSide(side: number): void;
  impact(x: number, y: number, intensity: number, kind: 'hit' | 'rock' | 'wall' | 'out'): void;
  scorePop(x: number, y: number, text: string, color?: string): void;
  launchDust(x: number, y: number, angle: number, power: number): void;
  /** Eventos da partida (troca de vez, fim de jogada…) para câmera e animações. */
  onMatchEvent(e: MatchEvent): void;
  /** Cancela qualquer gesto em andamento (pausa, fim de partida). */
  cancelInput(): void;
  frame(world: PhysicsWorld, dt: number, aim: AimVisual | null, state: ViewFrameState): void;
  /** Mundo → ponto na tela (px CSS), ou null se fora de vista. */
  screenPoint(x: number, y: number): { x: number; y: number } | null;
  destroy(): void;
}

export type ViewFactory = (host: HTMLElement, viewHost: ViewHost) => MarblesView | Promise<MarblesView>;
