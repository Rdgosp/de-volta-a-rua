import { rng } from '../gameplay/launch';
import { FIELD, triangleVertices } from '../rules/field';

/** Transformação mundo → tela (px CSS). */
export interface View {
  scale: number;
  ox: number;
  oy: number;
  w: number;
  h: number;
  dpr: number;
}

export const toScreen = (v: View, x: number, y: number) => ({ x: v.ox + x * v.scale, y: v.oy + y * v.scale });
export const toWorld = (v: View, px: number, py: number) => ({ x: (px - v.ox) / v.scale, y: (py - v.oy) / v.scale });

/** Calcula a escala para caber o campo entre o HUD superior e a margem inferior. */
export function computeView(w: number, h: number, dpr: number, top: number, bottom: number): View {
  const availH = Math.max(100, h - top - bottom);
  const scale = Math.min(w / (FIELD.width + 4), availH / (FIELD.height + 3));
  const ox = (w - FIELD.width * scale) / 2;
  const oy = top + (availH - FIELD.height * scale) / 2 + scale * 1.5;
  return { scale, ox, oy, w, h, dpr };
}

/**
 * Pinta o chão de terra batida, o meio-fio, a calçada, o mato nas laterais,
 * o triângulo riscado no chão e a luz dourada de fim de tarde.
 * Tudo procedural; gerado uma vez a cada redimensionamento.
 */
