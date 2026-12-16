/**
 * Dois joysticks virtuais com o MESMO padrão nas três brincadeiras (tela deitada):
 *
 *  - ESQUERDO = DIREÇÃO (sempre): para onde mirar, virar ou se desviar.
 *  - DIREITO  = FORÇA (sempre): quanto puxar, quanta linha, quanta corrida.
 *
 * Cada lado ocupa a metade de baixo da sua beirada da tela. O joystick é "flutuante": nasce onde o
 * dedo encosta, então não precisa achar o botão. Soltar o dedo devolve o pino ao centro e avisa
 * quem usa (`onRelease`), com o último valor — é assim que a Bolinha lança e a Pula-mula pula.
 *
 * Este módulo só LÊ dedos e devolve números (−1…1). Não sabe nada de física nem de regra.
 */

export type StickSide = 'left' | 'right';
export type StickAxis = 'x' | 'y' | 'xy';

export interface StickState {
  /** −1 (esquerda) … 1 (direita). */
  x: number;
  /** −1 (para baixo / para trás) … 1 (para cima / para a frente). */
  y: number;
  active: boolean;
}

export interface StickSpec {
  label: string;
  /** Eixos que valem: o outro fica sempre em 0 (deixa o comando mais fácil). */
  axis: StickAxis;
  /** Texto pequeno de ajuda embaixo do rótulo. */
  hint?: string;
}

export interface DualSticksOptions {
  left: StickSpec;
  right: StickSpec;
  onPress?: (side: StickSide) => void;
  onRelease?: (side: StickSide, last: StickState) => void;
  /** Dedos que começam em cima destes elementos não viram joystick. */
  ignore?: string;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/** Converte o deslocamento do dedo (px) num valor de joystick, respeitando o eixo e o círculo. */
export function stickValue(dx: number, dy: number, radius: number, axis: StickAxis): { x: number; y: number } {
  let x = axis === 'y' ? 0 : dx / radius;
  let y = axis === 'x' ? 0 : -dy / radius;
  const m = Math.hypot(x, y);
  if (m > 1) {
    x /= m;
    y /= m;
  }
  // zona morta pequena: um dedo apoiado não mexe nada
  const dead = 0.08;
  const fix = (v: number) => (Math.abs(v) < dead ? 0 : Math.sign(v) * ((Math.abs(v) - dead) / (1 - dead)));
  return { x: clamp(fix(x), -1, 1), y: clamp(fix(y), -1, 1) };
}

interface Pad {
  side: StickSide;
  spec: StickSpec;
  zone: HTMLElement;
  base: HTMLElement;
  knob: HTMLElement;
  label: HTMLElement;
  hint: HTMLElement;
  state: StickState;
  pointer: number | null;
  ox: number;
  oy: number;
}

export class DualSticks {
  readonly el: HTMLElement;
  private pads: Record<StickSide, Pad>;
  private enabled = true;

  constructor(
    host: HTMLElement,
    private opts: DualSticksOptions,
  ) {
    this.el = document.createElement('div');
    this.el.className = 'dual-sticks';
    this.el.dataset.testid = 'dual-sticks';
    this.pads = { left: this.makePad('left', opts.left), right: this.makePad('right', opts.right) };
    host.appendChild(this.el);
  }

  get left(): StickState {
    return this.pads.left.state;
  }
  get right(): StickState {
    return this.pads.right.state;
  }

  /** Troca o que cada joystick faz (ex.: a Bolinha mostra "andar" quando pode mudar de lugar). */
  setSpec(side: StickSide, spec: Partial<StickSpec>): void {
    const p = this.pads[side];
    p.spec = { ...p.spec, ...spec };
    p.label.textContent = p.spec.label;
    p.hint.textContent = p.spec.hint ?? '';
    p.zone.dataset.axis = p.spec.axis;
  }

  /** Desliga (pausa, vez do outro). Solta qualquer dedo sem disparar `onRelease`. */
  setEnabled(on: boolean): void {
    if (this.enabled === on) return;
    this.enabled = on;
    this.el.classList.toggle('off', !on);
    if (!on) this.reset();
  }

