import { rng } from '../gameplay/launch';

/**
 * Sprites procedurais das bolinhas (nenhuma imagem externa).
 * Cada bolinha tem duas camadas:
 *  - `body`: vidro + desenho interno (gira conforme a bolinha rola);
 *  - `gloss`: brilho e borda (fixos, a luz vem do alto à esquerda — sol de fim de tarde).
 */
export interface MarbleLook {
  /** Cor do vidro (centro, borda). */
  glass: [string, string];
  /** Cores do "olho"/veio interno. */
  vane: string[];
  kind: 'clear' | 'cateye' | 'milky' | 'steel' | 'crystal';
  /** Cor do brilho transmitido na sombra (vidro) ou null para opacas. */
  caustic: string | null;
}

export const LOOKS: Record<string, MarbleLook> = {
  common: { glass: ['rgba(214,240,232,0.95)', 'rgba(96,150,140,0.98)'], vane: ['#2f6fb5', '#f4f1e6'], kind: 'clear', caustic: 'rgba(220,255,240,0.55)' },
  cateye: { glass: ['rgba(230,246,240,0.92)', 'rgba(110,160,150,0.98)'], vane: ['#e8641b', '#ffd35a', '#1f8f5a'], kind: 'cateye', caustic: 'rgba(255,220,150,0.6)' },
  milky: { glass: ['#fbf6ec', '#d9cdbb'], vane: ['#e79ab0', '#8fb8de'], kind: 'milky', caustic: null },
  steel: { glass: ['#e9edf0', '#5d666e'], vane: ['#ffffff'], kind: 'steel', caustic: null },
  crystal: { glass: ['rgba(246,240,255,0.9)', 'rgba(150,130,200,0.95)'], vane: ['#ff6fa5', '#ffd54a', '#5ad1ff', '#8cff8a'], kind: 'crystal', caustic: 'rgba(255,240,255,0.7)' },
  't-blue': { glass: ['rgba(206,230,255,0.92)', 'rgba(60,110,190,0.98)'], vane: ['#1d4f9e', '#e9f3ff'], kind: 'clear', caustic: 'rgba(170,210,255,0.55)' },
  't-amber': { glass: ['rgba(255,232,190,0.92)', 'rgba(190,120,40,0.98)'], vane: ['#a4520f', '#fff1cf'], kind: 'clear', caustic: 'rgba(255,200,120,0.6)' },
  't-green': { glass: ['rgba(208,244,206,0.92)', 'rgba(60,140,80,0.98)'], vane: ['#1f6b34', '#f0ffe8'], kind: 'clear', caustic: 'rgba(170,240,170,0.55)' },
  't-red': { glass: ['rgba(255,214,206,0.92)', 'rgba(180,60,50,0.98)'], vane: ['#9b1d1d', '#fff0e6'], kind: 'cateye', caustic: 'rgba(255,170,150,0.55)' },
  't-clear': { glass: ['rgba(245,250,250,0.85)', 'rgba(150,175,175,0.95)'], vane: ['#ffffff', '#c9e4ff'], kind: 'clear', caustic: 'rgba(255,255,255,0.6)' },
  't-violet': { glass: ['rgba(232,214,255,0.92)', 'rgba(110,70,170,0.98)'], vane: ['#5a2a96', '#fbeaff'], kind: 'clear', caustic: 'rgba(210,170,255,0.55)' },
  't-teal': { glass: ['rgba(200,246,240,0.92)', 'rgba(40,140,140,0.98)'], vane: ['#ff9a3c', '#0e6b6b'], kind: 'cateye', caustic: 'rgba(160,240,230,0.55)' },
  't-honey': { glass: ['rgba(255,240,200,0.9)', 'rgba(200,150,60,0.98)'], vane: ['#ffffff', '#c06a1a'], kind: 'milky', caustic: null },
  't-rose': { glass: ['rgba(255,220,232,0.92)', 'rgba(190,90,120,0.98)'], vane: ['#a12d5a', '#ffffff'], kind: 'clear', caustic: 'rgba(255,180,205,0.55)' },
};

export interface MarbleSprite {
  body: HTMLCanvasElement;
  gloss: HTMLCanvasElement;
  look: MarbleLook;
}

const cache = new Map<string, MarbleSprite>();

function canvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = Math.max(4, Math.ceil(size));
  return [c, c.getContext('2d')!];
}

