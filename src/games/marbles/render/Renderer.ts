import type { Body, PhysicsWorld } from '../physics/world';
import type { AimPreview } from '../gameplay/aimPreview';
import { FIELD, triangleVertices } from '../rules/field';
import { computeView, paintBackground, toScreen, type View } from './background';
import { marbleSprite, rockSprite, LOOKS } from './sprites';

export interface AimVisual {
  owner: 'human' | 'bot';
  angle: number;
  power: number; // 0–1
  belowMin: boolean;
  preview: AimPreview | null;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  kind: 'dust' | 'spark';
}
interface FloatText {
  x: number;
  y: number;
  text: string;
  life: number;
  color: string;
}

/**
 * Desenha a cena da Bolinha de Gude em Canvas 2D.
 * Coordenadas do mundo em unidades; a View converte para px CSS; o canvas usa DPR.
 */
export class MarblesRenderer {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  view!: View;
  private bg: HTMLCanvasElement | null = null;
  private particles: Particle[] = [];
  private texts: FloatText[] = [];
  private shake = 0;
  private time = 0;
  reducedEffects = false;
  debug = false;
  hudTop = 70;
  hudBottom = 40;

  constructor(host: HTMLElement, private triangleSide: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'game-canvas';
    host.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d', { alpha: false })!;
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(200, rect.width || window.innerWidth);
    const h = Math.max(300, rect.height || window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.view = computeView(w, h, dpr, this.hudTop, this.hudBottom);
    this.bg = paintBackground(this.view, this.triangleSide, this.reducedEffects);
  }

  setTriangleSide(side: number): void {
    if (side !== this.triangleSide) {
      this.triangleSide = side;
      if (this.view) this.bg = paintBackground(this.view, side, this.reducedEffects);
    }
  }

  // ---------- efeitos ----------

  impact(x: number, y: number, intensity: number, kind: 'hit' | 'rock' | 'wall' | 'out'): void {
    const n = Math.round(3 + intensity * (kind === 'out' ? 10 : 7));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (4 + Math.random() * 10) * (0.4 + intensity);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0,
        max: 0.35 + Math.random() * 0.4,
        size: 0.5 + Math.random() * 0.9,
        color: kind === 'hit' ? 'rgba(255,245,220,' : 'rgba(190,150,105,',
        kind: kind === 'hit' ? 'spark' : 'dust',
      });
    }
    if (!this.reducedEffects && intensity > 0.55) this.shake = Math.min(1, this.shake + intensity * 0.5);
  }

  scorePop(x: number, y: number, text: string, color = '#ffe27a'): void {
    this.texts.push({ x, y, text, life: 0, color });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      this.particles.push({ x, y, vx: Math.cos(a) * 14, vy: Math.sin(a) * 14, life: 0, max: 0.6, size: 0.6, color: 'rgba(255,226,122,', kind: 'spark' });
    }
  }

  launchDust(x: number, y: number, angle: number, power: number): void {
    for (let i = 0; i < 8; i++) {
      const a = angle + Math.PI + (Math.random() - 0.5) * 1.6;
      const sp = 3 + Math.random() * 9 * power;
      this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 0.5 + Math.random() * 0.3, size: 0.7 + Math.random(), color: 'rgba(190,150,105,', kind: 'dust' });
    }
  }

  // ---------- quadro ----------

  draw(world: PhysicsWorld, dt: number, aim: AimVisual | null, opts: { placeable: boolean; highlightShooter: boolean; tri: { side: number } }): void {
    const c = this.ctx;
    const v = this.view;
    this.time += dt;
    c.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    let sx = 0;
    let sy = 0;
    if (this.shake > 0.01) {
      sx = (Math.random() - 0.5) * 6 * this.shake;
      sy = (Math.random() - 0.5) * 6 * this.shake;
      this.shake *= Math.pow(0.02, dt);
    }
    if (this.bg) c.drawImage(this.bg, sx - 4, sy - 4, v.w + 8, v.h + 8);
    else {
      c.fillStyle = '#b8875a';
      c.fillRect(0, 0, v.w, v.h);
    }
    c.save();
    c.translate(sx, sy);

    if (opts.placeable) this.drawPlacementHint();

    // sombras primeiro
    for (const b of world.bodies) if (b.active) this.drawShadow(b);
    for (const b of world.bodies) {
      if (!b.active) continue;
      if (b.kind === 'rock') this.drawRock(b);
    }
    for (const b of world.bodies) {
      if (!b.active || b.kind === 'rock') continue;
      this.drawMarble(b, b.kind === 'shooter' && opts.highlightShooter);
    }
    if (aim) this.drawAim(world, aim);
    this.drawParticles(dt);
    this.drawTexts(dt);
    if (this.debug) this.drawDebug(world, aim);
    c.restore();
  }

  /** Mundo → pixels CSS do canvas. */
  toScreenPoint(x: number, y: number) {
    return toScreen(this.view, x, y);
  }

  private px(b: Body) {
    return toScreen(this.view, b.x, b.y);
  }

  private drawShadow(b: Body): void {
    const c = this.ctx;
    const p = this.px(b);
    const r = b.r * this.view.scale;
    const off = r * 0.35;
    c.fillStyle = 'rgba(60,35,15,0.38)';
    c.beginPath();
    c.ellipse(p.x + off, p.y + off * 1.1, r * 1.02, r * 0.88, 0.5, 0, Math.PI * 2);
    c.fill();
    const look = LOOKS[b.look];
    if (look?.caustic && b.kind !== 'rock') {
      const g = c.createRadialGradient(p.x + off * 1.3, p.y + off * 1.4, 0, p.x + off * 1.3, p.y + off * 1.4, r * 0.6);
      g.addColorStop(0, look.caustic);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(p.x + off * 1.3, p.y + off * 1.4, r * 0.6, 0, Math.PI * 2);
      c.fill();
    }
  }

  private drawRock(b: Body): void {
    const p = this.px(b);
    const r = b.r * this.view.scale;
    const img = rockSprite(b.id, r * this.view.dpr);
    this.ctx.drawImage(img, p.x - r - 2 / this.view.dpr, p.y - r - 2 / this.view.dpr, (img.width / this.view.dpr), (img.height / this.view.dpr));
  }

  private drawMarble(b: Body, highlight: boolean): void {
    const c = this.ctx;
    const p = this.px(b);
    const r = b.r * this.view.scale;
    if (highlight) {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 5);
      c.strokeStyle = `rgba(255,236,160,${0.45 + 0.4 * pulse})`;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(p.x, p.y, r + 4 + pulse * 2, 0, Math.PI * 2);
      c.stroke();
    }
    const s = marbleSprite(b.look, r * this.view.dpr);
    const size = s.body.width / this.view.dpr;
    const ang = b.rolled / Math.max(0.5, b.r);
    c.save();
    c.translate(p.x, p.y);
    c.rotate(ang);
    c.drawImage(s.body, -size / 2, -size / 2, size, size);
    c.restore();
    c.drawImage(s.gloss, p.x - size / 2, p.y - size / 2, size, size);
  }

  private drawPlacementHint(): void {
    const c = this.ctx;
    const a = toScreen(this.view, FIELD.lineMinX, FIELD.lineY);
    const b = toScreen(this.view, FIELD.lineMaxX, FIELD.lineY);
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 3);
    c.strokeStyle = `rgba(255,240,190,${0.25 + 0.25 * pulse})`;
    c.lineWidth = Math.max(6, this.view.scale * 2.2);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
    c.fillStyle = `rgba(255,244,210,${0.6 + 0.3 * pulse})`;
    const arrow = (x: number, dir: number) => {
      c.beginPath();
      c.moveTo(x + dir * 9, a.y);
      c.lineTo(x, a.y - 6);
      c.lineTo(x, a.y + 6);
      c.closePath();
      c.fill();
    };
    arrow(a.x - 6, -1);
    arrow(b.x + 6, 1);
  }

  private drawAim(world: PhysicsWorld, aim: AimVisual): void {
    const s = world.get('shooter');
    if (!s) return;
    const c = this.ctx;
    const v = this.view;
    const p = this.px(s);
    const r = s.r * v.scale;
    const col = aim.belowMin ? 'rgba(255,255,255,0.55)' : powerColor(aim.power);

    // Elástico / "puxada": do lado oposto ao tiro, comprimento ∝ força
    const back = aim.angle + Math.PI;
    const pull = r * 1.2 + aim.power * Math.min(70, v.scale * 11);
    const bx = p.x + Math.cos(back) * pull;
    const by = p.y + Math.sin(back) * pull;
    c.strokeStyle = 'rgba(70,40,20,0.55)';
    c.lineWidth = 4;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(p.x + Math.cos(back) * r, p.y + Math.sin(back) * r);
    c.lineTo(bx, by);
    c.stroke();
    c.strokeStyle = col;
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = col;
    c.beginPath();
    c.arc(bx, by, 5, 0, Math.PI * 2);
    c.fill();

    // Arco de força ao redor da atiradora
    c.strokeStyle = 'rgba(40,20,10,0.35)';
    c.lineWidth = 5;
    c.beginPath();
    c.arc(p.x, p.y, r + 9, -Math.PI / 2, Math.PI * 1.5);
    c.stroke();
    c.strokeStyle = col;
    c.lineWidth = 4;
    c.beginPath();
    c.arc(p.x, p.y, r + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, aim.power));
    c.stroke();

    if (aim.belowMin || !aim.preview) return;
    // Linha de mira pontilhada para frente
    const end = toScreen(v, aim.preview.end.x, aim.preview.end.y);
    c.setLineDash([5, 6]);
    c.lineDashOffset = -this.time * 30;
    c.strokeStyle = 'rgba(255,250,235,0.85)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(p.x + Math.cos(aim.angle) * (r + 3), p.y + Math.sin(aim.angle) * (r + 3));
    c.lineTo(end.x, end.y);
    c.stroke();
    c.setLineDash([]);
    const hit = aim.preview.hit;
    if (hit) {
      const g = toScreen(v, hit.ghost.x, hit.ghost.y);
      c.strokeStyle = 'rgba(255,250,235,0.7)';
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(g.x, g.y, r, 0, Math.PI * 2);
      c.stroke();
      if (hit.kind === 'target') {
        const tb = world.get(hit.bodyId);
        if (tb) {
          const tp = this.px(tb);
          const len = Math.min(60, v.scale * 7);
          c.strokeStyle = 'rgba(255,226,122,0.9)';
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(tp.x, tp.y);
          const ex = tp.x + Math.cos(hit.targetDir) * len;
          const ey = tp.y + Math.sin(hit.targetDir) * len;
          c.lineTo(ex, ey);
          c.stroke();
          c.beginPath();
          c.moveTo(ex, ey);
          c.lineTo(ex - Math.cos(hit.targetDir - 0.5) * 7, ey - Math.sin(hit.targetDir - 0.5) * 7);
          c.moveTo(ex, ey);
          c.lineTo(ex - Math.cos(hit.targetDir + 0.5) * 7, ey - Math.sin(hit.targetDir + 0.5) * 7);
          c.stroke();
        }
      }
    } else {
      c.fillStyle = 'rgba(255,250,235,0.7)';
      c.beginPath();
      c.arc(end.x, end.y, 2.5, 0, Math.PI * 2);
      c.fill();
    }
  }

  private drawParticles(dt: number): void {
    const c = this.ctx;
    const v = this.view;
    this.particles = this.particles.filter((p) => (p.life += dt) < p.max);
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.05, dt);
      p.vy *= Math.pow(0.05, dt);
      const k = 1 - p.life / p.max;
      const s = toScreen(v, p.x, p.y);
      c.fillStyle = `${p.color}${(p.kind === 'dust' ? 0.5 : 0.9) * k})`;
      c.beginPath();
      c.arc(s.x, s.y, p.size * v.scale * (p.kind === 'dust' ? 1 + (1 - k) : k), 0, Math.PI * 2);
      c.fill();
    }
    if (this.particles.length > 300) this.particles.splice(0, this.particles.length - 300);
  }

  private drawTexts(dt: number): void {
    const c = this.ctx;
    this.texts = this.texts.filter((t) => (t.life += dt) < 1.2);
    for (const t of this.texts) {
      const s = toScreen(this.view, t.x, t.y);
      const k = t.life / 1.2;
      const y = s.y - 20 - k * 40;
      const scale = k < 0.15 ? 0.6 + k * 3 : 1;
      c.save();
      c.globalAlpha = 1 - Math.max(0, (k - 0.6) / 0.4);
      c.translate(s.x, y);
      c.scale(scale, scale);
      c.font = '800 26px "Trebuchet MS", system-ui, sans-serif';
      c.textAlign = 'center';
      c.lineWidth = 5;
      c.strokeStyle = 'rgba(70,35,10,0.85)';
      c.strokeText(t.text, 0, 0);
      c.fillStyle = t.color;
      c.fillText(t.text, 0, 0);
      c.restore();
    }
  }

  private drawDebug(world: PhysicsWorld, aim: AimVisual | null): void {
    const c = this.ctx;
    const v = this.view;
    c.lineWidth = 1;
    // triângulo matemático
    const tri = triangleVertices(FIELD.triangleCenter, this.triangleSide).map((p) => toScreen(v, p.x, p.y));
    c.strokeStyle = 'rgba(0,255,255,0.8)';
    c.beginPath();
    tri.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.closePath();
    c.stroke();
    // limites do campo
    const a = toScreen(v, 0, 0);
    const b = toScreen(v, FIELD.width, FIELD.height);
    c.strokeStyle = 'rgba(255,0,255,0.7)';
    c.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
    c.font = '10px monospace';
    for (const body of world.bodies) {
      const p = this.px(body);
      c.strokeStyle = body.active ? 'rgba(0,255,0,0.9)' : 'rgba(255,0,0,0.9)';
      c.beginPath();
      c.arc(p.x, p.y, body.r * v.scale, 0, Math.PI * 2);
      c.stroke();
      if (body.vx || body.vy) {
        c.strokeStyle = 'rgba(255,255,0,0.9)';
        c.beginPath();
        c.moveTo(p.x, p.y);
        c.lineTo(p.x + body.vx * v.scale * 0.1, p.y + body.vy * v.scale * 0.1);
        c.stroke();
      }
      c.fillStyle = '#fff';
      c.fillText(body.id.replace(/^t\d+-/, 't'), p.x + 6, p.y - 6);
    }
    for (const col of world.lastCollisions) {
      const p = toScreen(v, col.x, col.y);
      c.fillStyle = 'rgba(255,60,60,0.9)';
      c.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    if (aim) {
      c.fillStyle = '#fff';
      c.fillText(`ang ${((aim.angle * 180) / Math.PI).toFixed(1)}° força ${(aim.power * 100).toFixed(0)}%`, 8, v.h - 52);
    }
  }
}

export function powerColor(p: number): string {
  // verde → amarelo → laranja-avermelhado
  const h = 110 - 100 * Math.min(1, Math.max(0, p));
  return `hsl(${h}, 85%, 58%)`;
}
