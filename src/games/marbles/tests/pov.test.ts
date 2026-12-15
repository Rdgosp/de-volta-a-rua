import { describe, expect, it } from 'vitest';
import {
  aimFromGesture,
  CAMERA,
  cameraHalfLife,
  crouchCamera,
  damp,
  observeCamera,
  opponentCamera,
  orbitFromSwipe,
  placeFromSwipe,
  powerDragPx,
  verticalFov,
  wrapAngle,
  type CameraTarget,
} from '../pov/povMath';
import { AdaptiveResolution, pickAutoQuality, resolveQuality } from '../pov/quality';
import { HandAnimator, POSES, yawForLaunchAngle } from '../pov/hands';
import { SKIN_TONES } from '../pov/skinTones';
import { sanitizeProfile } from '../../../core/storage/saveSchema';

const pitchDeg = (t: CameraTarget) =>
  (Math.atan2(t.eye.y - t.look.y, Math.hypot(t.look.x - t.eye.x, t.look.z - t.eye.z)) * 180) / Math.PI;

describe('câmera POV', () => {
  const shooter = { x: 30, y: 86 };
  const up = -Math.PI / 2; // atirar "para cima" no campo (em direção ao triângulo)

  it('agachada fica atrás da bolinha, na altura de uma criança, olhando para frente', () => {
    const c = crouchCamera(shooter, up, 'aim');
    expect(c.eye.z).toBeGreaterThan(shooter.y); // atrás
    expect(c.look.z).toBeLessThan(shooter.y); // olha para o triângulo
    expect(c.eye.y).toBe(CAMERA.aim.height);
  });

  it('nenhuma câmera olha para cima nem direto para o chão', () => {
    const all = [
      crouchCamera(shooter, up, 'position'),
      crouchCamera(shooter, up, 'aim'),
      opponentCamera(shooter, up, { x: 30, y: 36 }),
      observeCamera(crouchCamera(shooter, up, 'aim'), { x: 30, y: 36 }, up, 'full'),
    ];
    for (const c of all) {
      const p = pitchDeg(c);
      expect(p).toBeGreaterThanOrEqual(CAMERA.minPitchDeg - 1e-6);
      expect(p).toBeLessThanOrEqual(CAMERA.maxPitchDeg + 1e-6);
    }
  });

  it('câmera do adversário fica acima da cabeça dele (não é tapada pelo boneco)', () => {
    expect(CAMERA.opponent.height).toBeGreaterThan(62);
  });

  it('efeitos de câmera desligados: a observação não move a câmera', () => {
    const from = crouchCamera(shooter, up, 'aim');
    expect(observeCamera(from, { x: 30, y: 36 }, up, 'off')).toBe(from);
    const red = observeCamera(from, { x: 30, y: 36 }, up, 'reduced');
    const full = observeCamera(from, { x: 30, y: 36 }, up, 'full');
    const dist = (a: CameraTarget) => Math.hypot(a.eye.x - from.eye.x, a.eye.y - from.eye.y, a.eye.z - from.eye.z);
    expect(dist(red)).toBeLessThan(dist(full));
    expect(cameraHalfLife('observe', 'off')).toBeLessThanOrEqual(0.05);
  });

  it('suavização independe da taxa de quadros', () => {
    let a = 0;
    for (let i = 0; i < 60; i++) a = damp(a, 10, 0.2, 1 / 60);
    let b = 0;
    for (let i = 0; i < 30; i++) b = damp(b, 10, 0.2, 1 / 30);
    expect(a).toBeCloseTo(b, 6);
  });

  it('FOV vertical fica em faixa confortável em qualquer tela', () => {
    for (const aspect of [0.4, 0.46, 0.56, 0.75, 1, 1.78, 2.2]) {
      const f = verticalFov(aspect);
      expect(f).toBeGreaterThanOrEqual(48);
      expect(f).toBeLessThanOrEqual(78);
    }
  });
});

