import * as THREE from 'three';
import { rng } from '../gameplay/launch';
import { FIELD, triangleVertices } from '../rules/field';

/**
 * Texturas procedurais (canvas → THREE.CanvasTexture). Nenhum arquivo de imagem baixado:
 * terra, reboco, cimento, asfalto, telha, tijolo, capim, sombras de contato e veios das bolinhas.
 * Os tons são neutros/naturais; a cor final vem do material (tingimento), então a mesma
 * textura de reboco serve para muros de várias cores.
 */

const canvas = (w: number, h = w) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

function toTex(c: HTMLCanvasElement, repeat = 1, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Ruído de valor simples, com várias oitavas, preenchendo a imagem inteira (tileável). */
function noiseField(size: number, seed: number, octaves = 4): Float32Array {
  const r = rng(seed);
  const out = new Float32Array(size * size);
  let amp = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const cells = 4 << o;
    const grid = new Float32Array(cells * cells).map(() => r());
    const cs = size / cells;
    for (let y = 0; y < size; y++) {
      const gy = y / cs;
      const y0 = Math.floor(gy) % cells;
      const y1 = (y0 + 1) % cells;
      const fy = gy - Math.floor(gy);
      const sy = fy * fy * (3 - 2 * fy);
      for (let x = 0; x < size; x++) {
        const gx = x / cs;
        const x0 = Math.floor(gx) % cells;
        const x1 = (x0 + 1) % cells;
        const fx = gx - Math.floor(gx);
        const sx = fx * fx * (3 - 2 * fx);
        const a = grid[y0 * cells + x0] + (grid[y0 * cells + x1] - grid[y0 * cells + x0]) * sx;
        const b = grid[y1 * cells + x0] + (grid[y1 * cells + x1] - grid[y1 * cells + x0]) * sx;
        out[y * size + x] += (a + (b - a) * sy) * amp;
      }
    }
    total += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

function paintNoise(c: HTMLCanvasElement, seed: number, base: [number, number, number], vary: number, octaves = 4) {
  const size = c.width;
  const g = c.getContext('2d')!;
  const n = noiseField(size, seed, octaves);
  const img = g.createImageData(size, size);
  for (let i = 0; i < n.length; i++) {
    const v = (n[i] - 0.5) * vary;
    img.data[i * 4] = Math.max(0, Math.min(255, base[0] + v * 255));
    img.data[i * 4 + 1] = Math.max(0, Math.min(255, base[1] + v * 235));
    img.data[i * 4 + 2] = Math.max(0, Math.min(255, base[2] + v * 215));
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return g;
}

function speckle(g: CanvasRenderingContext2D, size: number, seed: number, count: number, colors: string[], rMin: number, rMax: number) {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    g.fillStyle = colors[Math.floor(r() * colors.length)];
    const x = r() * size;
    const y = r() * size;
    const rad = rMin + r() * (rMax - rMin);
    g.beginPath();
    g.ellipse(x, y, rad, rad * (0.6 + r() * 0.4), r() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
}

/** Terra batida de terreno baldio: ocre acinzentado, grãos, pedriscos, marcas de pisada. */
export function dirtTextures(size: number): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const c = canvas(size);
  const g = paintNoise(c, 11, [132, 104, 76], 0.34, 5);
  speckle(g, size, 12, size * 3, ['rgba(70,52,36,0.35)', 'rgba(170,140,105,0.35)', 'rgba(95,80,62,0.4)'], 0.4, 1.6);
  speckle(g, size, 13, size / 6, ['rgba(150,135,118,0.9)', 'rgba(110,98,86,0.9)', 'rgba(176,160,140,0.9)'], 1.2, 3.2);
  // manchas úmidas/escuras e áreas mais secas
  const r = rng(14);
  for (let i = 0; i < 14; i++) {
    const x = r() * size;
    const y = r() * size;
    const rad = size * (0.05 + r() * 0.12);
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    const dark = r() < 0.5;
    grd.addColorStop(0, dark ? 'rgba(60,44,30,0.16)' : 'rgba(200,175,140,0.12)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // relevo: luminância do ruído fino
  const b = canvas(size);
  const gb = paintNoise(b, 15, [128, 128, 128], 0.7, 6);
  speckle(gb, size, 13, size / 6, ['rgba(230,230,230,0.9)'], 1.2, 3.2);
  return { map: toTex(c), bump: toTex(b, 1, false) };
}

/**
 * Riscos no chão (decalque transparente do tamanho do campo): triângulo marcado com graveto,
 * linha de lançamento e arranhões de partidas anteriores.
 */
export function fieldDecal(triSide: number, pxPerUnit = 8): THREE.CanvasTexture {
  const w = Math.round(FIELD.width * pxPerUnit);
  const h = Math.round(FIELD.height * pxPerUnit);
  const c = canvas(w, h);
  const g = c.getContext('2d')!;
  const r = rng(Math.round(triSide * 97));
  const P = (x: number, y: number) => [x * pxPerUnit, y * pxPerUnit] as const;
  const groove = (pts: [number, number][], width: number) => {
    for (let pass = 0; pass < 3; pass++) {
      g.beginPath();
      pts.forEach(([x, y], i) => {
        const [px, py] = P(x + (r() - 0.5) * 0.25, y + (r() - 0.5) * 0.25);
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      });
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.strokeStyle = pass === 0 ? 'rgba(186,160,124,0.55)' : pass === 1 ? 'rgba(52,36,24,0.62)' : 'rgba(30,20,12,0.35)';
      g.lineWidth = (pass === 0 ? width * 1.9 : pass === 1 ? width : width * 0.45) * pxPerUnit;
      g.stroke();
    }
  };
  const seg = (a: { x: number; y: number }, b: { x: number; y: number }, steps = 14): [number, number][] => {
    const pts: [number, number][] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      pts.push([a.x + (b.x - a.x) * t + (r() - 0.5) * 0.35, a.y + (b.y - a.y) * t + (r() - 0.5) * 0.35]);
    }
    return pts;
  };
  const tri = triangleVertices(FIELD.triangleCenter, triSide);
  for (let i = 0; i < 3; i++) {
    const a = tri[i];
    const b = tri[(i + 1) % 3];
    // passa um pouco das pontas, como risco feito à mão
    const ext = 0.9;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    groove(seg({ x: a.x - (dx / len) * ext, y: a.y - (dy / len) * ext }, { x: b.x + (dx / len) * ext, y: b.y + (dy / len) * ext }), 0.42);
  }
  groove(seg({ x: FIELD.lineMinX - 2, y: FIELD.lineY }, { x: FIELD.lineMaxX + 2, y: FIELD.lineY }, 22), 0.36);
  // marcas antigas e pegadas de chinelo apagadas
  for (let i = 0; i < 26; i++) {
    const x = r() * FIELD.width;
    const y = r() * FIELD.height;
    const a = r() * Math.PI;
    const l = 1 + r() * 4;
    g.strokeStyle = `rgba(60,42,28,${0.08 + r() * 0.12})`;
    g.lineWidth = (0.12 + r() * 0.2) * pxPerUnit;
    g.beginPath();
    g.moveTo(...P(x, y));
    g.lineTo(...P(x + Math.cos(a) * l, y + Math.sin(a) * l));
    g.stroke();
  }
  for (let i = 0; i < 3; i++) {
    const x = 8 + r() * 44;
    const y = 90 + r() * 12;
    g.save();
    g.translate(...P(x, y));
    g.rotate((r() - 0.5) * 0.8);
    g.fillStyle = 'rgba(70,50,32,0.10)';
    g.beginPath();
    g.ellipse(0, 0, 3.2 * pxPerUnit, 8 * pxPerUnit, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Reboco/chapisco desgastado: quase branco, para ser tingido pela cor do material. */
export function plasterTexture(size: number): THREE.CanvasTexture {
  const c = canvas(size);
  const g = paintNoise(c, 21, [226, 222, 214], 0.22, 5);
  speckle(g, size, 22, size * 2, ['rgba(120,110,100,0.18)', 'rgba(255,255,255,0.18)'], 0.4, 1.4);
  const r = rng(23);
  // escorridos de chuva e mofo no pé do muro
  for (let i = 0; i < 18; i++) {
    const x = r() * size;
    const grd = g.createLinearGradient(0, 0, 0, size);
    grd.addColorStop(0, 'rgba(70,64,56,0)');
    grd.addColorStop(0.6, `rgba(70,64,56,${0.05 + r() * 0.1})`);
    grd.addColorStop(1, 'rgba(70,64,56,0)');
    g.fillStyle = grd;
    g.fillRect(x, r() * size * 0.3, 2 + r() * 8, size);
  }
  const foot = g.createLinearGradient(0, size * 0.82, 0, size);
  foot.addColorStop(0, 'rgba(70,72,50,0)');
  foot.addColorStop(1, 'rgba(70,72,50,0.35)');
  g.fillStyle = foot;
  g.fillRect(0, 0, size, size);
  // descascado mostrando o tijolo
  for (let i = 0; i < 5; i++) {
    g.fillStyle = 'rgba(160,90,60,0.35)';
    const x = r() * size;
    const y = r() * size;
    g.beginPath();
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      const rad = 6 + r() * 14;
      g.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad * 0.7);
    }
    g.fill();
  }
  return toTex(c);
}

export function concreteTexture(size: number): THREE.CanvasTexture {
  const c = canvas(size);
  const g = paintNoise(c, 31, [178, 174, 166], 0.26, 5);
  speckle(g, size, 32, size * 3, ['rgba(90,88,84,0.3)', 'rgba(230,228,220,0.25)'], 0.3, 1.2);
  // juntas
  g.strokeStyle = 'rgba(70,66,60,0.35)';
  g.lineWidth = 2;
  for (let i = 0; i <= 2; i++) {
    g.beginPath();
    g.moveTo((i * size) / 2, 0);
    g.lineTo((i * size) / 2, size);
    g.stroke();
  }
  return toTex(c);
}

export function asphaltTexture(size: number): THREE.CanvasTexture {
  const c = canvas(size);
  const g = paintNoise(c, 41, [74, 72, 70], 0.18, 6);
  speckle(g, size, 42, size * 4, ['rgba(140,136,128,0.35)', 'rgba(30,30,30,0.35)'], 0.3, 1);
  const r = rng(43);
  // remendos e trincas
  for (let i = 0; i < 4; i++) {
    g.fillStyle = `rgba(40,40,40,${0.25 + r() * 0.2})`;
    g.fillRect(r() * size, r() * size, 30 + r() * 90, 20 + r() * 60);
  }
  g.strokeStyle = 'rgba(25,25,25,0.5)';
  for (let i = 0; i < 10; i++) {
    let x = r() * size;
    let y = r() * size;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 8; k++) {
      x += (r() - 0.5) * 24;
      y += r() * 14;
      g.lineTo(x, y);
    }
    g.lineWidth = 1 + r();
    g.stroke();
  }
  return toTex(c);
}

/** Telha cerâmica (capa e canal), já com cor de barro envelhecido. */
export function roofTileTexture(size: number): THREE.CanvasTexture {
  const c = canvas(size);
  const g = paintNoise(c, 51, [150, 82, 56], 0.3, 4);
  const rows = 8;
  const cols = 10;
  const r = rng(52);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const px = (x / cols) * size;
      const py = (y / rows) * size;
      const w = size / cols;
      const h = size / rows;
      const grd = g.createLinearGradient(px, 0, px + w, 0);
      grd.addColorStop(0, 'rgba(40,18,10,0.45)');
      grd.addColorStop(0.5, `rgba(255,190,150,${0.1 + r() * 0.12})`);
      grd.addColorStop(1, 'rgba(40,18,10,0.45)');
      g.fillStyle = grd;
      g.fillRect(px, py, w, h);
      g.fillStyle = 'rgba(30,14,8,0.4)';
      g.fillRect(px, py + h - 3, w, 3);
      if (r() < 0.25) {
        g.fillStyle = `rgba(30,40,24,${0.15 + r() * 0.2})`; // limo
        g.fillRect(px, py, w, h);
      }
    }
  }
  return toTex(c);
}

/** Tijolo baiano à vista (muros sem reboco). */
export function brickTexture(size: number): THREE.CanvasTexture {
  const c = canvas(size);
  const g = paintNoise(c, 61, [176, 98, 64], 0.25, 4);
  const rows = 10;
  const r = rng(62);
  g.fillStyle = 'rgba(205,190,170,0.85)';
  for (let y = 0; y <= rows; y++) g.fillRect(0, (y / rows) * size - 2, size, 4);
  for (let y = 0; y < rows; y++) {
    const off = y % 2 ? size / 8 : 0;
    for (let x = 0; x <= 4; x++) g.fillRect(((x / 4) * size + off) % size - 2, (y / rows) * size, 4, size / rows);
  }
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '90,40,20' : '220,150,110'},${0.1 + r() * 0.15})`;
    g.fillRect(r() * size, r() * size, 20 + r() * 40, size / rows - 4);
  }
  return toTex(c);
}

/** Tufo de capim/mato com transparência (cartões cruzados). */
export function grassTexture(): THREE.CanvasTexture {
  const c = canvas(128);
  const g = c.getContext('2d')!;
  const r = rng(71);
  for (let i = 0; i < 38; i++) {
    const x = 64 + (r() - 0.5) * 70;
    const h = 50 + r() * 74;
    const bend = (r() - 0.5) * 40;
    const shade = 70 + r() * 70;
    g.strokeStyle = `rgb(${shade * 0.85},${shade},${shade * 0.45})`;
    if (r() < 0.3) g.strokeStyle = `rgb(${140 + r() * 40},${125 + r() * 30},${70 + r() * 20})`; // seco
    g.lineWidth = 1.5 + r() * 2.5;
    g.beginPath();
    g.moveTo(x, 128);
    g.quadraticCurveTo(x + bend * 0.3, 128 - h * 0.6, x + bend, 128 - h);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Sombra de contato macia (mancha radial). */
export function blobShadowTexture(): THREE.CanvasTexture {
  const c = canvas(64);
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(0,0,0,0.75)');
  grd.addColorStop(0.45, 'rgba(0,0,0,0.38)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Pontinho macio usado em poeira e faíscas. */
export function puffTexture(): THREE.CanvasTexture {
  const c = canvas(32);
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

/** Veio em espiral para bolinhas leitosas/comuns (mapeado na esfera). */
export function swirlTexture(colors: string[], base: string, seed: number): THREE.CanvasTexture {
  const c = canvas(256, 128);
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 128);
  const r = rng(seed);
  for (let band = 0; band < 7; band++) {
    g.strokeStyle = colors[band % colors.length];
    g.globalAlpha = 0.45 + r() * 0.4;
    g.lineWidth = 3 + r() * 10;
    g.beginPath();
    const phase = r() * Math.PI * 2;
    const amp = 18 + r() * 30;
    const yb = 18 + r() * 92;
    for (let x = -8; x <= 264; x += 8) {
      const y = yb + Math.sin((x / 256) * Math.PI * 2 * (1 + (band % 2)) + phase) * amp;
      if (x === -8) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Microarranhões para rugosidade do vidro (desgaste sutil). */
export function wearRoughnessTexture(): THREE.CanvasTexture {
  const c = canvas(128);
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgb(18,18,18)';
  g.fillRect(0, 0, 128, 128);
  const r = rng(81);
  for (let i = 0; i < 70; i++) {
    g.strokeStyle = `rgba(200,200,200,${0.15 + r() * 0.35})`;
    g.lineWidth = 0.5 + r();
    const x = r() * 128;
    const y = r() * 128;
    const a = r() * Math.PI;
    const l = 2 + r() * 12;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  speckle(g, 128, 82, 40, ['rgba(255,255,255,0.4)'], 0.5, 1.5);
  return new THREE.CanvasTexture(c);
}

/** Trilha de mira tracejada (alfa). */
export function dashTexture(): THREE.CanvasTexture {
  const c = canvas(16, 64);
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(255,255,255,1)';
  g.fillRect(2, 4, 12, 34);
  const t = new THREE.CanvasTexture(c);
  t.wrapT = THREE.RepeatWrapping;
  return t;
}
