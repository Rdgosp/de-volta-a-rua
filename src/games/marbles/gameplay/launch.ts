import type { AttributeSet } from '../../../core/contracts';
import type { PhysicsConfig } from '../physics/config';

/**
 * Converte atributos (0–100) + características da bolinha em parâmetros de lançamento.
 * O jogador nunca vê estas fórmulas; a loja mostra apenas os efeitos em linguagem simples.
 */
export interface LaunchProfile {
  maxSpeed: number;
  /** Abaixo desta força (0–1) o gesto é tratado como cancelamento. */
  minPower: number;
  /** Comprimento máximo da linha de mira (unidades). */
  previewLength: number;
  /** Desvio angular máximo natural no lançamento (graus). */
  deviationDeg: number;
  /** Variação natural de força (fração). */
  powerJitter: number;
  mass: number;
  radius: number;
}

const n = (v: number) => Math.max(0, Math.min(100, v)) / 100;

export function launchProfile(attrs: AttributeSet, traits: Record<string, number>, cfg: PhysicsConfig): LaunchProfile {
  const power = n(attrs.power);
  const precision = n(attrs.precision);
  const control = n(attrs.control);
  const handling = traits.handling ?? 1;
  return {
    maxSpeed: cfg.baseMaxSpeed * (0.78 + 0.5 * power),
    minPower: 0.06,
    previewLength: 9 + 26 * precision,
    deviationDeg: Math.max(0.1, handling * (1.7 - 1.1 * control - 0.35 * precision)),
    powerJitter: Math.max(0.005, 0.07 * handling * (1 - 0.85 * control)),
    mass: traits.mass ?? 1,
    radius: traits.radius ?? 1.75,
  };
}

/** Curva de força: leve progressão para dar mais resolução nas tacadas fracas. */
export const POWER_EXPONENT = 1.25;

export function speedForPower(p: LaunchProfile, power01: number): number {
  return p.maxSpeed * Math.pow(Math.max(0, Math.min(1, power01)), POWER_EXPONENT);
}

export function powerForSpeed(p: LaunchProfile, speed: number): number {
  return Math.pow(Math.max(0, Math.min(1, speed / p.maxSpeed)), 1 / POWER_EXPONENT);
}

/** Distância aproximada que a bolinha rola sem colidir (para a linha de mira). */
export function rollDistance(speed: number, cfg: PhysicsConfig): number {
  // Integra a desaceleração a + k·v (forma fechada).
  const a = cfg.friction;
  const k = cfg.linearDamping;
  if (k <= 1e-6) return (speed * speed) / (2 * a);
  return speed / k - (a / (k * k)) * Math.log(1 + (k * speed) / a);
}

/** Aplica o desvio natural do lançamento. `rand` devolve valores em [0,1). */
export function applyHandling(p: LaunchProfile, angle: number, power01: number, rand: () => number): { angle: number; power: number } {
  const g = () => (rand() + rand() + rand() - 1.5) / 1.5; // ~normal em [-1,1]
  return {
    angle: angle + (g() * p.deviationDeg * Math.PI) / 180,
    power: Math.max(0, Math.min(1, power01 * (1 + g() * p.powerJitter))),
  };
}

/** Gerador pseudoaleatório determinístico (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