function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** `pxR` = raio em pixels de dispositivo. */
export function marbleSprite(lookId: string, pxR: number): MarbleSprite {
  const R = Math.max(3, Math.round(pxR));
  const key = `${lookId}@${R}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const look = LOOKS[lookId] ?? LOOKS.common;
  const size = R * 2 + 2;
  const c0 = size / 2;
  const rand = rng(hashSeed(lookId));

  // ----- corpo -----
  const [body, b] = canvas(size);
  b.save();
  b.beginPath();
  b.arc(c0, c0, R, 0, Math.PI * 2);
  b.clip();
  const g = b.createRadialGradient(c0 - R * 0.15, c0 - R * 0.15, R * 0.1, c0, c0, R);
  g.addColorStop(0, look.glass[0]);
  g.addColorStop(1, look.glass[1]);
  b.fillStyle = g;
  b.fillRect(0, 0, size, size);

  b.translate(c0, c0);
  if (look.kind === 'cateye') {
    // "Olho de gato": pétala curva atravessando o centro.
    look.vane.forEach((col, i) => {
      b.save();
      b.rotate((i * Math.PI) / look.vane.length + 0.3);
      b.fillStyle = col;
      b.globalAlpha = 0.95;
      b.beginPath();
      b.moveTo(-R * 0.95, 0);
      b.bezierCurveTo(-R * 0.4, -R * 0.42, R * 0.4, -R * 0.42, R * 0.95, 0);
      b.bezierCurveTo(R * 0.4, -R * 0.12, -R * 0.4, -R * 0.12, -R * 0.95, 0);
      b.fill();
      b.restore();
    });
  } else if (look.kind === 'clear') {
    // Vidro comum: um veio em espiral com fio branco.
    b.rotate(rand() * Math.PI);
    b.lineCap = 'round';
    look.vane.forEach((col, i) => {
      b.strokeStyle = col;
      b.lineWidth = R * (i === 0 ? 0.34 : 0.12);
      b.globalAlpha = i === 0 ? 0.85 : 0.9;
      b.beginPath();
      b.moveTo(-R * 0.7, R * 0.2);
      b.bezierCurveTo(-R * 0.25, -R * 0.6, R * 0.25, R * 0.6, R * 0.7, -R * 0.2);
      b.stroke();
    });
  } else if (look.kind === 'milky') {
    // Leitosa: nuvens de cor sobre base opaca.
    for (let k = 0; k < 7; k++) {
      const col = look.vane[k % look.vane.length];
      const a = rand() * Math.PI * 2;
      const d = R * (0.2 + rand() * 0.5);
      const rr = R * (0.25 + rand() * 0.3);
      const gg = b.createRadialGradient(Math.cos(a) * d, Math.sin(a) * d, 0, Math.cos(a) * d, Math.sin(a) * d, rr);
      gg.addColorStop(0, col);
      gg.addColorStop(1, 'rgba(255,255,255,0)');
      b.globalAlpha = 0.65;
      b.fillStyle = gg;
      b.fillRect(-R, -R, R * 2, R * 2);
    }
  } else if (look.kind === 'steel') {
    // Aço: anéis de polimento.
    b.globalAlpha = 0.18;
    b.strokeStyle = '#ffffff';
    for (let k = 1; k < 6; k++) {
      b.lineWidth = Math.max(0.5, R * 0.03);
      b.beginPath();
      b.arc(R * 0.05, R * 0.05, (R * k) / 6, 0, Math.PI * 2);
      b.stroke();
    }
  } else if (look.kind === 'crystal') {
    // Cristal: facetas e lascas de arco-íris.
    for (let k = 0; k < 9; k++) {
      b.save();
      b.rotate(rand() * Math.PI * 2);
      b.globalAlpha = 0.55;
      b.fillStyle = look.vane[k % look.vane.length];
      b.beginPath();
      b.moveTo(0, 0);
      b.lineTo(R * (0.5 + rand() * 0.45), -R * 0.12);
      b.lineTo(R * (0.55 + rand() * 0.4), R * 0.1);
      b.closePath();
      b.fill();
      b.restore();
    }
  }
  b.restore();

  // ----- brilho e borda (fixos) -----
  const [gloss, s] = canvas(size);
  const rim = s.createRadialGradient(c0, c0, R * 0.7, c0, c0, R);
  rim.addColorStop(0, 'rgba(0,0,0,0)');
  rim.addColorStop(1, look.kind === 'steel' ? 'rgba(20,24,28,0.55)' : 'rgba(30,20,10,0.35)');
  s.fillStyle = rim;
  s.beginPath();
  s.arc(c0, c0, R, 0, Math.PI * 2);
  s.fill();
  if (look.kind === 'steel') {
    // reflexo do céu
    const sky = s.createLinearGradient(c0, c0 - R, c0, c0 + R);
    sky.addColorStop(0, 'rgba(200,225,255,0.55)');
    sky.addColorStop(0.45, 'rgba(255,255,255,0.1)');
    sky.addColorStop(0.55, 'rgba(90,70,40,0.25)');
    sky.addColorStop(1, 'rgba(40,30,20,0.2)');
    s.fillStyle = sky;
    s.beginPath();
    s.arc(c0, c0, R, 0, Math.PI * 2);
    s.fill();
  }
  // brilho especular (sol vindo do alto-esquerda)
  const hx = c0 - R * 0.38;
  const hy = c0 - R * 0.4;
  const hl = s.createRadialGradient(hx, hy, 0, hx, hy, R * 0.5);
  hl.addColorStop(0, 'rgba(255,255,250,0.95)');
  hl.addColorStop(0.35, 'rgba(255,255,245,0.45)');
  hl.addColorStop(1, 'rgba(255,255,240,0)');
  s.fillStyle = hl;
  s.beginPath();
  s.arc(c0, c0, R, 0, Math.PI * 2);
  s.fill();
  // pontinho de luz intenso
  s.fillStyle = 'rgba(255,255,255,0.95)';
  s.beginPath();
  s.ellipse(c0 - R * 0.42, c0 - R * 0.46, R * 0.13, R * 0.09, -0.6, 0, Math.PI * 2);
  s.fill();
  if (look.caustic) {
    // luz atravessando o vidro: brilho no lado oposto
    const cx = c0 + R * 0.42;
    const cy = c0 + R * 0.45;
    const cg = s.createRadialGradient(cx, cy, 0, cx, cy, R * 0.45);
    cg.addColorStop(0, 'rgba(255,255,230,0.45)');
    cg.addColorStop(1, 'rgba(255,255,230,0)');
    s.fillStyle = cg;
    s.beginPath();
    s.arc(c0, c0, R, 0, Math.PI * 2);
    s.fill();
  }
  const sprite = { body, gloss, look };
  cache.set(key, sprite);
  return sprite;
}

/** Pedra irregular (obstáculo). */
export function rockSprite(id: string, pxR: number): HTMLCanvasElement {
  const R = Math.max(3, Math.round(pxR));
  const key = `rock:${id}@${R}`;
  const hit = cache.get(key);
  if (hit) return hit.body;
  const rand = rng(hashSeed(id));
  const size = R * 2 + 4;
  const c0 = size / 2;
  const [c, x] = canvas(size);
  const pts: [number, number][] = [];
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = R * (0.86 + rand() * 0.16);
    pts.push([c0 + Math.cos(a) * rr, c0 + Math.sin(a) * rr * 0.92]);
  }
  x.beginPath();
  pts.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py)));
  x.closePath();
  const g = x.createRadialGradient(c0 - R * 0.35, c0 - R * 0.4, R * 0.1, c0, c0, R * 1.1);
  g.addColorStop(0, '#b8ad9c');
  g.addColorStop(0.6, '#857a69');
  g.addColorStop(1, '#4e463c');
  x.fillStyle = g;
  x.fill();
  x.strokeStyle = 'rgba(40,30,20,0.5)';
  x.lineWidth = Math.max(1, R * 0.06);
  x.stroke();
  // manchas/líquen
  for (let k = 0; k < 6; k++) {
    x.fillStyle = k % 2 ? 'rgba(60,50,40,0.25)' : 'rgba(210,200,170,0.25)';
    x.beginPath();
    x.arc(c0 + (rand() - 0.5) * R, c0 + (rand() - 0.5) * R, R * (0.08 + rand() * 0.12), 0, Math.PI * 2);
    x.fill();
  }
  cache.set(key, { body: c, gloss: c, look: LOOKS.common });
  return c;
}

export function clearSpriteCache(): void {
  cache.clear();
}
