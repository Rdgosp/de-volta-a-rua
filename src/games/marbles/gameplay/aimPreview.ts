import type { Body } from '../physics/world';
import type { Vec } from '../rules/field';

export interface AimPreview {
  /** Ponto final da linha de mira. */
  end: Vec;
  /** Primeiro contato previsto (bola fantasma) e direção em que o alvo sairia. */
  hit?: { bodyId: string; kind: Body['kind']; ghost: Vec; targetDir: number };
}

/**
 * Lança um raio a partir da atiradora e encontra o primeiro corpo que ela tocaria.
 * Limitado ao comprimento de mira (atributo Precisão) e à distância que a força alcança.
 * Não considera tabelas: é só uma ajuda de mira, como o olho de quem joga.
 */
export function computeAimPreview(bodies: Body[], shooter: Body, angle: number, maxLen: number): AimPreview {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let best = Infinity;
  let hitBody: Body | undefined;
  for (const b of bodies) {
    if (b === shooter || !b.active) continue;
    const R = b.r + shooter.r;
    const fx = shooter.x - b.x;
    const fy = shooter.y - b.y;
    const bq = fx * dx + fy * dy;
    const c = fx * fx + fy * fy - R * R;
    const disc = bq * bq - c;
    if (disc < 0) continue;
    const t = -bq - Math.sqrt(disc);
    if (t > 0 && t < best) {
      best = t;
      hitBody = b;
    }
  }
  if (hitBody && best <= maxLen) {
    const ghost = { x: shooter.x + dx * best, y: shooter.y + dy * best };
    return {
      end: ghost,
      hit: { bodyId: hitBody.id, kind: hitBody.kind, ghost, targetDir: Math.atan2(hitBody.y - ghost.y, hitBody.x - ghost.x) },
    };
  }
  return { end: { x: shooter.x + dx * maxLen, y: shooter.y + dy * maxLen } };
}
