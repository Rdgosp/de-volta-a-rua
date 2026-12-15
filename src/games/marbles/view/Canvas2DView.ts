import type { MatchEvent } from '../gameplay/MatchController';
import type { PhysicsWorld } from '../physics/world';
import { FIELD } from '../rules/field';
import { MarblesRenderer, type AimVisual } from '../render/Renderer';
import { toWorld } from '../render/background';
import type { MarblesView, ViewFrameState, ViewHost } from './types';

type Mode = 'idle' | 'aim' | 'place';

/**
 * Visualização clássica da v0.1: vista de cima em Canvas 2D com controle de estilingue.
 * Continua disponível como alternativa leve (Ajustes → Visualização).
 */
export class Canvas2DView implements MarblesView {
  readonly kind = '2d' as const;
  private renderer: MarblesRenderer;
  private mode: Mode = 'idle';
  private pointerId: number | null = null;
  private start = { x: 0, y: 0 };
  private aim: AimVisual | null = null;

  constructor(
    host: HTMLElement,
    private vh: ViewHost,
  ) {
    const params = vh.match.params;
    this.renderer = new MarblesRenderer(host, params.triangleSide);
    this.renderer.reducedEffects = vh.settings.reducedEffects;
    this.bindInput();
  }

  get debug(): boolean {
    return this.renderer.debug;
  }
  set debug(v: boolean) {
    this.renderer.debug = v;
  }

  layout(hudTop: number, hudBottom: number): void {
    this.renderer.hudTop = hudTop;
    this.renderer.hudBottom = hudBottom;
    this.renderer.resize();
  }

  setTriangleSide(side: number): void {
    this.renderer.setTriangleSide(side);
  }
  impact(x: number, y: number, i: number, kind: 'hit' | 'rock' | 'wall' | 'out'): void {
    this.renderer.impact(x, y, i, kind);
  }
  scorePop(x: number, y: number, text: string, color?: string): void {
    this.renderer.scorePop(x, y, text, color);
  }
  launchDust(x: number, y: number, angle: number, power: number): void {
    this.renderer.launchDust(x, y, angle, power);
  }
  onMatchEvent(_e: MatchEvent): void {
    /* a vista de cima não tem câmera */
  }

  frame(world: PhysicsWorld, dt: number, aim: AimVisual | null, s: ViewFrameState): void {
    this.renderer.draw(world, dt, aim, {
      placeable: s.placeable && this.mode !== 'aim',
      highlightShooter: s.highlightShooter && this.mode === 'idle',
      tri: { side: s.triSide },
    });
  }

  screenPoint(x: number, y: number) {
    return this.renderer.view ? this.renderer.toScreenPoint(x, y) : null;
  }

  destroy(): void {
    this.renderer.canvas.remove();
  }

  // ---------- entrada ----------

  private bindInput(): void {
    const cv = this.renderer.canvas;
    cv.addEventListener('pointerdown', (e) => this.onDown(e));
    cv.addEventListener('pointermove', (e) => this.onMove(e));
    cv.addEventListener('pointerup', (e) => this.onUp(e));
    cv.addEventListener('pointercancel', () => this.cancelInput());
    cv.addEventListener('lostpointercapture', (e) => {
      if (e.pointerId === this.pointerId) this.cancelInput();
    });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private local(e: PointerEvent) {
    const rect = this.renderer.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private onDown(e: PointerEvent): void {
    e.preventDefault();
    this.vh.unlockAudio();
    if (this.pointerId !== null) {
      // Segundo dedo = cancelar.
      this.cancelInput();
      this.vh.hint('Lançamento cancelado');
      return;
    }
    if (!this.vh.canAct()) return;
    const m = this.vh.match;
    const p = this.local(e);
    const w = toWorld(this.renderer.view, p.x, p.y);
    const s = m.shooter!;
    const nearShooter = Math.hypot(w.x - s.x, w.y - s.y) < s.r * 2.6;
    const onLine = Math.abs(w.y - FIELD.lineY) < 4.5 && w.x > FIELD.lineMinX - 4 && w.x < FIELD.lineMaxX + 4;
    this.pointerId = e.pointerId;
    try {
      this.renderer.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* alguns navegadores antigos */
    }
    if (m.canPlace && onLine && !nearShooter) {
      this.mode = 'place';
      this.vh.place(w.x);
      return;
    }
    this.mode = 'aim';
    this.start = p;
    this.updateAim(p);
  }

  private onMove(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    e.preventDefault();
    const p = this.local(e);
    if (this.mode === 'place') {
      const w = toWorld(this.renderer.view, p.x, p.y);
      this.vh.place(w.x);
    } else if (this.mode === 'aim') this.updateAim(p);
  }

  private onUp(e: PointerEvent): void {
    if (e.pointerId !== this.pointerId) return;
    e.preventDefault();
    const mode = this.mode;
    const aim = this.aim;
    this.pointerId = null;
    this.mode = 'idle';
    this.aim = null;
    this.vh.setAim(null);
    if (mode === 'aim' && aim && !aim.belowMin && this.vh.canAct()) {
      if (this.vh.shoot(aim.angle, aim.power)) this.vh.hint('');
    } else if (mode === 'aim') this.vh.hint('Cancelado — puxe mais para lançar');
  }

  private maxDrag(): number {
    return Math.min(170, Math.max(110, this.renderer.view.w * 0.42));
  }

  private updateAim(p: { x: number; y: number }): void {
    const dx = p.x - this.start.x;
    const dy = p.y - this.start.y;
    const dist = Math.hypot(dx, dy);
    const power = Math.min(1, dist / this.maxDrag());
    const belowMin = power < this.vh.minPower() + 0.03 || dist < 12;
    const angle = Math.atan2(-dy, -dx);
    this.aim = { owner: 'human', angle, power, belowMin, preview: this.vh.previewFor(angle, power) };
    this.vh.setAim(this.aim);
  }

  cancelInput(): void {
    if (this.pointerId !== null) {
      try {
        this.renderer.canvas.releasePointerCapture(this.pointerId);
      } catch {
        /* ignorado */
      }
    }
    this.pointerId = null;
    this.mode = 'idle';
    if (this.aim) {
      this.aim = null;
      this.vh.setAim(null);
    }
  }
}
