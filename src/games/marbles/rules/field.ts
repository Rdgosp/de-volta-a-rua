import type { FieldBounds } from '../physics/world';

/** Geometria fixa do campo (unidades do mundo). Vista de cima, retrato. */
export const FIELD: FieldBounds & {
  triangleCenter: { x: number; y: number };
  lineY: number;
  lineMinX: number;
  lineMaxX: number;
  targetRadius: number;
  rocks: { x: number; y: number; r: number }[];
} = {
  width: 60,
  height: 104,
  curbY: 0,
  triangleCenter: { x: 30, y: 36 },
  lineY: 86,
  lineMinX: 12,
  lineMaxX: 48,
  targetRadius: 1.5,
  rocks: [
    { x: 7, y: 62, r: 1.7 },
    { x: 54, y: 16, r: 2.1 },
    { x: 51, y: 73, r: 1.3 },
  ],
};

export interface Vec {
  x: number;
  y: number;
}

/** Vértices do triângulo (ponta para cima, centróide em `c`). */
export function triangleVertices(c: Vec, side: number): [Vec, Vec, Vec] {
  const h = (side * Math.sqrt(3)) / 2;
  return [
    { x: c.x, y: c.y - (2 * h) / 3 },
    { x: c.x + side / 2, y: c.y + h / 3 },
    { x: c.x - side / 2, y: c.y + h / 3 },
  ];
}

/** Distância com sinal até a borda do triângulo: negativa dentro, positiva fora. */
export function signedDistanceToTriangle(p: Vec, tri: [Vec, Vec, Vec]): number {
  let maxD = -Infinity;
  for (let i = 0; i < 3; i++) {
    const a = tri[i];
    const b = tri[(i + 1) % 3];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const len = Math.hypot(ex, ey);
    // normal externa (vértices em sentido horário na tela → normal à esquerda aponta para fora)
    const nx = ey / len;
    const ny = -ex / len;
    const d = (p.x - a.x) * nx + (p.y - a.y) * ny;
    if (d > maxD) maxD = d;
  }
  return maxD;
}

export const insideTriangle = (p: Vec, tri: [Vec, Vec, Vec]) => signedDistanceToTriangle(p, tri) < 0;

/**
 * Posições iniciais das bolinhas-alvo: malha triangular centrada no centróide.
 * Gera linhas 1,2,3,… até ter bolinhas suficientes; remove as excedentes mais centrais.
 */
export function rackPositions(count: number, c: Vec, r: number, gap = 1.1): Vec[] {
  const s = 2 * r + gap;
  const dy = (s * Math.sqrt(3)) / 2;
  let rows = 1;
  while ((rows * (rows + 1)) / 2 < count) rows++;
  const pts: Vec[] = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j <= i; j++) pts.push({ x: (j - i / 2) * s, y: i * dy });
  const cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
  const centered = pts.map((p) => ({ x: p.x + c.x, y: p.y - cy + c.y }));
  const extra = centered.length - count;
  if (extra > 0) {
    const order = centered
      .map((p, i) => ({ i, d: Math.hypot(p.x - c.x, p.y - c.y) }))
      .sort((a, b) => a.d - b.d || a.i - b.i)
      .slice(0, extra)
      .map((o) => o.i);
    return centered.filter((_, i) => !order.includes(i));
  }
  return centered;
}