describe('gestos', () => {
  const g = { baseYaw: -Math.PI / 2, dx: 0, dy: 0, screenW: 375, sensitivity: 1, minPower: 0.08 };

  it('sem arrasto: sem força, abaixo do mínimo, mira não muda', () => {
    const r = aimFromGesture(g);
    expect(r.power).toBe(0);
    expect(r.belowMin).toBe(true);
    expect(r.angle).toBeCloseTo(g.baseYaw);
  });

  it('puxar para baixo dá força até o máximo; para cima não dá força', () => {
    expect(aimFromGesture({ ...g, dy: powerDragPx(375) * 2 }).power).toBe(1);
    expect(aimFromGesture({ ...g, dy: -200 }).power).toBe(0);
    const half = aimFromGesture({ ...g, dy: powerDragPx(375) / 2 });
    expect(half.power).toBeCloseTo(0.5);
    expect(half.belowMin).toBe(false);
  });

  it('arrastar para o lado gira a mira; sensibilidade multiplica', () => {
    const a = aimFromGesture({ ...g, dx: 100 }).angle - g.baseYaw;
    const b = aimFromGesture({ ...g, dx: 100, sensitivity: 1.5 }).angle - g.baseYaw;
    expect(a).toBeGreaterThan(0);
    expect(b / a).toBeCloseTo(1.5);
  });

  it('deslizar para mudar de lugar e para girar a visão', () => {
    expect(placeFromSwipe(30, 375, 375, 1)).toBeCloseTo(70); // o host limita à linha
    expect(placeFromSwipe(30, -187.5, 375, 1)).toBeCloseTo(10);
    expect(Math.abs(wrapAngle(orbitFromSwipe(0, 375, 375, 1)))).toBeCloseTo(Math.PI * 0.9);
  });

  it('mão: direção visual segue o ângulo físico de lançamento', () => {
    expect(yawForLaunchAngle(-Math.PI / 2)).toBeCloseTo(0);
  });
});

describe('qualidade gráfica', () => {
  it('automática escolhe pelo aparelho', () => {
    expect(pickAutoQuality({ dpr: 1, softwareGpu: true, minSide: 900, memoryGb: 16, cores: 16 })).toBe('low');
    expect(pickAutoQuality({ dpr: 2, minSide: 375, memoryGb: 2, cores: 8 })).toBe('low');
    expect(pickAutoQuality({ dpr: 2, minSide: 390, memoryGb: 4, cores: 6 })).toBe('medium');
    expect(pickAutoQuality({ dpr: 2, minSide: 800, memoryGb: 8, cores: 8 })).toBe('high');
    expect(resolveQuality('low', { dpr: 2, minSide: 800, memoryGb: 8, cores: 8 }).level).toBe('low');
  });

  it('econômica é mais leve que a alta', () => {
    const lo = resolveQuality('low', { dpr: 2, minSide: 400 });
    const hi = resolveQuality('high', { dpr: 2, minSide: 400 });
    expect(lo.maxDpr).toBeLessThan(hi.maxDpr);
    expect(lo.shadows).toBe(false);
    expect(lo.pebbles).toBeLessThan(hi.pebbles);
  });

  it('resolução adaptativa baixa quando o FPS cai e volta quando melhora', () => {
    const a = new AdaptiveResolution();
    for (let i = 0; i < 40; i++) a.sample(1 / 25);
    expect(a.scale).toBeLessThan(1);
    expect(a.scale).toBeGreaterThanOrEqual(a.min);
    const low = a.scale;
    for (let i = 0; i < 60 * 10; i++) a.sample(1 / 60);
    expect(a.scale).toBeGreaterThan(low);
    // pausas longas (aba em segundo plano) não contam
    const b = new AdaptiveResolution();
    expect(b.sample(3)).toBe(false);
    expect(b.scale).toBe(1);
  });
});

describe('animação da mão', () => {
  it('vai da pose atual até a pose pedida e segue a fila', () => {
    const an = new HandAnimator();
    an.go(POSES.release, 0.1).then(POSES.rest, 0.1);
    for (let i = 0; i < 20; i++) an.update(1 / 60);
    // depois de ~0,33 s terminou o estalo e voltou ao descanso
    expect(an.current).toEqual(POSES.rest);
    an.hold(POSES.cocked);
    expect(an.update(1 / 60)).toEqual(POSES.cocked);
  });
});

describe('configurações da v0.2 no save', () => {
  it('saves antigos ganham padrões; valores inválidos são corrigidos', () => {
    const old = sanitizeProfile({ name: 'Ana', settings: { music: false } });
    expect(old.settings.view).toBe('3d');
    expect(old.settings.quality).toBe('auto');
    expect(old.settings.handedness).toBe('right');
    expect(old.settings.skinTone).toBe(2);
    const bad = sanitizeProfile({ settings: { view: 'vr', quality: 'ultra', cameraSensitivity: 99, cameraEffects: 'x', handedness: 'both', skinTone: 9.7 } });
    expect(bad.settings.view).toBe('3d');
    expect(bad.settings.quality).toBe('auto');
    expect(bad.settings.cameraSensitivity).toBe(2);
    expect(bad.settings.cameraEffects).toBe('full');
    expect(bad.settings.handedness).toBe('right');
    expect(bad.settings.skinTone).toBe(4);
    expect(SKIN_TONES[bad.settings.skinTone]).toBeTruthy();
    const ok = sanitizeProfile({ settings: { view: '2d', handedness: 'left', skinTone: 0 } });
    expect(ok.settings.view).toBe('2d');
    expect(ok.settings.handedness).toBe('left');
    expect(ok.settings.skinTone).toBe(0);
  });
});