  /** Destaca um lado (o tutorial aponta qual joystick usar). */
  highlight(side: StickSide | null): void {
    for (const s of ['left', 'right'] as StickSide[]) this.pads[s].zone.classList.toggle('glow', s === side);
  }

  reset(): void {
    for (const s of ['left', 'right'] as StickSide[]) this.release(this.pads[s], false);
  }

  destroy(): void {
    this.reset();
    this.el.remove();
  }

  private radius(): number {
    return clamp(Math.min(window.innerWidth, window.innerHeight) * 0.16, 42, 78);
  }

  private makePad(side: StickSide, spec: StickSpec): Pad {
    const zone = document.createElement('div');
    zone.className = `ds-zone ds-${side}`;
    zone.dataset.testid = `stick-${side}`;
    zone.dataset.axis = spec.axis;
    const base = document.createElement('div');
    base.className = 'ds-base';
    const knob = document.createElement('i');
    knob.className = 'ds-knob';
    const label = document.createElement('span');
    label.className = 'ds-label';
    label.textContent = spec.label;
    const hint = document.createElement('small');
    hint.className = 'ds-hint';
    hint.textContent = spec.hint ?? '';
    base.append(knob);
    zone.append(base, label, hint);
    this.el.append(zone);
    const pad: Pad = { side, spec, zone, base, knob, label, hint, state: { x: 0, y: 0, active: false }, pointer: null, ox: 0, oy: 0 };

    zone.addEventListener('pointerdown', (e) => {
      if (!this.enabled || pad.pointer !== null) return;
      if (this.opts.ignore && (e.target as HTMLElement).closest(this.opts.ignore)) return;
      e.preventDefault();
      try {
        zone.setPointerCapture?.(e.pointerId);
      } catch {
        /* ponteiro sintético */
      }
      const r = zone.getBoundingClientRect();
      const R = this.radius();
      // o centro nasce no dedo, mas sem deixar a base sair da área
      pad.ox = clamp(e.clientX, r.left + R * 0.6, r.right - R * 0.6);
      pad.oy = clamp(e.clientY, r.top + R * 0.6, r.bottom - R * 0.6);
      pad.pointer = e.pointerId;
      pad.state.active = true;
      zone.classList.add('active');
      base.style.left = `${pad.ox - r.left}px`;
      base.style.top = `${pad.oy - r.top}px`;
      base.style.width = base.style.height = `${R * 2}px`;
      this.move(pad, e.clientX, e.clientY);
      this.opts.onPress?.(side);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pad.pointer) return;
      e.preventDefault();
      this.move(pad, e.clientX, e.clientY);
    });
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pad.pointer) return;
      this.release(pad, e.type === 'pointerup');
    };
    zone.addEventListener('pointerup', up);
    zone.addEventListener('pointercancel', up);
    zone.addEventListener('lostpointercapture', up);
    zone.addEventListener('contextmenu', (e) => e.preventDefault());
    return pad;
  }

  private move(pad: Pad, cx: number, cy: number): void {
    const R = this.radius();
    const v = stickValue(cx - pad.ox, cy - pad.oy, R, pad.spec.axis);
    pad.state.x = v.x;
    pad.state.y = v.y;
    pad.knob.style.transform = `translate(calc(-50% + ${v.x * R * 0.72}px), calc(-50% + ${-v.y * R * 0.72}px))`;
  }

  private release(pad: Pad, notify: boolean): void {
    if (pad.pointer === null) return;
    const last = { ...pad.state };
    pad.pointer = null;
    pad.state.x = 0;
    pad.state.y = 0;
    pad.state.active = false;
    pad.zone.classList.remove('active');
    pad.knob.style.transform = '';
    pad.base.style.left = pad.base.style.top = pad.base.style.width = pad.base.style.height = '';
    if (notify) this.opts.onRelease?.(pad.side, last);
  }
}
