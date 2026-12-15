/**
 * Matemática pura da visão POV (sem Three.js, sem DOM) — testável em Vitest.
 *
 * Convenções:
 * - Mundo da partida: plano 2D (x para a direita, y "para baixo" = em direção ao jogador). Unidades do jogo.
 * - Cena 3D: x → x, y do jogo → z, altura → y. 1 unidade do jogo ≈ 1,2 cm (ver UNIT_METERS).
 * - Ângulo de lançamento: o mesmo do MatchController (vx = cos a, vy = sin a). Mirar no triângulo a partir
 *   da linha ≈ -π/2.
 */

/** Escala artística: quanto mede 1 unidade do jogo no cenário (metros). */
export const UNIT_METERS = 0.012;
/** Unidades do jogo por metro (para montar casas, muros, postes). */
export const M = 1 / UNIT_METERS;

export type CameraMode = 'position' | 'aim' | 'observe' | 'opponent';
export type CameraEffectsLevel = 'full' | 'reduced' | 'off';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface CameraTarget {
  eye: Vec3;
  look: Vec3;
}

/** Enquadramento de cada estado. Distâncias em unidades do jogo. */
export const CAMERA = {
  position: { back: 26, height: 40, ahead: 44 },
  aim: { back: 22, height: 35, ahead: 52 },
  opponent: { back: 28, side: 64, height: 96 },
  observe: { back: 78, height: 88 },
  /** Limites de inclinação (graus abaixo do horizonte) — a câmera nunca olha para cima nem direto para o chão. */
  minPitchDeg: 18,
  maxPitchDeg: 62,
};

export const wrapAngle = (a: number): number => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

/** Vetor de direção no plano 3D (x, z) para um ângulo de lançamento. */
export const dir3 = (angle: number) => ({ x: Math.cos(angle), z: Math.sin(angle) });

/** Ângulo do ponto `from` olhando para `to` (no plano do jogo). */
export const angleTo = (from: { x: number; y: number }, to: { x: number; y: number }) => Math.atan2(to.y - from.y, to.x - from.x);

/** Limita a inclinação de um par olho→alvo, ajustando a altura do alvo. */
export function clampPitch(t: CameraTarget): CameraTarget {
  const dx = t.look.x - t.eye.x;
  const dz = t.look.z - t.eye.z;
  const horiz = Math.max(1e-3, Math.hypot(dx, dz));
  const drop = t.eye.y - t.look.y;
  const pitch = (Math.atan2(drop, horiz) * 180) / Math.PI;
  const clamped = Math.max(CAMERA.minPitchDeg, Math.min(CAMERA.maxPitchDeg, pitch));
  if (clamped === pitch) return t;
  const newDrop = Math.tan((clamped * Math.PI) / 180) * horiz;
  return { eye: t.eye, look: { x: t.look.x, y: t.eye.y - newDrop, z: t.look.z } };
}

/** Câmera agachada atrás da bolinha, olhando na direção `yaw`. */
export function crouchCamera(shooter: { x: number; y: number }, yaw: number, mode: 'position' | 'aim'): CameraTarget {
  const c = CAMERA[mode];
  const d = dir3(yaw);
  return clampPitch({
    eye: { x: shooter.x - d.x * c.back, y: c.height, z: shooter.y - d.z * c.back },
    look: { x: shooter.x + d.x * c.ahead, y: 0, z: shooter.y + d.z * c.ahead },
  });
}

/** Câmera "por cima do ombro" do adversário, de lado, para ver a jogada dele inteira. */
export function opponentCamera(shooter: { x: number; y: number }, yaw: number, focus: { x: number; y: number }): CameraTarget {
  const c = CAMERA.opponent;
  const d = dir3(yaw);
  // lado direito da direção de tiro (perpendicular)
  const rx = -d.z;
  const rz = d.x;
  return clampPitch({
    eye: { x: shooter.x - d.x * c.back + rx * c.side, y: c.height, z: shooter.y - d.z * c.back + rz * c.side },
    look: { x: (shooter.x + focus.x) / 2, y: 0, z: (shooter.y + focus.y) / 2 },
  });
}

/**
 * Observação depois do lançamento: sobe um pouco e recua para mostrar o triângulo e a bolinha.
 * Com efeitos reduzidos o movimento é menor; desligados, a câmera fica onde estava.
 */