export function paintBackground(v: View, triangleSide: number, reducedEffects: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.round(v.w * v.dpr);
  c.height = Math.round(v.h * v.dpr);
  const x = c.getContext('2d')!;
  x.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
  const rand = rng(1985);
  const S = v.scale;
  const P = (wx: number, wy: number) => toScreen(v, wx, wy);
  const curb = P(0, FIELD.curbY).y;

  // Terra batida: base + manchas
  const ground = x.createLinearGradient(0, curb, 0, v.h);
  ground.addColorStop(0, '#c39463');
  ground.addColorStop(0.5, '#b8875a');
  ground.addColorStop(1, '#a87a50');
  x.fillStyle = ground;
  x.fillRect(0, 0, v.w, v.h);
  for (let i = 0; i < 70; i++) {
    const px = rand() * v.w;
    const py = curb + rand() * (v.h - curb);
    const r = 20 + rand() * 70;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    const light = rand() > 0.5;
    g.addColorStop(0, light ? 'rgba(222,178,128,0.22)' : 'rgba(120,80,45,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(px - r, py - r, r * 2, r * 2);
  }
  // Área "varrida" do jogo (mais lisa e clara)
  const f0 = P(0, 0);
  const f1 = P(FIELD.width, FIELD.height);
  const swept = x.createRadialGradient((f0.x + f1.x) / 2, P(0, 45).y, S * 8, (f0.x + f1.x) / 2, P(0, 45).y, S * 55);
  swept.addColorStop(0, 'rgba(232,196,150,0.35)');
  swept.addColorStop(1, 'rgba(232,196,150,0)');
  x.fillStyle = swept;
  x.fillRect(0, curb, v.w, v.h - curb);
  // Granulado
  const grains = Math.round((v.w * v.h) / 90);
  for (let i = 0; i < grains; i++) {
    const px = rand() * v.w;
    const py = curb + rand() * (v.h - curb);
    const t = rand();
    x.fillStyle = t < 0.5 ? `rgba(90,60,35,${0.12 + rand() * 0.2})` : `rgba(240,215,175,${0.1 + rand() * 0.2})`;
    x.fillRect(px, py, 1 + rand() * 1.4, 1 + rand() * 1.4);
  }
  // Pedrinhas
  for (let i = 0; i < 60; i++) {
    const px = rand() * v.w;
    const py = curb + 6 + rand() * (v.h - curb);
    const r = 0.8 + rand() * 2.4;
    x.fillStyle = 'rgba(60,40,25,0.35)';
    x.beginPath();
    x.ellipse(px + r * 0.4, py + r * 0.4, r, r * 0.8, 0, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = ['#d9c7a8', '#a99880', '#8c7c68', '#cdb796'][i % 4];
    x.beginPath();
    x.ellipse(px, py, r, r * 0.8, rand() * 3, 0, Math.PI * 2);
    x.fill();
  }

  // Fora do campo nas laterais: mato baixo e terra mais escura
  const sideW = f0.x;
  for (const side of [0, 1]) {
    const sx = side ? f1.x : 0;
    const gx = x.createLinearGradient(side ? f1.x : f0.x, 0, side ? v.w : 0, 0);
    gx.addColorStop(0, 'rgba(70,50,25,0.0)');
    gx.addColorStop(0.3, 'rgba(70,50,25,0.28)');
    gx.addColorStop(1, 'rgba(70,90,35,0.45)');
    x.fillStyle = gx;
    x.fillRect(sx, curb, sideW + 1, v.h - curb);
  }
  // linha de "fora" discreta (pé de muro / beirada)
  x.strokeStyle = 'rgba(80,55,30,0.35)';
  x.setLineDash([S * 1.2, S * 1.6]);
  x.lineWidth = 1.5;
  x.beginPath();
  x.moveTo(f0.x, curb);
  x.lineTo(f0.x, f1.y);
  x.lineTo(f1.x, f1.y);
  x.lineTo(f1.x, curb);
  x.stroke();
  x.setLineDash([]);
  // tufos de mato
  const tuft = (tx: number, ty: number, h: number) => {
    for (let k = 0; k < 6; k++) {
      x.strokeStyle = ['#6f8a3a', '#86a046', '#5b7330', '#9bb05a'][k % 4];
      x.lineWidth = 1.4;
      x.beginPath();
      x.moveTo(tx + (k - 3) * 1.6, ty);
      x.quadraticCurveTo(tx + (k - 3) * 2.4, ty - h * 0.6, tx + (k - 3) * 3.2 + (rand() - 0.5) * 4, ty - h);
      x.stroke();
    }
  };
  for (let i = 0; i < 26; i++) {
    const left = i % 2 === 0;
    const tx = left ? rand() * Math.max(6, f0.x - 4) : f1.x + 4 + rand() * Math.max(6, v.w - f1.x - 8);
    tuft(tx, curb + 20 + rand() * (v.h - curb - 20), 7 + rand() * 9);
  }

  // Calçada e meio-fio (topo)
  if (curb > 0) {
    const side = x.createLinearGradient(0, 0, 0, curb);
    side.addColorStop(0, '#b9ab93');
    side.addColorStop(1, '#cfc2a7');
    x.fillStyle = side;
    x.fillRect(0, 0, v.w, curb);
    // ladrilhos hidráulicos gastos
    const tile = Math.max(14, S * 5);
    for (let ty = curb - tile; ty > -tile; ty -= tile) {
      for (let tx = 0; tx < v.w; tx += tile) {
        x.strokeStyle = 'rgba(120,105,80,0.35)';
        x.lineWidth = 1;
        x.strokeRect(tx + 0.5, ty + 0.5, tile, tile);
        if (rand() < 0.5) {
          x.fillStyle = 'rgba(175,90,60,0.18)';
          x.beginPath();
          x.arc(tx + tile / 2, ty + tile / 2, tile * 0.28, 0, Math.PI * 2);
          x.fill();
        }
      }
    }
  }
  // meio-fio de concreto
  const curbH = Math.max(6, S * 1.6);
  const cg = x.createLinearGradient(0, curb - curbH, 0, curb + 2);
  cg.addColorStop(0, '#e2dccd');
  cg.addColorStop(0.7, '#b8b09c');
  cg.addColorStop(1, '#6e6556');
  x.fillStyle = cg;
  x.fillRect(0, curb - curbH, v.w, curbH + 2);
  x.fillStyle = 'rgba(60,45,30,0.35)';
  x.fillRect(0, curb + 2, v.w, 4);
  for (let tx = rand() * 40; tx < v.w; tx += 50 + rand() * 40) {
    x.fillStyle = 'rgba(90,80,60,0.4)';
    x.fillRect(tx, curb - curbH, 1.5, curbH);
  }

  // Triângulo riscado no chão (sulco escuro + borda clara)
  const tri = triangleVertices(FIELD.triangleCenter, triangleSide).map((p) => P(p.x, p.y));
  const groove = (w: number, col: string, dx = 0, dy = 0) => {
    x.strokeStyle = col;
    x.lineWidth = w;
    x.lineJoin = 'round';
    x.beginPath();
    tri.forEach((p, i) => (i ? x.lineTo(p.x + dx, p.y + dy) : x.moveTo(p.x + dx, p.y + dy)));
    x.closePath();
    x.stroke();
  };
  groove(Math.max(3, S * 0.75), 'rgba(250,225,185,0.55)', 0.8, 1.2);
  groove(Math.max(2, S * 0.5), 'rgba(92,58,30,0.75)');
  // dentro do triângulo, terra um pouco mais lisa
  x.fillStyle = 'rgba(240,205,160,0.12)';
  x.beginPath();
  tri.forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y)));
  x.closePath();
  x.fill();

  // Linha de lançamento (risco com o pé)
  const l0 = P(FIELD.lineMinX - 3, FIELD.lineY);
  const l1 = P(FIELD.lineMaxX + 3, FIELD.lineY);
  x.lineCap = 'round';
  x.strokeStyle = 'rgba(250,225,185,0.5)';
  x.lineWidth = Math.max(3, S * 0.7);
  x.beginPath();
  x.moveTo(l0.x, l0.y + 1.2);
  for (let t = 0; t <= 1.0001; t += 0.1) x.lineTo(l0.x + (l1.x - l0.x) * t, l0.y + 1.2 + Math.sin(t * 9) * 0.8);
  x.stroke();
  x.strokeStyle = 'rgba(92,58,30,0.7)';
  x.lineWidth = Math.max(2, S * 0.45);
  x.beginPath();
  x.moveTo(l0.x, l0.y);
  for (let t = 0; t <= 1.0001; t += 0.1) x.lineTo(l0.x + (l1.x - l0.x) * t, l0.y + Math.sin(t * 9) * 0.8);
  x.stroke();

  // Sombra de árvore (copa) no canto + luz dourada
  if (!reducedEffects) {
    for (let i = 0; i < 18; i++) {
      const px = v.w * (0.72 + rand() * 0.4);
      const py = v.h * (0.45 + rand() * 0.35);
      const r = 18 + rand() * 46;
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, 'rgba(50,35,25,0.16)');
      g.addColorStop(1, 'rgba(50,35,25,0)');
      x.fillStyle = g;
      x.fillRect(px - r, py - r, r * 2, r * 2);
    }
  }
  const sun = x.createLinearGradient(0, 0, v.w, v.h);
  sun.addColorStop(0, 'rgba(255,200,110,0.28)');
  sun.addColorStop(0.5, 'rgba(255,170,80,0.06)');
  sun.addColorStop(1, 'rgba(120,60,40,0.18)');
  x.fillStyle = sun;
  x.fillRect(0, 0, v.w, v.h);
  const vig = x.createRadialGradient(v.w / 2, v.h * 0.45, Math.min(v.w, v.h) * 0.35, v.w / 2, v.h * 0.5, Math.max(v.w, v.h) * 0.8);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(50,25,10,0.42)');
  x.fillStyle = vig;
  x.fillRect(0, 0, v.w, v.h);
  return c;
}