export function observeCamera(from: CameraTarget, focus: { x: number; y: number }, launchYaw: number, effects: CameraEffectsLevel): CameraTarget {
  if (effects === 'off') return from;
  const k = effects === 'reduced' ? 0.45 : 1;
  const c = CAMERA.observe;
  const d = dir3(launchYaw);
  const full: CameraTarget = {
    eye: { x: focus.x - d.x * c.back, y: c.height, z: focus.y - d.z * c.back },
    look: { x: focus.x, y: 0, z: focus.y },
  };
  return clampPitch(lerpTarget(from, full, k));
}

export function lerpTarget(a: CameraTarget, b: CameraTarget, k: number): CameraTarget {
  const l = (p: Vec3, q: Vec3): Vec3 => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, z: p.z + (q.z - p.z) * k });
  return { eye: l(a.eye, b.eye), look: l(a.look, b.look) };
}

/**
 * Suavização exponencial independente da taxa de quadros. `halfLife` em segundos:
 * em `halfLife` segundos percorre metade do caminho restante.
 */
export function damp(current: number, target: number, halfLife: number, dt: number): number {
  if (halfLife <= 0) return target;
  return target + (current - target) * Math.pow(2, -dt / halfLife);
}

export function dampAngle(current: number, target: number, halfLife: number, dt: number): number {
  return wrapAngle(current + wrapAngle(target - current) * (1 - Math.pow(2, -dt / Math.max(1e-6, halfLife))));
}

/** Tempo de transição por nível de efeitos de câmera (meia-vida em segundos). */
export function cameraHalfLife(mode: CameraMode, effects: CameraEffectsLevel): number {
  const base = mode === 'aim' ? 0.06 : mode === 'position' ? 0.12 : mode === 'observe' ? 0.35 : 0.3;
  // "Desligado" = sem movimentos automáticos longos: chega rápido, sem deslizar pela cena.
  return effects === 'off' ? Math.min(base, 0.05) : effects === 'reduced' ? base * 0.8 : base;
}

// ---------- gestos ----------

export interface AimGesture {
  /** Direção quando o dedo encostou. */
  baseYaw: number;
  /** Deslocamento do dedo desde o toque (px CSS). */
  dx: number;
  dy: number;
  /** Largura da tela em px CSS (normaliza a sensibilidade entre aparelhos). */
  screenW: number;
  sensitivity: number;
  minPower: number;
}

/** Quantos px de arrasto para baixo dão força máxima. */
export const powerDragPx = (screenW: number, screenH = screenW * 2) => Math.max(110, Math.min(220, Math.min(screenW * 0.5, screenH * 0.28)));

/**
 * Converte o gesto de mira em ângulo e força.
 * - Para os lados: gira a mira (arrasto da largura da tela ≈ 70° × sensibilidade).
 * - Para baixo: força (como puxar o braço para trás). Para cima do ponto inicial: força zero.
 */
export function aimFromGesture(g: AimGesture): { angle: number; power: number; belowMin: boolean } {
  const turn = (g.dx / Math.max(200, g.screenW)) * ((70 * Math.PI) / 180) * g.sensitivity;
  const angle = wrapAngle(g.baseYaw + turn);
  const pull = Math.max(0, g.dy);
  const power = Math.min(1, pull / powerDragPx(g.screenW));
  const belowMin = power < g.minPower + 0.03 || pull < 12;
  return { angle, power, belowMin };
}

/** Deslizar para mudar de lugar na linha: px → unidades do mundo. Não aplica regra; quem aplica é o host. */
export function placeFromSwipe(startX: number, dxPx: number, screenW: number, sensitivity: number): number {
  // Arrastar a largura inteira da tela ≈ andar 40 unidades (quase a linha toda).
  return startX + (dxPx / Math.max(200, screenW)) * 40 * sensitivity;
}

/** Deslizar quando NÃO pode mudar de lugar: só gira a visão em torno da bolinha. */
export function orbitFromSwipe(startYaw: number, dxPx: number, screenW: number, sensitivity: number): number {
  return wrapAngle(startYaw + (dxPx / Math.max(200, screenW)) * Math.PI * 0.9 * sensitivity);
}

/** Campo de visão vertical que mantém ~52° de abertura horizontal em telas em pé. */
export function verticalFov(aspect: number): number {
  const h = (52 * Math.PI) / 180;
  const v = 2 * Math.atan(Math.tan(h / 2) / Math.max(0.3, aspect));
  return Math.max(48, Math.min(78, (v * 180) / Math.PI));
}
